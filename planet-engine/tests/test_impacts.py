"""Checks on rocks from space, and on life that travels between two planets."""

import copy
import pickle

import pytest

from planetengine import planet, record
from planetengine.engine import Simulation
from planetengine.life import ecology, genome
from planetengine.modules import impacts

BASE = {"name": "Here", "physical": {"mass_earth": 1.0}, "orbit": {"type": "star", "stellar_distance": 1.0, "impacts": 1.0},
        "interior": {"tectonic_activity": "high"}, "atmosphere": {"pressure_bar": 1.5, "nitrogen": 0.8, "carbon_dioxide": 0.2},
        "hydrosphere": {"ocean_depth_km": 2.7}, "biology": {"abiogenesis_enabled": True, "initial_life": True, "evolution_enabled": True},
        "simulation": {"duration_years": 3e7, "random_seed": 1, "evolution_seed": 1}}


def spec(**more):
    out = copy.deepcopy(BASE)
    for section, values in more.items():
        out.setdefault(section, {}).update(values)
    return out


def test_the_sea_boils_when_a_rock_brings_enough_heat():
    # Siraj & Loeb (2020): about 1.7e19 kg at 20 km/s could boil Earth's sea if all of it went into the water; here half does.
    module = impacts.Impacts(planet.build(spec()))
    size = 2 * (3 * 2 * 1.7e19 / (4 * 3.1416 * impacts.ROCK)) ** (1 / 3) / 1e3
    assert module.effect(size, 20.0)["boiled"] == pytest.approx(2700, rel=0.25)
    assert module.effect(11.0, 20.0)["dark"] == pytest.approx(2.0, rel=0.1)


def test_the_young_planet_is_hit_as_often_as_the_moon_says():
    # Marchi et al. (2014): three to seven rocks of over 500 km after the crust formed.
    large = sum(impacts.NOW * impacts.past(t * 1e6) * 1e6 * 50**-impacts.SLOPE for t in range(4500))
    assert 2 < large < 8


def test_darkness_starves_what_lives_on_light_and_spares_what_does_not():
    from planetengine.modules.biosphere import Biosphere
    from planetengine.life.habitat import Habitat
    life = Biosphere(planet.build(spec()))
    parts = [{"kind": "reaction", "donor": 0, "acceptor": 0, "amount": 0.05}, {"kind": "light", "donor": 5, "stages": 2, "amount": 0.05}]
    plant = {"genome": {"radius": 1e-6, "suits": 298, "long": 1.0, "parts": parts}, "energy": [0.0, 0.0, 0.0, 1.0, 0.0], "hunting": 0.0}
    eater = {**plant, "energy": [1.0, 0.0, 0.0, 0.0, 0.0]}
    sleeper = {**plant, "genome": {**plant["genome"], "parts": parts + [{"kind": "rest", "amount": 0.2}]}}
    left = [life._after_dark(one, ecology.arrays([one["genome"]])[2], 0, 10.0, Habitat("sunlit water", 290.0, 1.0, 0.0, [0.0], [0.0], [0.0])) for one in (plant, eater, sleeper)]
    assert left[0] < 0.05 and left[1] == 1.0 and left[2] > 5 * left[0]


def test_strangers_are_hard_to_digest():
    big = {"radius": 2e-5, "suits": 298, "long": 1.0, "make": 0.3, "parts": [{"kind": "mouth", "amount": 0.1}, {"kind": "reaction", "donor": 3, "acceptor": 2, "amount": 0.1}]}
    small = {"radius": 1e-6, "suits": 298, "long": 1.0, "parts": [{"kind": "reaction", "donor": 0, "acceptor": 0, "amount": 0.05}]}
    import numpy as np
    def bite(make):
        pairs, _, traits, _ = ecology.arrays([{**small, "make": make}, big])
        return ecology.facts_of(pairs, traits, 298.0, 1.0, 1.0, 0.0, 0.0, 0.3, 40.0, np.zeros((3, 2)), ecology._DONOR)[1][1, 0].sum()
    assert bite(1.3) < bite(0.5) < bite(0.3)
    assert genome.mutate(big, __import__("random").Random(1))[0]["make"] == 0.3


def pair(**more):
    return spec(neighbour={"name": "There", "physical": {"mass_earth": 0.5}, "orbit": {"stellar_distance": 1.2}, "share": 0.2, **more})


def test_life_crosses_to_a_planet_that_has_none():
    here = pair(biology={"initial_life": False, "abiogenesis_enabled": False})
    world = planet.build(here)
    world.draws["stowaway"] = 1e-3
    run = Simulation(world).run()
    there = run.near.samples[-1]["lineages"]
    assert there and {one["tree"] for one in there} == {"Here 1"}
    assert record.whole(world, run)["near"]["run"]["life"]["count"] > 0


def test_a_pair_of_planets_pauses_and_carries_on_exactly():
    world = planet.build(pair())
    whole, count = Simulation(world).run(samples=60), [0]

    def stop(state, events):
        count[0] += 1
        return count[0] % 9 == 0
    run = Simulation(world).run(samples=60, watch=stop)
    while run.paused:
        run = Simulation(world).run(samples=60, resume=pickle.loads(pickle.dumps(run)), watch=stop)
    assert run.samples == whole.samples and run.events == whole.events
    assert run.near.samples == whole.near.samples and run.near.events == whole.near.events


def test_planets_too_close_together_are_refused():
    with pytest.raises(planet.PlanetError):
        planet.build(spec(neighbour={"name": "There", "orbit": {"stellar_distance": 1.01}}))
