"""Runs the simulations that the viewer shows and writes them to viewer/data. Takes about half an hour.

  python tools/export_viewer.py                everything
  python tools/export_viewer.py runs           only the full runs, for every world
  python tools/export_viewer.py earth grid     one world, one kind
"""

import itertools
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import numpy as np  # noqa: E402
import yaml  # noqa: E402

from planetengine import __version__, ensemble, planet  # noqa: E402
from planetengine.constants import YEAR  # noqa: E402
from planetengine.engine import Simulation, sample_times  # noqa: E402
from planetengine.history import home_of, main_reaction  # noqa: E402
from planetengine.life import chemicals  # noqa: E402
from planetengine.life.genome import KINDS, MAX_REACTIONS, body  # noqa: E402
from planetengine.modules.chemistry import HABITATS  # noqa: E402
from planetengine.state import describe  # noqa: E402

FIELDS = ["ice_thickness", "ocean_depth", "deep_ice", "surface_temperature", "heat_flux",
          "mantle_temperature", "chemical_power", "ocean_temperature", "lithosphere", "melt_rate"]
SUNLIT = ["sunlight", "ice_cover", "co2", "coldest", "warmest", "oxygen", "methane"]
SHOWN = range(1, 13)      # full runs to look into, besides the seed in the world file; not chosen by result
SAMPLES, GRID_SAMPLES = 300, 60
TREE = 40                 # species drawn in the family tree
LISTED = 5                # species listed for each habitat at each moment
LIFE_EVENTS = ("life", "settles rock", "settles open water", "settles land", "light", "light 5", "oxygen", "hunters", "bodies", "visible",
               "handful", "land bodies", "large hunters", "back to sea", "snowball")

# For each world: how many seeds, the event that ends its good years, the settings the page lets you change
# (first the values, then where each one goes in the world file).
WORLDS = {
    "nereid": {"seeds": 200, "end": "ocean_ends", "options": {
        "mass": [0.1, 0.2, 0.35, 0.6, 1.0, 2.0, 3.5], "depth": [3, 10, 20, 40, 80, 150], "heat": [0.4, 0.7, 1.0, 2.0],
        "tectonics": ["low", "moderate", "high"]}},
    "thalassa": {"seeds": 100, "end": "steam", "options": {
        "distance": [0.8, 0.9, 0.95, 1.0, 1.1, 1.25, 1.4, 1.6], "mass": [0.35, 0.5, 1.0, 2.0], "depth": [3, 12, 50]}},
    "skerra": {"seeds": 100, "end": "steam", "options": {
        "distance": [0.85, 0.95, 1.0, 1.1, 1.25, 1.4], "mass": [0.5, 1.0, 2.0], "depth": [2.7, 3.3, 3.7, 5, 12]}},
    "earth": {"seeds": 100, "end": "steam", "options": {
        "distance": [0.72, 0.85, 0.95, 1.0, 1.1, 1.25, 1.4, 1.52, 1.7], "mass": [0.35, 1.0, 2.0],
        "depth": [0.5, 2.7, 10]}},
}
PLACE = {"mass": ("physical", "mass_earth"), "depth": ("hydrosphere", "ocean_depth_km"),
         "heat": ("interior", "radiogenic_heat"), "tectonics": ("interior", "tectonic_activity"),
         "distance": ("orbit", "stellar_distance")}


def short(value, digits=3):
    return float(f"{value:.{digits}g}")


def tracks(world, run, marks=None):
    """One list for each field, at the samples' own times or at `marks`."""
    out = []
    for name in FIELDS + (SUNLIT if world.star else []):
        if name in ("coldest", "warmest"):
            pick = min if name == "coldest" else max
            values = [pick(s["band_temperatures"]) for s in run.samples]
        else:
            values = [s[name] for s in run.samples]
        digits = 5 if name in ("surface_temperature", "coldest", "warmest") else 3
        out.append([short(x, digits) for x in (values if marks is None else np.interp(
            marks, [s["time"] for s in run.samples], values))])
    return out


def record(world, run):
    return {
        "mass": world.spec["physical"]["mass_earth"],
        "radius_km": round(world.radius / 1e3), "core_km": round(world.core_radius / 1e3),
        "gravity": round(world.gravity / 9.82, 2),
        "land": short(max(0.0, 1 - world.water / (3.8e6 / (world.gravity / 9.82)))),
        "events": [[short(years, 5), kind, text] for years, kind, text in run.events],
    }


def variation(job):
    """One changed planet, without life, on time marks that all of them share."""
    base, choice = job
    spec = json.loads(json.dumps(base))["planet"]
    if spec["physical"]["mass_earth"] != choice["mass"]:
        spec["physical"] = {"mass_earth": choice["mass"]}      # let the engine work out radius and gravity
    for name, value in choice.items():
        section, key = PLACE[name]
        spec[section][key] = value
    spec["biology"] = {}
    world = planet.build(spec, None)
    run = Simulation(world).run(samples=GRID_SAMPLES)
    marks = sample_times(world.duration_years * YEAR, GRID_SAMPLES)
    return {**choice, **record(world, run), "tracks": tracks(world, run, marks)}


def species(one):
    """What the viewer needs to describe a species, besides its form."""
    return {"born": short(one["born"] / YEAR, 6), "died": short(one["died"] / YEAR, 6) if "died" in one else None,
            "peak": short(one["peak"]), "home": one["home"] if "home" in one else home_of(one)}


