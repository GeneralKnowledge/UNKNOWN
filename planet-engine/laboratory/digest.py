"""One history in brief: what the planet was like, what lived on it, and the facts that histories are compared by.

Everything here is read from the record of the run. Nothing is judged: that needs the other histories beside it.
"""

import copy
import math

from planetengine import heights, planet, record
from planetengine.constants import YEAR
from planetengine.engine import Simulation
from planetengine.history import COMMON, DRY, home_of
from planetengine.life import chemicals
from planetengine.life.genome import KINDS, MAX_REACTIONS, body, donor_name, plan

from . import openness

VISIBLE = 1e-3          # m
FEEDING = [f"{d}>{a}" for d in range(len(chemicals.DONORS)) for a in range(len(chemicals.ACCEPTORS))]
LIGHT = [f"light {d}" for d in range(len(chemicals.DONORS))]
WAYS = FEEDING + LIGHT + ["hunting"]
PLACES = 10


def way_text(way):
    """A way of making a living, in words."""
    if way == "hunting":
        return "swallowing others"
    if way.startswith("light"):
        return f"sunlight with electrons from {donor_name(int(way[6:]))}"
    donor, acceptor = map(int, way.split(">"))
    return f"{donor_name(donor)} with {chemicals.NAMES[chemicals.ACCEPTORS[acceptor][0]]}"


def ways_of(one):
    """Share of a species' energy from each way of living."""
    out, parts = {}, one["genome"]["parts"]
    for part, energy in zip([p for p in parts if p["kind"] == "reaction"], one["energy"]):
        way = f"{part['donor']}>{part['acceptor']}"
        out[way] = out.get(way, 0.0) + max(0.0, energy)
    for part, energy in zip([p for p in parts if p["kind"] == "light"], one["energy"][MAX_REACTIONS:]):
        out[f"light {part['donor']}"] = out.get(f"light {part['donor']}", 0.0) + max(0.0, energy)
    out["hunting"] = max(0.0, one["hunting"])
    whole = sum(out.values())
    return {way: x / whole for way, x in out.items() if x > 0.02 * whole} if whole > 0 else {}


# The planet itself

