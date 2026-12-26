"""Scenarios: circumstances with room to vary. Rolling one gives a planet, and physics decides whether it may exist.

In a scenario file any setting of a planet may be a value, {from, to} for an even draw, {from, to, log: true} for an
even draw over sizes, or {one_of: [...]}. Three kinds of chance are kept apart:
  experiment  which circumstances are tried: scenario and settings
  world       the numbers of this planet that science does not pin down (simulation.random_seed)
  evolution   origins and mutations, everything that happens to life (simulation.evolution_seed)
"""

import copy
import math
import random
from pathlib import Path

import yaml

from planetengine import planet

FOLDER = Path(__file__).resolve().parent.parent / "scenarios"
COMMON = {"biology": {"abiogenesis_enabled": True, "evolution_enabled": True}, "simulation": {"duration_years": 4.5e9}}
TRIES = 200


def load_all(folder=FOLDER):
    """Every scenario by its file name. Those that need physics we do not have say so in `waits_for`."""
    return {path.stem: {"id": path.stem, **yaml.safe_load(path.read_text(encoding="utf-8"))} for path in sorted(Path(folder).glob("*.yaml"))}


def _drawn(value, rng):
    if isinstance(value, dict):
        if set(value) <= {"from", "to", "log"} and "from" in value:
            low, high = float(value["from"]), float(value["to"])
            drawn = math.exp(rng.uniform(math.log(low), math.log(high))) if value.get("log") else rng.uniform(low, high)
            return float(f"{drawn:.4g}")
        if set(value) == {"one_of"}:
            return _drawn(rng.choice(value["one_of"]), rng)
        return {k: _drawn(v, rng) for k, v in value.items()}
    if isinstance(value, list):
        return [_drawn(v, rng) for v in value]
    return value


def merged(base, more):
    """`more` laid over `base`, section by section."""
    out = copy.deepcopy(base)
    for key, value in more.items():
        out[key] = merged(out[key], value) if isinstance(value, dict) and isinstance(out.get(key), dict) else copy.deepcopy(value)
    return out


def roll(scenario, rng):
    """One planet from a scenario. Settings that depend on each other are finished here: air adds up to one."""
    spec = _drawn(merged(COMMON, scenario["planet"]), rng)
    air = spec.setdefault("atmosphere", {})
    air["nitrogen"] = max(0.0, round(1 - sum(v for k, v in air.items() if k not in ("pressure_bar", "nitrogen")), 6))
    star = spec.get("orbit", {})
    if star.get("type") == "star":          # heavy stars burn out early, so the run may have to be shorter
        steady = 1e10 * float(star.get("star_mass", 1.0)) ** -2.5
        spec["simulation"]["duration_years"] = float(f"{min(spec['simulation']['duration_years'], 0.95 * steady - star.get('star_age', 0)):.3g}")
    return spec


def refusal(spec):
    """Why physics does not allow this planet, or None. The checks are the engine's own."""
    try:
        planet.build({"name": "candidate", **copy.deepcopy(spec)})
    except planet.PlanetError as problem:
        return str(problem)
    return None


def candidate(experiment, number, scenarios):
    """Candidate `number` of an experiment: always the same one for the same experiment seed and scenario files."""
    rng = random.Random(f"{experiment}:{number}")
    scenario = scenarios[number % len(scenarios)]       # each scenario gets an equal share
    refused = []
    for _ in range(TRIES):
        spec = roll(scenario, rng)
        problem = refusal(spec)
        if problem is None:
            spec["simulation"]["random_seed"] = rng.randrange(1, 10**6)
            return {"number": number, "scenario": scenario["id"], "spec": spec, "refused": refused}
        refused.append(problem)
    raise ValueError(f"scenario {scenario['id']} gave no possible planet in {TRIES} tries: {refused[-1]}")
