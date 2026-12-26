"""Scenarios: circumstances with room to vary. Rolling one gives a planet, and physics decides whether it may exist.

In a scenario file any setting of a planet may be a value, {from, to} for an even draw, {from, to, log: true} for an
even draw over sizes, or {one_of: [...]}. `orbit.light`, in place of a distance, is how much light arrives, 1 for Earth. Three kinds of chance are kept apart:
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
from planetengine.sky import luminosity, steady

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


def _distance_for(light, orbit):
    """Where the planet must circle to get `light` times what Earth gets from the sun, halfway through the stars' quiet
    years, when the light of all stars is counted. Stars closer in than that shine together with the main one."""
    def glow(mass):
        return luminosity(mass, 0.4 * steady(mass))

    others = [orbit[k] for k in ("second_star", "third_star") if orbit.get(k)]
    distance = math.sqrt(glow(orbit["star_mass"]) / light)
    for _ in range(5):
        near = glow(orbit["star_mass"]) + sum(glow(s["mass"]) for s in others if s["separation"] < distance)
        far = sum(glow(s["mass"]) / s["separation"] ** 2 for s in others if s["separation"] >= distance)
        distance = math.sqrt(near / max(light - far, 0.1 * light))
    return distance


def roll(scenario, rng):
    """One planet from a scenario. Settings that depend on each other are finished here: air adds up to one."""
    spec = _drawn(merged(COMMON, scenario["planet"]), rng)
    air = spec.setdefault("atmosphere", {})
    air["nitrogen"] = max(0.0, round(1 - sum(v for k, v in air.items() if k not in ("pressure_bar", "nitrogen")), 6))
    star = spec.get("orbit", {})
    if "light" in star:
        star["stellar_distance"] = float(f"{_distance_for(star.pop('light'), star):.4g}")
    if star.get("type") == "star":          # heavy stars burn out early, so the run may have to be shorter
        masses = [float(star.get("star_mass", 1.0))] + [float(star[k]["mass"]) for k in ("second_star", "third_star") if star.get(k)]
        length = spec["simulation"]["duration_years"]
        if not star.get("star_leaves_after_years"):
            length = min(length, 0.95 * steady(max(masses)) - star.get("star_age", 0))
        spec["simulation"]["duration_years"] = float(f"{length:.3g}")
    beside = spec.get("neighbour")
    if beside and "light" in beside.get("orbit", {}):
        beside["orbit"]["stellar_distance"] = float(f"{_distance_for(beside['orbit'].pop('light'), star):.4g}")
        # Two planets need room: at least ten times the reach of their own pull (Hill radius) between them.
        both = spec["physical"]["mass_earth"] + beside.get("physical", spec["physical"])["mass_earth"]
        room = 5 * (both * 3.0e-6 / (3 * star["star_mass"])) ** (1 / 3)
        nearest = 1.01 * star["stellar_distance"] * (1 + room) / (1 - room)
        beside["orbit"]["stellar_distance"] = float(f"{max(nearest, beside['orbit']['stellar_distance']):.4g}")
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
