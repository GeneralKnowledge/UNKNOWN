"""Turns a finished run into what the viewer reads: numbers over time, who lived where, and what they looked like."""

import copy

import numpy as np

from . import __version__, heights, planet
from .constants import YEAR
from .engine import Simulation
from .history import home_of, main_reaction
from .life import chemicals
from .life.ecology import aloft, arrays
from .life.genome import KINDS, MAX_REACTIONS, body
from .modules.chemistry import HABITATS
from .state import describe

FIELDS = ["ice_thickness", "ocean_depth", "deep_ice", "surface_temperature", "heat_flux",
          "mantle_temperature", "chemical_power", "ocean_temperature", "lithosphere", "melt_rate"]
SUNLIT = ["sunlight", "ice_cover", "co2", "coldest", "warmest", "oxygen", "methane", "high_temperature", "high_pressure"]
MOON = ["openings", "eccentricity", "tidal_flux"]
SAMPLES = 300
TREE = 40                 # species drawn in the family tree
LISTED = 5                # species listed for each habitat at each moment


def short(value, digits=3):
    return float(f"{value:.{digits}g}")


def fields(world):
    return FIELDS + (["hydrogen"] if "hydrogen" in world.gases else []) + (SUNLIT if world.star else ["co2", "methane"] if "hydrogen" in world.gases else []) + (MOON if world.host else MOON[:1] if world.star else [])


def tracks(world, run):
    """One list for each field, at the samples' own times."""
    out = []
    for name in fields(world):
        if name in ("coldest", "warmest"):
            pick = min if name == "coldest" else max
            values = [pick(s["band_lows" if name == "coldest" else "band_highs"]) for s in run.samples]
        elif name == "tidal_flux":
            values = [s["tidal_power"] / world.area for s in run.samples]
        else:
            values = [s[name] for s in run.samples]
        digits = 5 if name in ("surface_temperature", "coldest", "warmest") else 3
        out.append([short(x, digits) for x in values])
    return out


def giant(world):
    """The planet that a moon circles: how wide it stands in the sky, in degrees, and days for one lap."""
    if not world.host:
        return None
    radius = 7.0e7                      # gas giants from half to ten Jupiter masses are all about this large
    return {"wide": short(2 * np.degrees(np.arcsin(radius / world.host["distance"]))), "days": short(world.star["day"] / 24)}


def record(world, run):
    return {
        "mass": world.spec["physical"]["mass_earth"],
        "radius_km": round(world.radius / 1e3), "core_km": round(world.core_radius / 1e3),
        "gravity": round(world.gravity / 9.82, 2),
        "land": short(max(0.0, 1 - world.water / heights.covers(world))), "heights": [round(x) for x in heights.heights(world)],
        "giant": giant(world), "sun_size": short(0.533 * world.star["mass"] ** 0.8 / world.star["distance"]) if world.star else None,
        "sky": {**world.star["sky"].describe(), "facing": world.star["facing"], "day": short(world.star["day"])} if world.star else None, "spec": world.spec,
        "events": [[short(years, 5), kind, text] for years, kind, text in run.events],
    }


def species(one):
    """What the viewer needs to describe a species, besides its form."""
    return {"tree": one["tree"], "since": short(one["since"] / YEAR, 6), "born": short(one["born"] / YEAR, 6), "died": short(one["died"] / YEAR, 6) if "died" in one else None,
            "peak": short(one["peak"]), "home": one["home"] if "home" in one else home_of(one)} | ({"given": one["given"]} if "given" in one else {})


def flies(one, sample):
    """How well a species flies where it lives, from 0 to 1."""
    place = sample["habitats"][one["home"] if "home" in one else home_of(one)]
    return aloft(arrays([one["genome"]])[2], 0, place["weight"], place["thick"])[0] if place.get("thick") else 0.0


def form(one, sample):
    """The body of a species as it is at one moment: what the viewer draws."""
    genome, measures = one["genome"], body(one["genome"])
    reactions = {}
    for part, energy in zip([p for p in genome["parts"] if p["kind"] == "reaction"], one["energy"]):
        pair = (part["donor"], part["acceptor"])
        amount, gained = reactions.get(pair, (0.0, 0.0))
        reactions[pair] = (amount + part["amount"], gained + energy)
    gained = sum(one["energy"]) + one["hunting"] or 1.0
    lights = [[p["donor"], p["stages"], short(p["amount"]), short(max(0.0, e) / gained)] for p, e in zip(
        [p for p in genome["parts"] if p["kind"] == "light"], one["energy"][MAX_REACTIONS:])]
    main = main_reaction(one)
    winged = {"flies": short(flies(one, sample))} if measures["wings"] else {}
    sets = [[p["count"], short(p["long"]), short(p["flat"], 2), short(p["stiff"], 2), short(p["amount"])] for p in genome["parts"] if p["kind"] == "limb"]
    return winged | ({"limbs": sets} if sets else {}) | {
        "radius": short(genome["radius"]), "cells": short(measures["cells"]), "size": short(2 * measures["body_radius"]),
        "long": short(measures["long"]), "speed": short(measures["speed"]), "lights": lights,
        "suits": round(genome["suits"] - 273.15),
        "eats": None if main is None else chemicals.DONORS[main[0]][0],
        "hunting": short(one["hunting"] / gained),
        "reactions": [[d, a, short(amount), short(max(0.0, e) / gained)] for (d, a), (amount, e) in reactions.items()],
        "parts": {kind: short(sum(p["amount"] for p in genome["parts"] if p["kind"] == kind))
                  for kind in KINDS[1:] if any(p["kind"] == kind for p in genome["parts"])},
    }


