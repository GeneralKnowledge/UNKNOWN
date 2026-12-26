"""Checks on life: it must obey the chemistry, and it must not know what planet it is on."""

import ast
import random
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
import yaml

from planetengine import planet as planets
from planetengine.constants import MYR
from planetengine.engine import Simulation, load_checkpoint, save
from planetengine.life import ecology, genome
from planetengine.life.chemicals import (ACCEPTORS, CARBON_DIOXIDE, COUNT, DONORS, HYDROGEN, METHANE,
                                         ORGANIC, SULPHATE, SULPHIDE)
from planetengine.life.habitat import Habitat
from planetengine.modules.biosphere import Biosphere
from planetengine.modules.chemistry import LOSS
from planetengine.modules.ocean import Ocean

ROOT = Path(__file__).parent.parent
EATER = {"radius": 4e-7, "suits": 320.0, "parts": [
    {"kind": "reaction", "donor": 0, "acceptor": 0, "amount": 0.05}, {"kind": "intake", "amount": 0.02}]}


def nereid(seed, years=1.0e9, origin_rate=1e-6):
    """A short run with life almost sure to start, so that there is something to check."""
    spec = yaml.safe_load((ROOT / "worlds/nereid.yaml").read_text())
    world = planets.build(spec, seed)
    world.duration_years = years
    world.draws["origin_rate"] = origin_rate
    return world


@pytest.fixture(scope="module")
def lively():
    return Simulation(nereid(4)).run(samples=60)


def places(supply):
    """Open water, vents with this much hydrogen (mol/yr), and quiet rock."""
    stock = [1e-3, 2.0, 0.01, 0.05, 0.01, 1e-6, 0.0]
    vents = [0.0] * COUNT
    vents[HYDROGEN] = vents[CARBON_DIOXIDE] = supply
    flow = max(supply, 1e9) * 2
    return [Habitat("open water", 270.0, 1.7e19, 0.0, list(stock), [0.0] * COUNT, LOSS),
            Habitat("vents", 320.0, flow * 0.01, flow, list(stock), vents, LOSS),
            Habitat("rock", 300.0, 2.6e15, 2.6e10, list(stock), [0.0] * COUNT, LOSS)]


def test_life_never_looks_at_the_planet():
    for path in (ROOT / "planetengine/life").glob("*.py"):
        for node in ast.walk(ast.parse(path.read_text())):
            if isinstance(node, ast.ImportFrom) and node.level:
                assert node.level == 1, f"{path.name} reaches outside the life package"


def test_known_energy_of_making_methane():
    """4 H2 + CO2 -> CH4 releases about 131 kJ at standard strength, pH 7, so 16 kJ per electron."""
    one_bar = [0.78, 1000.0, 1000.0, 1000.0, 1000.0, 1000.0, 1000.0]
    released = ecology.energy(0, 0, np.array(one_bar), 298.0, ecology._DONOR, ecology._ACCEPTOR)
    assert released * 8 == pytest.approx(131, rel=0.05)


def test_eaters_draw_hydrogen_down_to_the_natural_limit():
    """In real sediments methane makers leave a few to a few tens of nanomol per litre. Not matched to this."""
    stock = ecology.settle([EATER], [[0.0], [1e6], [0.0]], places(6e11), 40.0, 1e6, most=3000)[1]
    assert 1e-9 < stock[1, HYDROGEN] * 1e-3 < 1e-7


def test_nothing_lives_without_energy():
    empty = places(0.0)
    for h in empty:
        h.stock = [1e-15] * COUNT
    biomass = ecology.settle([EATER], [[1e9], [1e9], [1e9]], empty, 40.0, 1e6, most=3000)[0]
    assert biomass.sum() == 0


def test_more_energy_carries_more_life():
    mass = [ecology.settle([EATER], [[0.0], [1e6], [0.0]], places(s), 40.0, 1e6, most=3000)[0].sum()
            for s in (1e10, 1e11, 1e12)]
    assert mass[1] == pytest.approx(10 * mass[0], rel=0.2)
    assert mass[2] == pytest.approx(10 * mass[1], rel=0.2)


def test_every_reaction_balances_electrons():
    for used, left, electrons, _ in DONORS + ACCEPTORS:
        carbon = {CARBON_DIOXIDE: 4, METHANE: -4, ORGANIC: 0}
        sulphur = {SULPHATE: 6, SULPHIDE: -2}
        for states in (carbon, sulphur):
            if used in states and left in states:
                assert abs(states[used] - states[left]) == electrons


