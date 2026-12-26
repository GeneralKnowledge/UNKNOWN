"""Runs the simulations that the viewer shows and writes them to viewer/data. Takes about ten minutes.

  python tools/export_viewer.py            everything
  python tools/export_viewer.py runs       only the full runs with life
"""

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
from planetengine.history import main_reaction  # noqa: E402
from planetengine.life import chemicals  # noqa: E402
from planetengine.life.genome import KINDS, body  # noqa: E402
from planetengine.modules.chemistry import HABITATS  # noqa: E402
from planetengine.state import describe  # noqa: E402

FIELDS = ["ice_thickness", "ocean_depth", "deep_ice", "surface_temperature", "heat_flux",
          "mantle_temperature", "chemical_power", "ocean_temperature", "lithosphere", "melt_rate"]
SEEDS = 400
SHOWN = range(1, 13)      # full runs to look into, besides the seed in the world file; not chosen by result
MASSES = [0.1, 0.2, 0.35, 0.6, 1.0, 2.0, 3.5]
DEPTHS = [3, 10, 20, 40, 80, 150]
RADIOACTIVITY = [0.4, 0.7, 1.0, 2.0]
TECTONICS = ["low", "moderate", "high"]
SAMPLES, GRID_SAMPLES = 300, 60
TREE = 40                 # species drawn in the family tree
LISTED = 6                # species listed for each habitat at each moment
LIFE_EVENTS = ("life", "settles rock", "settles open water", "feeds dead matter with carbon dioxide", "hunters",
               "bodies")


def short(value, digits=3):
    return float(f"{value:.{digits}g}")


def record(world, run):
    return {
        "mass": world.spec["physical"]["mass_earth"],
        "radius_km": round(world.radius / 1e3), "core_km": round(world.core_radius / 1e3),
        "gravity": round(world.gravity / 9.82, 2),
        "events": [[short(years, 5), kind, text] for years, kind, text in run.events],
    }


def variation(job):
    """One planet of the grid, without life, on time marks that all of them share."""
    base, mass, depth, heat, tectonics = job
    spec = json.loads(json.dumps(base))["planet"]
    spec["physical"] = {"mass_earth": mass}
    spec["hydrosphere"]["ocean_depth_km"] = depth
    spec["interior"].update(radiogenic_heat=heat, tectonic_activity=tectonics)
    spec["biology"]["abiogenesis_enabled"] = False
    world = planet.build(spec, None)
    run = Simulation(world).run(samples=GRID_SAMPLES)
    times = [s["time"] for s in run.samples]
    marks = sample_times(world.duration_years * YEAR, GRID_SAMPLES)
    tracks = [[short(x) for x in np.interp(marks, times, [s[name] for s in run.samples])] for name in FIELDS]
    return {"depth": depth, "heat": heat, "tectonics": tectonics, **record(world, run), "tracks": tracks}


def species(one):
    """What the viewer needs to draw and describe a species."""
    genome, measures = one["genome"], body(one["genome"])
    reactions = {}
    for part, energy in zip([p for p in genome["parts"] if p["kind"] == "reaction"], one["energy"]):
        pair = (part["donor"], part["acceptor"])
        amount, gained = reactions.get(pair, (0.0, 0.0))
        reactions[pair] = (amount + part["amount"], gained + energy)
    gained = sum(one["energy"]) or 1.0
    main = main_reaction(one)
    return {
        "born": short(one["born"] / YEAR, 6), "died": short(one["died"] / YEAR, 6) if "died" in one else None,
        "peak": short(one["peak"]), "radius": short(genome["radius"]), "cells": short(measures["cells"]),
        "suits": round(genome["suits"] - 273.15),
        "eats": None if main is None else chemicals.DONORS[main[0]][0],
        "hunting": short(min(1.0, one["hunting"] / gained)),
        "reactions": [[d, a, short(amount), short(max(0.0, e) / gained)] for (d, a), (amount, e) in reactions.items()],
        "parts": {kind: short(sum(p["amount"] for p in genome["parts"] if p["kind"] == kind))
                  for kind in KINDS[1:] if any(p["kind"] == kind for p in genome["parts"])},
    }


