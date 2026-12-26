"""Does evolution on this planet keep inventing? Four measures after the MODES toolbox (Dolson and others, 2019).

At evenly spaced moments only species that still have descendants one moment later count; the rest is noise that chance would
throw up anyway. Of each, only the parts that matter count: a part whose loss would not slow its owner down is baggage. What is left,
with the power of ten of its size and the place where it lives, is a design.

  change      designs that were not there the moment before
  novelty     designs that were never there before
  complexity  the most parts that matter in one body
  ecology     variety of designs side by side, in bits (Shannon entropy): 3 bits is as varied as 8 designs in equal numbers

None of the four is a score, and high numbers are not better planets.
"""

import math
from types import SimpleNamespace

import numpy as np

from planetengine.constants import YEAR
from planetengine.history import home_of
from planetengine.life.genome import body
from planetengine.modules.biosphere import Biosphere

MOMENTS = 16
LEAST_YEARS = 2e6          # between two moments; less than a few steps of the engine says nothing
WEAKER = 0.01              # a part matters if without it growth falls by this share of the usual deaths


def name_of(part):
    return " ".join([part["kind"], *(str(part[k]) for k in ("donor", "acceptor", "stages") if k in part)])


def designs(world, sample, lasting):
    """{species id: design} for the species that last. Every part of each is taken away in turn, at its home, among its neighbours."""
    keeper = Biosphere(world)
    keeper.strains = sample.get("strains", [])
    habitats = keeper._habitats(SimpleNamespace(**sample))
    everyone = sample["lineages"]
    trials = []
    for one in everyone:
        if one["id"] in lasting:
            genome = one["genome"]
            trials.append((one, None, genome))
            trials += [(one, part, genome | {"parts": [p for p in genome["parts"] if p is not part]}) for part in genome["parts"]]
    if not trials:
        return {}
    crowd = np.array([one["biomass"] + [] for one in everyone]).T
    growth = np.concatenate([keeper._growth([one["genome"] for one in everyone] + [genome for _, _, genome in some],
                                            np.hstack([crowd, np.full((len(habitats), len(some)), 1e-3)]), habitats)[:, len(everyone):]
                             for some in (trials[i:i + 60] for i in range(0, len(trials), 60))], axis=1)
    out, whole = {}, 0.0
    for (one, part, _), rates in zip(trials, growth.T):
        home = home_of(one)
        if part is None:
            whole = rates[home]
            out[one["id"]] = (set(), math.floor(math.log10(2 * body(one["genome"])["body_radius"])), home)
        elif rates[home] < whole - WEAKER * habitats[home].death:
            out[one["id"]][0].add(name_of(part))
    return {i: (tuple(sorted(parts)), size, home) for i, (parts, size, home) in out.items()}


def measure(world, run):
    """The four measures through time, or None if there was too little life or time to tell."""
    samples = [s for s in run.samples if s["lineages"]]
    if len(samples) < 4:
        return None
    first, last = samples[0]["time"], samples[-1]["time"]
    count = min(MOMENTS, int((last - first) / YEAR / LEAST_YEARS))
    if count < 4:
        return None
    marks = []
    for k in range(count + 1):
        near = min(samples, key=lambda s: abs(s["time"] - first - (last - first) * k / count))
        if not marks or near is not marks[-1]:
            marks.append(near)
    ancestry = samples[-1]["ancestry"]
    out, before, ever = {"years": [], "change": [], "novelty": [], "complexity": [], "ecology": []}, set(), set()
    for now, later in zip(marks, marks[1:]):
        here, lasting = {one["id"] for one in now["lineages"]}, set()
        for one in later["lineages"]:
            up = one["id"]
            while up and up not in here:
                up = ancestry[up - 1]
            lasting.add(up)
        found = list(designs(world, now, lasting - {0}).values())
        kinds = set(found)
        shares = [found.count(x) / len(found) for x in kinds]
        out["years"].append(float(f"{now['time'] / YEAR:.4g}"))
        out["change"].append(len(kinds - before))
        out["novelty"].append(len(kinds - ever))
        out["complexity"].append(max((len(parts) for parts, _, _ in kinds), default=0))
        out["ecology"].append(round(-sum(x * math.log2(x) for x in shares), 2) + 0.0)
        before, ever = kinds, ever | kinds
    third = max(1, len(out["novelty"]) // 3)
    middle, end = (sum(out["novelty"][a:b]) / third for a, b in ((-2 * third, -third), (-third, None)))
    out["designs"] = len(ever)
    out["late"] = round(end, 2)
    out["pace"] = "stopped" if end == 0 else "slower" if end < 0.5 * middle else "faster" if end > 2 * middle else "steady"
    return out
