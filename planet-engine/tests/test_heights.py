"""Checks on land with height, the clouds, and flight."""

import math
from types import SimpleNamespace

import numpy as np
import pytest

from planetengine import heights, planet, record
from planetengine.engine import Simulation
from planetengine.life import ecology
from planetengine.life.chemicals import ACCEPTORS, CARBON_DIOXIDE, COUNT, DONORS, ORGANIC, OXYGEN, PHOSPHATE
from planetengine.life.habitat import Habitat

EARTH = SimpleNamespace(relief=1.0, gravity=9.82)
AIR = SimpleNamespace(pressure=1.013e5, co2=4e-4, air_weight=0.0)


def beast(size, wings=0.0, speed=1e-3):
    parts = [{"kind": "reaction", "donor": ecology.FROM_THE_DEAD, "acceptor": next(i for i, a in enumerate(ACCEPTORS) if a[0] == OXYGEN), "amount": 0.1},
             {"kind": "intake", "amount": 0.03}, {"kind": "folds", "amount": 0.1}, {"kind": "skin", "amount": 0.02}, {"kind": "frame", "amount": 0.03},
             {"kind": "mouth", "amount": 0.15}, {"kind": "sensor", "amount": 0.03}, {"kind": "swimmer", "amount": speed}, {"kind": "glue", "amount": 3 * math.log2(size / 5e-6)}, {"kind": "roles", "amount": 0.03}]
    return {"radius": 5e-6, "suits": 298.0, "long": 3.0, "parts": parts + [{"kind": "wings", "amount": wings}] * (wings > 0)}


MOSS = {"radius": 5e-6, "suits": 298.0, "long": 1.0, "parts": [
    {"kind": "light", "donor": next(i for i, d in enumerate(DONORS) if d[0] < 0), "stages": 2, "amount": 0.1},
    {"kind": "intake", "amount": 0.05}, {"kind": "skin", "amount": 0.02}, {"kind": "glue", "amount": 15}, {"kind": "roles", "amount": 0.03}]}


def growth(animal, **place):
    stock = [1e-9] * COUNT
    stock[OXYGEN], stock[CARBON_DIOXIDE], stock[PHOSPHATE], stock[ORGANIC] = 0.27, 0.02, 1e-3, 0.01
    where = Habitat("land", 298.0, place.pop("volume", 3e13), 0.0, stock, [0.0] * COUNT, [1.0] * COUNT, **({"light": 80.0, "lit_area": 1e14, "death": 12.0, "dry": 0.5, "weight": 9.82, "thick": 1.2} | place))
    return ecology.look([MOSS, animal], [[1e14, 1e6]], [where], 40.0)[0, 1]


def test_mountains_as_high_as_rock_can_bear():
    low, high, peak = heights.heights(EARTH)
    assert 8000 < peak < 10500                                     # Everest stands 8.8 km high, Mauna Kea 10.2 above its foot
    assert 0.8 * low + 0.2 * high == pytest.approx(840, rel=0.05)  # the mean height of Earth's land
    mars = heights.heights(SimpleNamespace(relief=1.0, gravity=3.72))
    assert 20000 < mars[2] < 27000                                 # Olympus Mons: about 22 km
    rugged = heights.heights(SimpleNamespace(relief=3.0, gravity=9.82))
    assert high < rugged[1] < peak == rugged[2]


def test_air_thins_and_cools_with_height():
    share, colder = heights.thinner(EARTH, AIR, 5000.0, 288.0)
    assert 0.5 < share < 0.58 and 5 * 6.0 < colder < 5 * 7.0       # 0.53 and 32.5 K in the standard atmosphere
    thin = heights.thinner(EARTH, SimpleNamespace(pressure=600.0, co2=0.006, air_weight=0.0), 5000.0, 220.0)[1]
    assert thin < 5                                                # as on Mars, high ground is hardly colder
    assert heights.density(AIR, 288.0) == pytest.approx(1.225, rel=0.02)


