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
from planetengine.life.chemicals import (ACCEPTORS, CARBON_DIOXIDE, CARBON_PER_PHOSPHORUS, COUNT, DONORS, HYDROGEN, IRON,
                                         METHANE, ORGANIC, OXYGEN, PHOSPHATE, SULPHATE, SULPHIDE)
from planetengine.life.habitat import Habitat
from planetengine.modules.biosphere import Biosphere
from planetengine.modules.chemistry import IN_ROCK, KEPT, LOSS
from planetengine.modules.ocean import Ocean

DONOR_OF = {row[0]: i for i, row in enumerate(DONORS)}
ACCEPTOR_OF = {row[0]: i for i, row in enumerate(ACCEPTORS)}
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
    stock = [1e-3, 2.0, 0.01, 0.05, 0.01, 1e-6, 0.0, 1e-3, 1e-6]
    vents = [0.0] * COUNT
    vents[HYDROGEN] = vents[CARBON_DIOXIDE] = supply
    flow = max(supply, 1e9) * 2
    spots = [Habitat("open water", 270.0, 1.7e19, 0.0, list(stock), [0.0] * COUNT, LOSS),
             Habitat("vents", 320.0, flow * 0.01, flow, list(stock), vents, list(LOSS)),
             Habitat("rock", 300.0, 2.6e15, 2.6e10, list(stock), [0.0] * COUNT, list(LOSS))]
    for h in spots[1:]:                                 # rock keeps phosphate in the water that sits on it
        h.loss[PHOSPHATE], h.inflow[PHOSPHATE] = KEPT, KEPT * IN_ROCK * h.volume
    return spots


def shiner(donor, stages):
    return {"radius": 4e-7, "suits": 290.0, "parts": [{"kind": "light", "donor": donor, "stages": stages, "amount": 0.05},
                                                      {"kind": "intake", "amount": 0.05}]}


BURNER = {"radius": 4e-7, "suits": 290.0, "parts": [
    {"kind": "reaction", "donor": DONOR_OF[ORGANIC], "acceptor": ACCEPTOR_OF[SULPHATE], "amount": 0.05}, {"kind": "intake", "amount": 0.05}]}
CROWD = [EATER, BURNER, shiner(5, 2)]


def sunlit(light=80.0):
    """The same places with a lit layer on top, 100 m deep over an Earth-sized sea, with air above it."""
    spots = places(6e11)
    air = [0.0] * COUNT
    air[HYDROGEN], air[METHANE], air[OXYGEN] = 2.3e20, 1.3e20, 1.4e20
    gone = list(LOSS)
    gone[HYDROGEN], gone[SULPHATE], gone[OXYGEN] = 1e-4, 1e-7, 1e-7
    inflow = [0.0] * COUNT
    inflow[HYDROGEN], inflow[SULPHATE], inflow[PHOSPHATE], inflow[CARBON_DIOXIDE] = 2e12, 1e12, 1e11, 1e17
    gone[CARBON_DIOXIDE] = 1.0
    for h in spots[1:]:
        h.temperature = 290.0
    stock = list(spots[0].stock)
    return spots + [Habitat("sunlit water", 290.0, 3.6e16, 3.6e15, stock, inflow, gone, light=light, lit_area=3.6e14, air=air,
                            sinking=0.15, buried=0.02, death=12.0, air_scale=1.8e8)]


def test_life_never_looks_at_the_planet():
    for path in (ROOT / "planetengine/life").glob("*.py"):
        for node in ast.walk(ast.parse(path.read_text())):
            if isinstance(node, ast.ImportFrom) and node.level:
                assert node.level == 1, f"{path.name} reaches outside the life package"


def test_known_energy_of_making_methane():
    """4 H2 + CO2 -> CH4 releases about 131 kJ at standard strength, pH 7, so 16 kJ per electron."""
    one_bar = [0.78] + [1000.0] * (COUNT - 1)
    released = ecology.energy(0, 0, np.array(one_bar), 298.0, ecology._DONOR, ecology._ACCEPTOR)
    assert released * 8 == pytest.approx(131, rel=0.05)


def test_eaters_draw_hydrogen_down_to_the_natural_limit():
    """In real sediments methane makers leave a few to a few tens of nanomol per litre. Not matched to this."""
    stock = ecology.settle([EATER], [[0.0], [1e6], [0.0]], places(6e11), 40.0, 1e6)[1]
    assert 1e-9 < stock[1, HYDROGEN] * 1e-3 < 1e-7


def test_nothing_lives_without_energy():
    empty = places(0.0)
    for h in empty:
        h.stock = [1e-15] * COUNT
    biomass = ecology.settle([EATER], [[1e9], [1e9], [1e9]], empty, 40.0, 1e6)[0]
    assert biomass.sum() == 0


