"""Runs the simulations that the viewer shows and writes them to viewer/data. Takes about 30 seconds.

  python tools/export_viewer.py
"""

import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import yaml  # noqa: E402

from planetengine import __version__, ensemble, planet  # noqa: E402
from planetengine.constants import YEAR  # noqa: E402
from planetengine.engine import Simulation  # noqa: E402
from planetengine.state import describe  # noqa: E402

FIELDS = ["ice_thickness", "ocean_depth", "deep_ice", "surface_temperature", "heat_flux",
          "mantle_temperature", "chemical_power", "ocean_temperature", "lithosphere", "melt_rate"]
SEEDS = 400
MASSES = [0.1, 0.2, 0.35, 0.6, 1.0, 2.0, 3.5]
DEPTHS = [3, 10, 20, 40, 80, 150]
RADIOACTIVITY = [0.4, 0.7, 1.0, 2.0]
TECTONICS = ["low", "moderate", "high"]


def short(value):
    return float(f"{value:.3g}")


def record(spec, samples):
    world = planet.build(spec, None)
    run = Simulation(world).run(samples=samples)
    return {
        "mass": world.spec["physical"]["mass_earth"],
        "radius_km": round(world.radius / 1e3), "core_km": round(world.core_radius / 1e3),
        "gravity": round(world.gravity / 9.82, 2),
        "events": [[short(years), kind, text] for years, kind, text in run.events],
        "tracks": [[short(s[name]) for s in run.samples] for name in FIELDS],
    }, [short(s["time"] / YEAR) for s in run.samples]


def variation(job):
    base, mass, depth, heat, tectonics = job
    spec = json.loads(json.dumps(base))["planet"]
    spec["physical"] = {"mass_earth": mass}
    spec["hydrosphere"]["ocean_depth_km"] = depth
    spec["interior"].update(radiogenic_heat=heat, tectonic_activity=tectonics)
    out, _ = record(spec, 60)
    return {"depth": depth, "heat": heat, "tectonics": tectonics, **out}


def quantile(values, share):
    values = sorted(values)
    return values[round(share * (len(values) - 1))]


def main():
    base = yaml.safe_load((ROOT / "worlds/nereid.yaml").read_text())
    data = ROOT / "viewer/data"
    data.mkdir(exist_ok=True)

    nereid, times = record(base, 300)
    with ProcessPoolExecutor() as pool:
        grid = list(pool.map(variation, [(base, m, d, h, t) for m in MASSES for d in DEPTHS
                                         for h in RADIOACTIVITY for t in TECTONICS], chunksize=8))
    _, grid_times = record(base, 60)
    (data / "grid.json").write_text("[\n" + ",\n".join(
        json.dumps(g, separators=(",", ":")) for g in grid) + "\n]\n")

    results = ensemble.many(base, SEEDS)
    duration = planet.build(base, None).duration_years
    ages = [duration * i / 50 for i in range(51)]
    column = {}
    for index, name in ((1, "ice_thickness"), (2, "ocean_depth")):
        rows = list(zip(*[[row[index] for row in r["track"]] for r in results]))
        column[name] = [[short(quantile(row, q)) for row in rows] for q in (0.05, 0.5, 0.95)]
    ends = [r["ocean_ends"] or duration for r in results]
    summary = {
        "engine": __version__, "fields": FIELDS, "about": describe(), "years": times,
        "grid_years": grid_times, "nereid": {"depth": 80, "heat": 0.7, "tectonics": "moderate", **nereid},
        "options": {"mass": MASSES, "depth": DEPTHS, "heat": RADIOACTIVITY, "tectonics": TECTONICS},
        "seeds": {
            "count": SEEDS, "ages": ages,
            "ocean": [ensemble.share_alive(results, "ocean_ends", a) for a in ages],
            "contact": [ensemble.share_alive(results, "contact_ends", a) for a in ages],
            "ocean_ends": [short(quantile(ends, q)) for q in (0.05, 0.5, 0.95)],
            "band_years": [short(row[0]) for row in results[0]["track"]], "band": column,
            "influence": ensemble.influence(results, "ocean_ends", duration)},
    }
    (data / "nereid.json").write_text(json.dumps(summary, separators=(",", ":")) + "\n")
    print(f"{len(grid)} worlds and {SEEDS} seeds; ocean ends (5%, 50%, 95%):",
          summary["seeds"]["ocean_ends"])


if __name__ == "__main__":
    main()