def test_life_neither_makes_nor_loses_matter(lively):
    """What life gives off, less what it takes, must hold no net carbon or sulphur."""
    checked = 0
    for state in lively.samples:
        if not state["lineages"]:
            continue
        for h in state["habitats"]:
            if h["volume"] <= 0:
                continue
            flow = [state["made"][h["name"]][c] - state["taken"][h["name"]][c] * state["stocks"][h["name"]][c]
                    for c in range(COUNT)]
            for group in ((CARBON_DIOXIDE, METHANE, ORGANIC), (SULPHATE, SULPHIDE)):
                size = sum(state["made"][h["name"]][c] for c in group)
                assert abs(sum(flow[c] for c in group)) <= 0.001 * size + 1.0
            checked += 1
    assert checked > 30


def test_hunters_live_off_what_the_rest_grow():
    """Hunters can evolve and last, and never get more energy than the community takes from chemistry."""
    state, hunted = pond(1, seed=3)
    assert hunted > 100
    assert 0 < sum(one["hunting"] for one in state.lineages) < sum(sum(one["energy"]) for one in state.lineages)


def test_parts_fit_inside_the_cell(lively):
    for one in lively.samples[-1]["lineages"]:
        _, amounts, traits = ecology.arrays([one["genome"]])
        assert ecology.upkeep(traits, 0, 40.0)[1] < 1
        assert one["genome"]["radius"] >= genome.SMALLEST_CELL


def test_family_tree_holds_together(lively):
    end = lively.samples[-1]
    seen = [one["id"] for one in end["lineages"]] + [one["id"] for one in end["fossils"]]
    assert len(seen) == len(set(seen)) > 1
    assert len(end["ancestry"]) == end["next_species"] - 1
    assert all(end["ancestry"][one["id"] - 1] == one["parent"] < one["id"] for one in end["lineages"] + end["fossils"])


def test_same_seed_same_life(lively):
    again = Simulation(nereid(4)).run(samples=60)
    assert again.samples == lively.samples and again.events == lively.events


def test_how_often_we_look_changes_nothing(lively):
    assert Simulation(nereid(4)).run(samples=20).samples[-1] == lively.samples[-1]


def test_resume_with_life(lively, tmp_path):
    save(lively, tmp_path / "run.db")
    middle = load_checkpoint(tmp_path / "run.db", 5e8)
    assert middle["state"]["lineages"]
    rest = Simulation(lively.planet).run(samples=60, resume=middle)
    assert rest.samples[-1] == lively.samples[-1]


def test_no_life_when_switched_off():
    world = nereid(4)
    world.life["origin"] = False
    end = Simulation(world).run(samples=20).samples[-1]
    assert not end["lineages"] and not end["fossils"]


def pond(richness, seed, steps=500):
    """Evolution alone, in unchanging habitats: proof that life needs no planet."""
    planet = SimpleNamespace(seed=seed, draws={"upkeep": 5.0, "origin_rate": 1.0, "mutation_tempo": 40.0},
                             life={"origin": True, "present": True, "evolves": True})
    spots = [{"name": h.name, "temperature": h.temperature, "volume": h.volume, "exchange": h.exchange,
              "inflow": h.inflow, "loss": h.loss} for h in places(6e11 * richness)]
    state = SimpleNamespace(time=0.0, habitats=spots, made={}, taken={}, lineages=[], fossils=[], next_species=1, ancestry=[],
                            failed_origins=0, stocks={h.name: [x * h.volume for x in h.stock] for h in places(6e11)})
    life, water = Biosphere(planet), Ocean(planet)
    life.start(state)
    hunted = 0
    for _ in range(steps):
        life.step(state, MYR)
        water.step(state, MYR)
        state.time += MYR
        hunted += any(one["hunting"] > 0.5 * sum(one["energy"]) and sum(one["biomass"]) > 1e6
                      for one in state.lineages)
    return state, hunted


def test_species_split_up_the_work():
    """From one kind of first cell, evolution should find at least two ways of living."""
    state, _ = pond(1, seed=2)
    ways = {(p["donor"], p["acceptor"]) for one in state.lineages for p in one["genome"]["parts"]
            if p["kind"] == "reaction" and sum(one["biomass"]) > 1e4}
    assert len(ways) >= 2


def test_mutation_never_edits_the_parent():
    rng, before = random.Random(1), repr(EATER)
    for _ in range(500):
        genome.mutate(EATER, rng)
    assert repr(EATER) == before