def flown(mass, gravity=9.82, thick=1.2, wings=0.02, speed=1.0, cells=1e9):
    traits = np.zeros((1, ecology.WIDTH))
    big = (mass / 4189.0) ** (1 / 3)
    traits[0, [0, 2, 5, 14, 17, 26]] = big * cells ** (-1 / 3), big, speed, cells**-ecology.SLOWER, wings, 1.0
    return ecology.aloft(traits, 0, gravity, thick)


def test_how_heavy_a_flier_can_be():
    assert flown(5)[0] > 0.9 and flown(50)[0] < 0.1                # the heaviest birds that beat their wings weigh about 15 kg
    assert flown(80, 1.35, 5.4)[0] > 0.99                          # a person could fly on Titan
    assert flown(5, 25.0)[0] < 0.1 and flown(50, 9.82, 40.0)[0] > flown(50)[0]
    assert flown(1e-12)[0] < 0.01 and flown(1e-6, cells=10)[0] < 0.01       # a microbe has no wings to beat
    assert flown(1, speed=1e-4)[0] < 0.01                          # and what hardly moves does not fly
    assert 8 < flown(1)[1] < 16                                    # m/s; a bird of 1 kg cruises at about 12


def test_wings_pay_in_air_and_cost_in_water():
    assert growth(beast(5e-3, 0.02, 1e-2)) > growth(beast(5e-3, speed=1e-2))
    wet = {"dry": 0.0, "weight": 0.3, "thick": 0.0}
    assert growth(beast(5e-3, 0.02, 1e-2), **wet) < growth(beast(5e-3, speed=1e-2), **wet)


def test_animals_rest_at_measured_rates():
    """Means of Makarieva et al. (2008) at 25 C, W/kg: insects of 0.06 g 2.9, fish and reptiles of 300 g 0.36. The spread is tenfold each way."""
    def rest(size):
        return ecology.upkeep(ecology.arrays([beast(size, speed=1e-6)])[2], 0, 40.0, 0.3)[0] / 2630
    assert 0.8 < rest(5e-3) < 10 and 0.12 < rest(8e-2) < 1.2
    germ = {"radius": 5e-7, "suits": 298.0, "long": 1.0, "parts": beast(1e-3)["parts"][:2]}
    assert ecology.upkeep(ecology.arrays([germ])[2], 0, 40.0, 0.3)[0] < 100        # a germ can still live on next to nothing


def test_a_small_animal_gains_by_flying():
    """The same body, with wings and without, where food is far apart."""
    def best(wings):
        return max(growth(beast(5e-3, wings, speed), volume=3e15) for speed in (1e-4, 1e-3, 3e-3, 1e-2, 3e-2, 0.1))
    assert best(0.005) > best(0.0)


def test_only_what_flies_stays_among_the_clouds():
    sinks, flies = (growth(beast(5e-3, wings, 1.0), falls=2000.0) for wings in (0.0, 0.02))
    assert sinks < 10 * flies < 0
    dust = np.zeros((1, ecology.WIDTH))
    dust[0, 2] = 5e-7
    assert ecology.drop(dust, 0, 9.82, 1.2) < 1e-3                 # a microbe takes weeks to fall a kilometre


def test_high_ground_is_colder_and_thinner_in_a_run():
    spec = {"name": "Peaks", "physical": {"mass_earth": 0.3, "relief": 2.0}, "orbit": {"type": "star", "star_mass": 1.0, "stellar_distance": 0.92},
            "interior": {"tectonic_activity": "high"}, "atmosphere": {"pressure_bar": 3, "carbon_dioxide": 0.2, "nitrogen": 0.8}, "hydrosphere": {"ocean_depth_km": 6},
            "biology": {"abiogenesis_enabled": True, "initial_life": True, "evolution_enabled": True}, "simulation": {"duration_years": 3e8}}
    world = planet.build(spec, 6)
    run = Simulation(world).run(samples=6)
    end = run.samples[-1]
    named = {h["name"]: h for h in end["habitats"]}
    assert named["high ground"]["temperature"] < named["land"]["temperature"] - 10 and named["high ground"]["thick"] < 0.95 * named["land"]["thick"]
    assert named["clouds"]["volume"] > 0 and record.whole(world, run)["heights"][2] > 12000
    with pytest.raises(planet.PlanetError):
        planet.build({**spec, "physical": {"mass_earth": 0.3, "relief": 9}})