def test_more_energy_carries_more_life():
    mass = [ecology.settle([EATER], [[0.0], [1e6], [0.0]], places(s), 40.0, 1e6)[0].sum()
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


CARBON = {CARBON_DIOXIDE: 1, METHANE: 1, ORGANIC: 1}
SULPHUR = {SULPHATE: 1, SULPHIDE: 1}
PHOSPHORUS = {PHOSPHATE: 1, ORGANIC: 1 / CARBON_PER_PHOSPHORUS}
ELECTRONS = {HYDROGEN: 2, METHANE: 8, SULPHIDE: 8, ORGANIC: 4, OXYGEN: -4, IRON: 1}      # against CO2, sulphate, water


def ledger(group, spans, monkeypatch):
    """What came in, less what went out, less what is kept, as a share of all three, for every call of the solver."""
    weight = np.array([group.get(c, 0) for c in range(COUNT)])
    solver, errors = ecology.solve, []

    def solve(*given):
        before, stock, room, inflow, loss, buried, dt = given[1].copy(), given[1], given[8], given[10], given[11], given[15], given[25]
        found = solver(*given)
        rain, done, usual, owed = found[3], found[5], found[6], found[7]
        lost = buried if len(stock) > 1 else np.ones(1)         # from a place on its own all that sinks is handed on
        came = (weight * inflow).sum() * done
        went = (weight * loss * usual * room).sum() * done + group.get(ORGANIC, 0) * (rain * lost).sum() * dt
        kept = (weight * room * (stock - before)).sum() + (weight * owed).sum()
        size = (abs(weight) * (inflow + loss * usual * room)).sum() * done + (abs(weight) * room * abs(stock - before)).sum()
        errors.append(abs(came - went - kept) / size)
        return found

    monkeypatch.setattr(ecology, "solve", solve)
    spots = sunlit()
    biomass = np.full((len(spots), len(CROWD)), 1e6)
    for years in spans:
        biomass, stock, *_ = ecology.settle(CROWD, biomass, spots, 40.0, years)
        for h, now in zip(spots, stock):
            h.stock = list(now)
    return errors, biomass


@pytest.mark.parametrize("group", [CARBON, SULPHUR, PHOSPHORUS, ELECTRONS], ids=["carbon", "sulphur", "phosphorus", "electrons"])
def test_life_neither_makes_nor_loses_matter(group, monkeypatch):
    """What arrives either leaves or is still there, for each element and for electrons, in an upheaval as in a calm sea.
    The first years are held to less: bodies hold phosphorus too, and the ledger counts only the water."""
    errors, biomass = ledger(group, [1e3, 1e5, 1e6] + [1e8] * 12, monkeypatch)
    assert biomass[3].sum() > 1e12
    assert max(errors) < 0.005 and max(errors[-18:]) < 1e-6


def test_oxygen_comes_only_from_splitting_water_with_light():
    def oxygen(crowd, light):
        spots = sunlit(light)
        return ecology.settle(crowd, np.full((4, len(crowd)), 1e6), spots, 40.0, 1e6)[1][3, OXYGEN]
    assert oxygen(CROWD, 80.0) > 1e6 * max(oxygen(CROWD[:2], 80.0), oxygen(CROWD, 0.0))


def test_water_takes_two_stages_of_light():
    """One stage lifts an electron 0.9 V. Water holds its electrons at +0.8 V and CO2 needs them near -0.45 V."""
    def growth(donor, stages):
        return ecology.look([shiner(donor, stages)], np.full((4, 1), 1e3), sunlit(), 40.0)[3, 0]
    assert growth(5, 2) > 1 > 0 > growth(5, 1)
    assert growth(2, 1) > 1                             # sulphide gives its electrons up more easily


def test_hunters_live_off_what_the_rest_grow():
    """Hunters can evolve and last, and never get more energy than the community takes from chemistry."""
    lasted = []
    for seed in (1, 2, 3, 4):                           # how long they last differs a lot from pond to pond
        state, hunted = pond(1, seed)
        lasted.append(hunted)
        assert sum(one["hunting"] for one in state.lineages) < sum(sum(one["energy"]) for one in state.lineages)
    assert min(lasted) > 0 and max(lasted) > 100


def test_parts_fit_inside_the_cell(lively):
    for one in lively.samples[-1]["lineages"]:
        _, amounts, traits, _ = ecology.arrays([one["genome"]])
        assert ecology.upkeep(traits, 0, 40.0, 0.3)[1] < 1
        assert one["genome"]["radius"] >= genome.SMALLEST_CELL


def test_family_tree_holds_together(lively):
    end = lively.samples[-1]
    seen = [one["id"] for one in end["lineages"]] + [one["id"] for one in end["fossils"] + end["sleeping"]]
    assert len(seen) == len(set(seen)) > 1
    assert len(end["ancestry"]) == end["next_species"] - 1
    assert all(end["ancestry"][one["id"] - 1] == one["parent"] < one["id"] for one in end["lineages"] + end["fossils"] + end["sleeping"])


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
    planet = SimpleNamespace(name="test", neighbour=None, link=None, seed=seed, luck=seed, star=None, draws={"upkeep": 5.0, "origin_rate": 1.0, "mutation_tempo": 40.0},
                             life={"origin": True, "present": True, "evolves": True, "several": False, "founders": None})
    spots = [{"name": h.name, "temperature": h.temperature, "volume": h.volume, "exchange": h.exchange,
              "inflow": h.inflow, "loss": h.loss, "air": h.air} for h in places(6e11 * richness)]
    state = SimpleNamespace(time=0.0, hydrogen_moles=-1.0, overhead=[], touched="", air_weight=0.0, origins=0, strikes=[], crises=[], toll=[], strains=[], arrivals=[], waiting=[], landed=[], struck_out=0, habitats=spots, settled={}, rain={}, lineages=[],
                            sleeping=[], fossils=[], next_species=1, ancestry=[], failed_origins=0, stocks={h.name: [x * h.volume for x in h.stock] for h in places(6e11)})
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


def test_no_answer_holds_more_than_there_was():
    """A vent on a young Earth, where the solver once ran away to 1e26 mol/m3 of oxygen and found that close enough."""
    with np.load(Path(__file__).parent / "data" / "vent.npz") as kept:
        given = [kept[name] if kept[name].ndim else kept[name].item() for name in sorted(kept.files)]
    before = given[1].copy()
    found = ecology.solve(*given)
    assert given[1].max() < 10 * before.max()
    assert found[5] == given[25]                      # and it follows the whole step
