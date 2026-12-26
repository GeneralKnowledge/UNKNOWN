"""Many runs of one planet with different seeds, to tell what is likely from what is luck."""

from concurrent.futures import ProcessPoolExecutor

from . import planet as planets
from .constants import YEAR
from .engine import Simulation


def when(run, kind):
    """Years at which an event of this kind happened, or None."""
    return next((years for years, k, _ in run.events if k == kind), None)


def _one(job):
    spec, seed, samples = job
    planet = planets.build(spec, seed)
    run = Simulation(planet).run(samples=samples)
    ends = [t for t in (when(run, "sealed"), when(run, "frozen")) if t is not None]
    return {
        "seed": seed, "draws": planet.draws,
        "ocean_ends": when(run, "frozen"), "contact_ends": min(ends, default=None),
        "volcanoes_end": when(run, "volcanoes end"), "steam": when(run, "steam"),
        "life_begins": when(run, "life") if when(run, "given") is None else when(run, "given"), "alive_at_end": bool(run.samples[-1]["lineages"]),
        "events": {kind: years for years, kind, _ in run.events},
        "track": [[s["time"] / YEAR, s["ice_thickness"], s["ocean_depth"], s["deep_ice"],
                   s["heat_flux"], s["chemical_power"], len(s["lineages"]),
                   sum(sum(one["biomass"]) for one in s["lineages"]),
                   s["surface_temperature"]] for s in run.samples],
    }


def many(spec, count, first_seed=1, samples=120):
    """Results for `count` consecutive seeds, in seed order."""
    jobs = [(spec, first_seed + i, samples) for i in range(count)]
    with ProcessPoolExecutor() as pool:
        return list(pool.map(_one, jobs, chunksize=1))


def share_living(results, years):
    """Share of runs with something alive at `years`."""
    def alive(track):
        return next((row[6] for row in track if row[0] >= years), track[-1][6]) > 0
    return sum(alive(r["track"]) for r in results) / len(results)


def share_alive(results, key, years):
    """Share of runs where the thing `key` marks the end of is still going at `years`."""
    return sum(r[key] is None or r[key] > years for r in results) / len(results)


def rank_correlation(xs, ys):
    """Spearman's: 1 when the two always rise together, -1 when one rises as the other falls."""
    def ranks(values):
        order = sorted(range(len(values)), key=values.__getitem__)
        out = [0.0] * len(values)
        i = 0
        while i < len(order):
            j = i
            while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
                j += 1
            for k in range(i, j + 1):
                out[order[k]] = (i + j) / 2
            i = j + 1
        return out
    a, b = ranks(xs), ranks(ys)
    mean = (len(a) - 1) / 2
    top = sum((x - mean) * (y - mean) for x, y in zip(a, b))
    size = (sum((x - mean) ** 2 for x in a) * sum((y - mean) ** 2 for y in b)) ** 0.5
    return top / size if size else 0.0


def influence(results, key, duration):
    """How strongly each uncertain number moves the time `key` happens."""
    times = [r[key] if r[key] is not None else duration for r in results]
    return {name: rank_correlation([r["draws"][name] for r in results], times)
            for name in results[0]["draws"]}