def life(run):
    """Species worth drawing, who lived where at each sample, and the family tree."""
    end = run.samples[-1]
    known, weight = {one["id"]: one for one in end["fossils"] + end["lineages"]}, {}
    forms = {}

    def shape(one, sample=end):
        """Number of this species' form, a new one when its parts or its size have changed."""
        now, seen = form(one, sample), forms.setdefault(one["id"], [])
        if not seen or set(now["parts"]) != set(seen[-1]["parts"]) or not 0.6 < now["size"] / seen[-1]["size"] < 1.6:
            seen.append(now)
        return len(seen) - 1

    moments = []
    caught, gone = {}, {}                      # gone: when each species was first missing from the record
    for sample in run.samples:
        for one in sample["lineages"]:
            gone[one["id"]] = None
        for i in set(gone) - {one["id"] for one in sample["lineages"]}:
            gone[i] = gone[i] or sample["time"]
        ill = {}
        for strain in sample["strains"]:
            ill.setdefault(strain["host"], [0, 0])[strain["kind"] == "parasite"] += 1
        for i, (viruses, parasites) in ill.items():
            caught[i] = [max(a, b) for a, b in zip(caught.get(i, (0, 0)), (viruses, parasites))]
        totals = [sum(one["biomass"][h] for one in sample["lineages"]) or 1.0 for h in range(len(sample["habitats"]))]
        for one in sample["lineages"]:
            known.setdefault(one["id"], one)
            weight[one["id"]] = weight.get(one["id"], 0.0) + max(x / t for x, t in zip(one["biomass"], totals))
        alive = {one["id"]: one for one in sample["lineages"]}
        moments.append([])
        for index in range(len(sample["habitats"])):
            here = sorted(((one["biomass"][index], one["id"]) for one in sample["lineages"]
                           if one["biomass"][index] >= 1), reverse=True)
            stock = sample["stocks"][HABITATS[index]]
            # The most common ones, and the largest body.
            large = max(here, key=lambda x: body(alive[x[1]]["genome"])["body_radius"], default=None)
            listed = here[:LISTED] + [large] * (large is not None and large not in here[:LISTED])
            moments[-1].append([short(sum(x for x, _ in here)), len(here),
                                [[i, short(x, 2), shape(alive[i], sample)] for x, i in listed],
                                short(stock[0] / sample["habitats"][index]["volume"])
                                if sample["habitats"][index]["volume"] > 0 else None])
    # The species that made up most of the living matter somewhere for longest, the best hunters and bodies, and the living.
    ranked = sorted((i for i in weight if i in known), key=weight.get, reverse=True)
    chosen = set(ranked[:TREE])
    chosen |= set([i for i in ranked if known[i]["hunting"] > 0.5 * sum(known[i]["energy"])][:4])
    chosen |= set([i for i in ranked if body(known[i]["genome"])["cells"] >= 8][:4])
    chosen |= set([i for i in ranked if i in {one["id"] for one in end["lineages"]}][:4])
    parent = {}
    for i in chosen:
        up = end["ancestry"][i - 1]
        while up and up not in chosen:
            up = end["ancestry"][up - 1]
        parent[i] = up
    turns = {}
    for kind, one in run.actors.items():
        known.setdefault(one["id"], one)
        place = kind.removeprefix("settles ")
        turns[kind] = [one["id"], shape(one), HABITATS.index(place) if place in HABITATS else home_of(one)]
    # The run keeps only so many fossils. A species whose fossil was dropped died before the look that first missed it.
    alive = {one["id"] for one in end["lineages"]}
    for i, one in known.items():
        if i not in alive and "died" not in one:
            known[i] = {**one, "died": gone.get(i) or one["born"]}
    listed = chosen | {one["id"] for one in run.actors.values()} | {i for moment in moments for place in moment for i, *_ in place[2]}
    return {"count": end["next_species"] - 1, "tree": [[i, parent[i]] for i in sorted(chosen)], "moments": moments,
            "turns": turns, "species": {i: {**species(known[i]), **({"caught": caught[i]} if i in caught else {}), "forms": forms.get(i) or [form(known[i], end)]} for i in sorted(listed)}}


def about(world):
    """What the viewer needs to know about a world before it shows any run of it."""
    return {"engine": __version__, "name": world.name, "sun": bool(world.star), "life": bool(world.life["origin"] or world.life["present"] or world.life["founders"]),
            "fields": fields(world), "about": describe(), "habitats": HABITATS,
            "chemicals": chemicals.NAMES, "donors": [d[0] for d in chemicals.DONORS],
            "acceptors": [a[0] for a in chemicals.ACCEPTORS]}


def whole(world, run):
    """Everything the viewer shows of a finished run."""
    out = {"seed": world.seed, **record(world, run), "draws": {k: short(v) for k, v in world.draws.items()},
           "years": [short(s["time"] / YEAR, 6) for s in run.samples], "tracks": tracks(world, run)}
    if any(s["lineages"] for s in run.samples):
        out["life"] = life(run)
    if run.near:
        out["near"] = {"about": about(run.near.planet), "run": whole(run.near.planet, run.near)}
    return out


def full(spec, seed="from file", watch=None):
    """Run a planet and return everything the viewer shows of it."""
    world = planet.build(copy.deepcopy(spec), seed)
    return whole(world, Simulation(world).run(samples=SAMPLES, watch=watch))