def place(world, run):
    """Numbers that say how alike two planets are, life left aside. Each is spread so that a step means about the same."""
    late = run.samples[len(run.samples) // 4:]
    middle = lambda name: sorted(s[name] for s in late)[len(late) // 2]
    wet = [s for s in run.samples if s["ocean_depth"] > 0 and s["surface_temperature"] < 647]
    return [middle("surface_temperature") / 60, 2 * sum(s["ice_cover"] > 0.99 for s in late) / len(late), 2 * bool(world.star),
            2 * math.log10(max(1e-4, world.gravity / 9.82)), 3 * run.samples[0]["land"], math.log10(max(1.0, middle("ocean_depth"))) if wet else 0.0,
            2 * len(wet) / len(run.samples), 2 * math.log10(max(1e-4, middle("heat_flux"))), 2 * bool(world.host),
            math.log10(max(1e-3, middle("pressure") / 1e5)), 2 * sum(s["deep_ice"] > 0 for s in late) / len(late)]


def scaled(points):
    """Each number measured in units of its own spread, so that none outweighs the others by its unit alone."""
    out = []
    for values in zip(*points):
        mean = sum(values) / len(values)
        spread = (sum((x - mean) ** 2 for x in values) / len(values)) ** 0.5 or 1.0
        out.append([(x - mean) / max(spread, 0.3) for x in values])
    return [list(row) for row in zip(*out)]


def first_look(spec):
    """The quick, cheap stage: the planet without any life on it."""
    spec = {"name": "candidate", **copy.deepcopy(spec)}
    spec["biology"] = {"abiogenesis_enabled": False}
    world = planet.build(spec)
    run = Simulation(world).run(samples=80)
    return {"place": [round(x, 4) for x in place(world, run)], "events": [[years, kind] for years, kind, _ in run.events]}


# Its life

def traits(one):
    """A species as a point: how big, how built, how it lives and where."""
    genome, shape, ways = one["genome"], body(one["genome"]), ways_of(one)
    parts = {p["kind"] for p in genome["parts"]}
    home = one["home"] if "home" in one else home_of(one)
    return ([0.5 * math.log10(2 * shape["body_radius"] / 1e-6), 0.2 * math.log10(shape["cells"]), 0.7 * math.log10(shape["long"]),
             0.25 * math.log10(max(1e-7, shape["speed"]) / 1e-7)] + [ways.get(way, 0.0) for way in WAYS]
            + [0.3 * (kind in parts) for kind in KINDS[1:]] + [0.4 * (home == h) for h in range(PLACES)])


def card(one):
    """What a find needs to say about a species."""
    shape = body(one["genome"])
    return {"id": one["id"], "born": one["born"] / YEAR, "size": record.short(2 * shape["body_radius"]), "cells": record.short(shape["cells"]),
            "home": one["home"] if "home" in one else home_of(one), "ways": {k: round(v, 3) for k, v in ways_of(one).items()},
            "parts": sorted({p["kind"] for p in one["genome"]["parts"]}), "traits": [round(x, 3) for x in traits(one)]}


# Steps that a line of descent can take, told by the parts it has. Losing one and gaining it again counts as twice.
def _has(kind):
    return lambda one, home: any(p["kind"] == kind for p in one["genome"]["parts"])


GAINS = {"catching light": _has("light"), "having a mouth": _has("mouth"), "having a skin": _has("skin"),
         "a body large enough to see": lambda one, home: 2 * body(one["genome"])["body_radius"] >= VISIBLE,
         "life on land": lambda one, home: home in DRY}


def digest(world, run):
    end = run.samples[-1]
    known, common, moves, seen_at = {}, {}, {}, {}
    economy, living, mass = [], [], []
    for number, sample in enumerate(run.samples):
        totals = [sum(one["biomass"][h] for one in sample["lineages"]) for h in range(len(sample["habitats"]))]
        whole, shares = sum(totals), {}
        for one in sample["lineages"]:
            known[one["id"]] = one
            seen_at[one["id"]] = number
            own = sum(one["biomass"])
            for way, x in ways_of(one).items():
                shares[way] = shares.get(way, 0.0) + x * own / whole
            # a species counts when it once made up a tenth of the life of some place
            if own >= COMMON and any(t > 0 and b > 0.1 * t for b, t in zip(one["biomass"], totals)):
                common[one["id"]] = one if one["id"] not in common or own > sum(common[one["id"]]["biomass"]) else common[one["id"]]
                moves.setdefault(one["id"], home_of(one))
        economy.append(shares)
        living.append(len(sample["lineages"]))
        mass.append(whole)
    for one in end["fossils"]:
        known.setdefault(one["id"], one)
    for one in run.actors.values():
        known.setdefault(one["id"], one)
        common.setdefault(one["id"], one)
    years = [s["time"] / YEAR for s in run.samples]
    events = {}
    for when, kind, _ in run.events:
        events.setdefault(kind, []).append(when)

    def above(i):
        """The nearest ancestor of a species that the record still knows."""
        up = end["ancestry"][i - 1]
        while up and up not in known:
            up = end["ancestry"][up - 1]
        return up

    homes = {i: one["home"] if "home" in one else home_of(one) for i, one in known.items()}
    gains = {}
    for name, has in GAINS.items():
        first = [i for i, one in known.items() if has(one, homes[i]) and not (above(i) and has(known[above(i)], homes[above(i)]))]
        gains[name] = sorted(first)
    travels = {}
    for i in common:
        up = above(i)
        if up and homes[up] != homes[i]:
            travels.setdefault(f"{homes[up]}>{homes[i]}", []).append(i)
    return {
        "name": world.name, "years": [record.short(y, 5) for y in years], "duration": world.duration_years,
        "place": [round(x, 4) for x in place(world, run)], "events": events,
        "facts": facts(world, run, events, living), "living": living, "mass": [record.short(m) for m in mass],
        "economy": [{k: round(v, 3) for k, v in e.items() if v >= 0.01} for e in economy],
        "alive_years": sum((b - a) for a, b, n in zip(years, years[1:], living) if n),
        "species": {i: card(one) for i, one in common.items()}, "actors": {kind: one["id"] for kind, one in run.actors.items()},
        "plans": {str(plan(one["genome"])): i for i, one in common.items()},
        "gains": gains, "travels": travels, "count": end["next_species"] - 1,
        "open": openness.measure(world, run),
        "split": split(common, end["ancestry"]),
    }


def split(common, ancestry):
    """The two related species that ended up most unlike each other for the time since they parted: ids and how far apart."""
    def line(i):
        out = [i]
        while ancestry[out[-1] - 1]:
            out.append(ancestry[out[-1] - 1])
        return out
    best, lines, points = None, {i: line(i) for i in common}, {i: traits(one) for i, one in common.items()}
    order = sorted(common)
    for n, a in enumerate(order):
        above = set(lines[a])
        for b in order[n + 1:]:
            meet = next((x for x in lines[b] if x in above), None)
            if meet is None:
                continue
            branches = [x for one in (a, b) for x in lines[one][:lines[one].index(meet)] + [one] if x in common]
            apart = max(common[a]["born"], common[b]["born"]) / YEAR - min(common[x]["born"] for x in branches) / YEAR
            far = math.dist(points[a], points[b])
            value = far / (1 + max(apart, 0) / 2e8)
            if best is None or value > best["value"]:      # far apart soon after parting
                best = {"value": round(value, 3), "a": a, "b": b, "from": meet, "years": record.short(max(apart, 0))}
    return best


def facts(world, run, events, living):
    """Yes-or-no facts about a history. Rare ones, and rare pairs of them, are what the discovery engine looks for."""
    years = [s["time"] / YEAR for s in run.samples]
    giants = [float(text.split()[2]) for _, kind, text in run.events if kind.startswith("impact")]
    iced = sum(b - a for a, b, s in zip(years, years[1:], run.samples) if s["ice_cover"] > 0.99 or not world.star and s["ice_thickness"] > 0)
    has = lambda *kinds: any(kind in events for kind in kinds)
    alive = any(living)
    out = {
        "no star": not world.star, "low gravity": world.gravity < 0.6 * 9.82, "high gravity": world.gravity > 1.5 * 9.82,
        "no land": bool(world.star) and run.samples[0]["land"] <= 0, "mostly land": run.samples[0]["land"] > 0.6,
        "long ice": iced > 1.5e9, "many freezes": len(events.get("snowball", [])) >= 3, "boiled": has("steam"),
        "sea froze solid": has("frozen"), "sea cut off from rock": has("sealed"), "kneaded": has("kneaded"), "windows in the ice": has("openings"),
        "towering mountains": heights.heights(world)[2] > 2e4 and world.relief > 1.5 and run.samples[0]["land"] > 0,
        "life": alive, "struck by a giant": has("impact deadly", "impact", "impact early") and any(s >= 300 for s in giants),
    }
    out["warm without a star"] = sum(b - a for a, b, s in zip(years, years[1:], run.samples) if s["sunlight"] == 0 and s["hydrogen"] and s["ocean_depth"] and not s["ice_mass"]) > 1e8
    out["lost its hydrogen"] = has("hydrogen gone")
    together = sum(b - a for a, b, s in zip(years, years[1:], run.samples) if len({one["tree"] for one in s["lineages"]}) > 1)
    if alive:
        out |= {
            "emptied by a rock": any(kind == "impact deadly" and "Everything" in text for _, kind, text in run.events),
            "life from next door": has("seeded") and events["seeded"][0] <= events.get("life", [math.inf])[0], "strangers": has("strangers"),
            "ate its air": has("hydrogen eaten"), "open sea in the dark": any(s["sunlight"] == 0 and not s["ice_mass"] and s["ocean_depth"] and s["lineages"] for s in run.samples),
            "two trees": together > 1e8, "strangers took over": has("strangers") and has("takeover"),
            "light": has("light"), "splits water": has("light 5"), "oxygen": has("oxygen"), "much oxygen": has("oxygen half"),
            "hunters": has("hunters"), "large hunters": has("large hunters"), "visible": has("visible"), "ten centimetres": has("handful"), "a metre": has("metre"),
            "on land": has("settles land"), "bodies on land": has("land bodies"), "back to sea": has("back to sea"), "high up": has("settles high ground"), "in the clouds": has("settles clouds"), "flies": has("flight"), "never lands": has("never lands"),
            "in the rock": has("settles rock"), "died out": has("life ends"), "started again": has("life again"), "alive at the end": living[-1] > 0,
            "few species": max(living) <= 4, "given life": has("given"), "plague": has("plague", "plague fatal"), "defences": has("guard"), "divided work": has("roles"),
            "lava floods": has("disaster eruption"), "recovered": has("recovered"), "cold sea": has("settles cold sea"), "far shore": has("settles far land"), "breathes oxygen": any(k.startswith("feeds ") and k.endswith("oxygen") for k in events),
        }
    return {k: bool(v) for k, v in out.items()}