def life(run):
    """Species worth drawing, who lived where at each sample, and the family tree."""
    end = run.samples[-1]
    known, weight = {one["id"]: one for one in end["fossils"] + end["lineages"]}, {}
    moments = []
    for sample in run.samples:
        totals = [sum(one["biomass"][h] for one in sample["lineages"]) or 1.0 for h in range(len(HABITATS))]
        for one in sample["lineages"]:
            known.setdefault(one["id"], one)
            weight[one["id"]] = weight.get(one["id"], 0.0) + max(x / t for x, t in zip(one["biomass"], totals))
        moments.append([])
        for index in range(len(HABITATS)):
            here = sorted(((one["biomass"][index], one["id"]) for one in sample["lineages"]
                           if one["biomass"][index] >= 1), reverse=True)
            stock = sample["stocks"][HABITATS[index]]
            moments[-1].append([short(sum(x for x, _ in here)), len(here),
                                [[i, short(x, 2)] for x, i in here[:LISTED]],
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
    listed = chosen | {i for moment in moments for place in moment for i, _ in place[2]}
    return {"count": end["next_species"] - 1, "tree": [[i, parent[i]] for i in sorted(chosen)], "moments": moments,
            "species": {i: species(known[i]) for i in sorted(listed)}}


def full(job):
    base, seed = job
    world = planet.build(base, seed)
    run = Simulation(world).run(samples=SAMPLES)
    out = {"seed": seed, "depth": 80, "heat": 0.7, "tectonics": "moderate", **record(world, run),
           "draws": {k: short(v) for k, v in world.draws.items()},
           "years": [short(s["time"] / YEAR, 6) for s in run.samples],
           "tracks": [[short(s[name]) for s in run.samples] for name in FIELDS]}
    if any(s["lineages"] for s in run.samples):
        out["life"] = life(run)
    return out


def quantile(values, share):
    values = sorted(values)
    return values[round(share * (len(values) - 1))]


def dump(path, value):
    path.write_text(json.dumps(value, separators=(",", ":")) + "\n")


def full_runs(base, data):
    own = base["planet"]["simulation"]["random_seed"]
    with ProcessPoolExecutor() as pool:
        runs = list(pool.map(full, [(base, seed) for seed in (own, *SHOWN)]))
    for run in runs:
        dump(data / f"seed-{run['seed']}.json", run)
    dump(data / "runs.json", [{"seed": run["seed"], "life": next((e[0] for e in run["events"] if e[1] == "life"), None),
                               "species": run.get("life", {}).get("count", 0)} for run in runs])


def grid(base, data):
    jobs = [(base, m, d, h, t) for m in MASSES for d in DEPTHS for h in RADIOACTIVITY for t in TECTONICS]
    with ProcessPoolExecutor() as pool:
        worlds = list(pool.map(variation, jobs, chunksize=8))
    (data / "grid.json").write_text("[\n" + ",\n".join(
        json.dumps(g, separators=(",", ":")) for g in worlds) + "\n]\n")


def seeds(base, data):
    results = ensemble.many(base, SEEDS)
    duration = planet.build(base, None).duration_years
    ages = [duration * i / 50 for i in range(51)]
    ends = [r["ocean_ends"] or duration for r in results]
    alive = [r for r in results if r["life_begins"] is not None]
    dump(data / "about.json", {
        "engine": __version__, "fields": FIELDS, "about": describe(), "habitats": HABITATS,
        "chemicals": chemicals.NAMES, "donors": [d[0] for d in chemicals.DONORS],
        "acceptors": [a[0] for a in chemicals.ACCEPTORS],
        "grid_years": [short(t / YEAR, 6) for t in sample_times(duration * YEAR, GRID_SAMPLES)],
        "options": {"mass": MASSES, "depth": DEPTHS, "heat": RADIOACTIVITY, "tectonics": TECTONICS},
        "seeds": {
            "count": SEEDS, "ages": ages,
            "ocean": [ensemble.share_alive(results, "ocean_ends", a) for a in ages],
            "contact": [ensemble.share_alive(results, "contact_ends", a) for a in ages],
            "living": [ensemble.share_living(results, a) for a in ages],
            "ocean_ends": [short(quantile(ends, q)) for q in (0.05, 0.5, 0.95)],
            "began": len(alive), "alive_at_end": sum(r["alive_at_end"] for r in alive),
            "life_events": {kind: sum(kind in r["events"] for r in alive) for kind in LIFE_EVENTS},
            "influence": ensemble.influence(results, "ocean_ends", duration),
            "life_influence": {name: ensemble.rank_correlation([r["draws"][name] for r in results],
                                                               [float(r["life_begins"] is not None) for r in results])
                               for name in results[0]["draws"]}},
    })


def main():
    base = yaml.safe_load((ROOT / "worlds/nereid.yaml").read_text())
    data = ROOT / "viewer/data"
    data.mkdir(exist_ok=True)
    for name, job in (("runs", full_runs), ("grid", grid), ("seeds", seeds)):
        if len(sys.argv) < 2 or name in sys.argv[1:]:
            job(base, data)
            print(name, "written")


if __name__ == "__main__":
    main()