def form(one):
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
    return {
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

    def shape(one):
        """Number of this species' form, a new one when its parts or its size have changed."""
        now, seen = form(one), forms.setdefault(one["id"], [])
        if not seen or set(now["parts"]) != set(seen[-1]["parts"]) or not 0.6 < now["size"] / seen[-1]["size"] < 1.6:
            seen.append(now)
        return len(seen) - 1

    moments = []
    for sample in run.samples:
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
                                [[i, short(x, 2), shape(alive[i])] for x, i in listed],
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
    listed = chosen | {one["id"] for one in run.actors.values()} | {i for moment in moments for place in moment for i, *_ in place[2]}
    return {"count": end["next_species"] - 1, "tree": [[i, parent[i]] for i in sorted(chosen)], "moments": moments,
            "turns": turns, "species": {i: {**species(known[i]), "forms": forms.get(i) or [form(known[i])]} for i in sorted(listed)}}


def defaults(base):
    """The world file's own value for every setting."""
    return {name: base["planet"][section][key] for name, (section, key) in PLACE.items()
            if key in base["planet"].get(section, {})}


def full(job):
    base, seed = job
    world = planet.build(base, seed)
    run = Simulation(world).run(samples=SAMPLES)
    out = {"seed": seed, **defaults(base), **record(world, run),
           "draws": {k: short(v) for k, v in world.draws.items()},
           "years": [short(s["time"] / YEAR, 6) for s in run.samples],
           "tracks": tracks(world, run)}
    if any(s["lineages"] for s in run.samples):
        out["life"] = life(run)
    return out


def quantile(values, share):
    values = sorted(values)
    return values[round(share * (len(values) - 1))]


def dump(path, value):
    path.write_text(json.dumps(value, separators=(",", ":")) + "\n")


def full_runs(name, base, data):
    own = base["planet"]["simulation"]["random_seed"]
    with ProcessPoolExecutor() as pool:
        runs = list(pool.map(full, [(base, seed) for seed in (own, *SHOWN)]))
    for run in runs:
        dump(data / f"seed-{run['seed']}.json", run)
    dump(data / "runs.json", [{"seed": run["seed"], "life": next((e[0] for e in run["events"] if e[1] == "life"), None),
                               "species": run.get("life", {}).get("count", 0)} for run in runs])


def grid(name, base, data):
    options = WORLDS[name]["options"]
    own = {**defaults(base), "mass": base["planet"]["physical"]["mass_earth"]}
    jobs = [(base, {**{k: own[k] for k in options}, **dict(zip(options, values))})
            for values in itertools.product(*options.values())]
    with ProcessPoolExecutor() as pool:
        worlds = list(pool.map(variation, jobs, chunksize=2))
    (data / "grid.json").write_text("[\n" + ",\n".join(
        json.dumps(g, separators=(",", ":")) for g in worlds) + "\n]\n")


def about(name, base, data):
    """What the page needs to know before it shows any run."""
    world = planet.build(base, None)
    options = WORLDS[name]["options"]
    dump(data / "about.json", {
        "engine": __version__, "name": world.name, "sun": bool(world.star), "life": world.life["origin"],
        "fields": FIELDS + (SUNLIT if world.star else []), "about": describe(), "habitats": HABITATS,
        "chemicals": chemicals.NAMES, "donors": [d[0] for d in chemicals.DONORS],
        "acceptors": [a[0] for a in chemicals.ACCEPTORS],
        "grid_years": [short(t / YEAR, 6) for t in sample_times(world.duration_years * YEAR, GRID_SAMPLES)],
        "options": options, "own": {k: v for k, v in defaults(base).items() if k in options},
    })


def seeds(name, base, data):
    count, end = (WORLDS[name][k] for k in ("seeds", "end"))
    results = ensemble.many(base, count)
    duration = planet.build(base, None).duration_years
    ages = [duration * i / 50 for i in range(51)]
    ends = [r[end] or duration for r in results]
    alive = [r for r in results if r["life_begins"] is not None]
    last = [r["track"][-1] for r in results]
    dump(data / "seeds.json", {
        "count": count, "ages": ages, "end": end, "ended": sum(r[end] is not None for r in results),
        "good": [ensemble.share_alive(results, end, a) for a in ages],
        "contact": [ensemble.share_alive(results, "contact_ends", a) for a in ages],
        "living": [ensemble.share_living(results, a) for a in ages],
        "froze": sum("snowball" in r["events"] for r in results),
        "ends": [short(quantile(ends, q)) for q in (0.05, 0.5, 0.95)],
        "last_temperature": [short(quantile([row[8] for row in last], q)) for q in (0.05, 0.5, 0.95)],
        "began": len(alive), "alive_at_end": sum(r["alive_at_end"] for r in alive),
        "life_events": {kind: sum(kind in r["events"] for r in alive) for kind in LIFE_EVENTS},
        "influence": ensemble.influence(results, end, duration),
        "life_influence": {draw: ensemble.rank_correlation([r["draws"][draw] for r in results],
                                                           [float(r["life_begins"] is not None) for r in results])
                           for draw in results[0]["draws"]},
    })


def main():
    asked = set(sys.argv[1:])
    jobs = {"about": about, "runs": full_runs, "grid": grid, "seeds": seeds}
    for name in WORLDS:
        if asked & set(WORLDS) and name not in asked:
            continue
        base = yaml.safe_load((ROOT / f"worlds/{name}.yaml").read_text())
        data = ROOT / "viewer/data" / name
        data.mkdir(parents=True, exist_ok=True)
        for kind, job in jobs.items():
            if not asked & set(jobs) or kind in asked:
                job(name, base, data)
                print(name, kind, "written", flush=True)


if __name__ == "__main__":
    main()
