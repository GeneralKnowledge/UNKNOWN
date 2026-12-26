"""Runs the simulations that the viewer shows and writes them to viewer/data. Takes about two hours on four cores.

  python tools/export_viewer.py                everything
  python tools/export_viewer.py runs           only the full runs, for every world
  python tools/export_viewer.py earth seeds    one world, one kind
"""

import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import yaml  # noqa: E402

from planetengine import ensemble, planet, record  # noqa: E402
from planetengine.record import short  # noqa: E402

SHOWN = range(1, 9)       # full runs to look into, besides the seed in the world file; not chosen by result
LIFE_EVENTS = ("life", "settles rock", "settles open water", "settles land", "light", "light 5", "oxygen", "hunters", "bodies", "visible",
               "handful", "land bodies", "large hunters", "back to sea", "snowball", "settles high ground", "settles clouds", "flight", "roles", "plague")


# For each world: how many seeds to count over, and the event that ends its good years.
WORLDS = {"garden": (24, "steam"), "nereid": (100, "ocean_ends"), "thalassa": (24, "steam"), "skerra": (24, "steam"), "isfell": (24, "ocean_ends"),
          "ondra": (24, "steam"), "earth": (24, "steam")}


def quantile(values, share):
    values = sorted(values)
    return values[round(share * (len(values) - 1))]


def dump(path, value):
    path.write_text(json.dumps(value, separators=(",", ":")) + "\n")


def full(job):
    return record.full(*job)


def about(name, base, data):
    dump(data / "about.json", record.about(planet.build(base, None)))


def full_runs(name, base, data):
    own = base["planet"]["simulation"]["random_seed"]
    with ProcessPoolExecutor() as pool:
        runs = list(pool.map(full, [(base, seed) for seed in (own, *(x for x in SHOWN if x != own))]))
    dump(data / "own.json", runs[0])
    lines = ",\n".join(json.dumps(run, separators=(",", ":")) for run in runs[1:])
    (data / "others.json").write_text(f"[\n{lines}\n]\n")
    dump(data / "runs.json", [{"seed": run["seed"], "life": next((e[0] for e in run["events"] if e[1] in ("life", "given")), None),
                               "species": run.get("life", {}).get("count", 0)} for run in runs])


def seeds(name, base, data):
    count, end = WORLDS[name]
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
    jobs = {"about": about, "runs": full_runs, "seeds": seeds}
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
