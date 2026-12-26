"""A planet that begins with creatures: they are given, the record says so, and the rules are the same for them."""

import numpy as np
import pytest
import yaml

from planetengine import planet
from planetengine.engine import Simulation
from planetengine.life import ecology, founders
from planetengine.life.chemicals import CARBON_PER_PHOSPHORUS, COUNT, DONORS, ORGANIC, PHOSPHATE
from planetengine.life.genome import body
from planetengine.planet import PlanetError
from planetengine.record import species


def garden(years=1.5e6, seed=8, **biology):
    spec = yaml.safe_load(open("worlds/garden.yaml", encoding="utf-8"))["planet"]
    spec["simulation"]["duration_years"] = years
    spec["biology"].update(biology)
    return planet.build(spec, seed)


@pytest.fixture(scope="module")
def grown():
    return Simulation(garden()).run(samples=20)


def test_given_creatures_find_a_living(grown):
    """From germs to bodies over a metre, on land and in the sea, with several sizes of eaters in each."""
    end = grown.final
    for place in (3, 4):
        here = [body(one["genome"]) for one in end.lineages if one["biomass"][place] > 1e10]
        eaters = sorted(shape["body_radius"] for shape in here if shape["mouth"])
        assert len(eaters) >= 2 and eaters[-1] > 100 * eaters[0]
    sizes = [2 * body(one["genome"])["body_radius"] for one in end.lineages]
    assert min(sizes) < 2e-6 and max(sizes) > 1
    assert end.oxygen > 0.1


def test_the_record_says_they_were_given(grown):
    kinds = [kind for _, kind, _ in grown.events]
    assert kinds.count("given") == 1
    assert not {"life", "metre", "legs", "hunters", "light"} & set(kinds)       # nobody's first
    assert any("given" in species(one) for one in grown.samples[-1]["lineages"])
    begun = [one for one in grown.samples[-1]["lineages"] if one["parent"]]
    assert begun and not any("given" in one for one in begun)


def test_everyone_given_is_accounted_for(grown):
    end = grown.final
    assert not end.waiting
    assert sum(parent == 0 for parent in end.ancestry) + len(end.turned_away) == len(founders.FOUNDERS)


def test_a_list_of_your_own():
    mine = [{"name": "green speck", "lives": "sunlit water", "size": 2e-6, "light": 0.1, "intake": 0.05}]
    end = Simulation(garden(1e5, founders=mine)).run(samples=4)
    assert "green speck" in [one.get("given") for sample in end.samples for one in sample["lineages"]]
    with pytest.raises((PlanetError, founders.Unfit)):
        Simulation(garden(1e5, founders=[mine[0] | {"wheels": 4}])).run(samples=4)


def test_no_phosphate_is_lost_when_light_feeds_on_the_dead():
    genome = founders.genome({"name": "x", "size": 1e-6, "light": 0.1, "intake": 0.05}, 298.0)
    next(part for part in genome["parts"] if part["kind"] == "light").update(donor=next(i for i, d in enumerate(DONORS) if d[0] == ORGANIC), stages=1)
    pairs, amounts, traits, lights = ecology.arrays([genome])
    facts, bites = ecology.facts_of(pairs, traits, 298.0, 1.0, 12.0, 0.0, 0.0, 0.3, 10.0, np.zeros((3, 2)), ecology._DONOR)
    growth, net = np.zeros(1), np.zeros(COUNT)
    ecology.rates(np.array([1e-3]), np.array([1e-9, 2.0, 1e-9, 28.0, 1e-9, 0.1, 0.2, 1e-3, 1e-9]), pairs, amounts, lights, facts, bites, 298.0, 1.0,
                  np.ones(COUNT), 100.0, 1.0, 0.0, 0.0, 0.0, growth, net, np.zeros((1, pairs.shape[1] + lights.shape[1])), np.zeros(1), ecology._DONOR, ecology._ACCEPTOR, np.zeros((1, 0)), np.zeros((1, 0)))
    built = 1e-3 * (growth[0] + facts[0, 4]) / CARBON_PER_PHOSPHORUS
    assert built > 0 and abs(net[PHOSPHATE] + net[ORGANIC] / CARBON_PER_PHOSPHORUS) < 1e-6 * built


def test_food_of_two_sizes_feeds_two_eaters():
    """What suits a large eater is no loss to a small one."""
    def meets(eater, food):
        plans = [founders.genome(x, 298.0) for x in (food, eater)]
        pairs, _, traits, _ = ecology.arrays(plans)
        return ecology.facts_of(pairs, traits, 298.0, 1.0, 1.0, 0.0, 0.0, 9.8, 10.0, np.zeros((3, 2)), ecology._DONOR, 1.2)[1][1, 0]
    shapes = {one["name"]: one for one in founders.FOUNDERS}
    stem = shapes["tall branching stem"]
    large, small = meets(shapes["great walker"], stem), meets(shapes["six-legged grazer"], stem)
    assert large[-2] > 1e6 * small[-2]                                         # stems are for the large
    assert small[0] / small.sum() > 0.5 > large[0] / large.sum()


def test_a_recording_never_calls_a_vanished_species_alive():
    """The run drops old fossils, and the record must still know that those species are gone."""
    from planetengine import planet, record
    from planetengine.engine import Simulation
    base = {"planet": {"name": "Test", "physical": {"mass_earth": 1.0}, "orbit": {"type": "star", "stellar_distance": 1.0}, "interior": {"tectonic_activity": "high"},
                       "atmosphere": {"pressure_bar": 1.0, "nitrogen": 0.7895, "oxygen": 0.21, "carbon_dioxide": 0.0005}, "hydrosphere": {"ocean_depth_km": 2.7},
                       "biology": {"founders": True, "evolution_enabled": True}, "simulation": {"duration_years": 6e7, "random_seed": 7}}}
    assert record.about(planet.build(base, 7))["life"]
    run = Simulation(planet.build(base, 7)).run()
    run.samples[-1]["fossils"] = []
    told, alive = record.life(run)["species"], {one["id"] for one in run.samples[-1]["lineages"]}
    assert any(i not in alive for i in told)
    for i, one in told.items():
        assert (one["died"] is None) == (i in alive) and (one["died"] is None or one["died"] >= one["born"])
