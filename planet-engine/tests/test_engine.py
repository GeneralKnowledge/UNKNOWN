"""Checks against known planets and published work, and on the machinery itself."""

import copy
import math
from pathlib import Path

import pytest
import yaml

from planetengine import planet as planets
from planetengine.constants import EARTH_AGE, YEAR
from planetengine.engine import Simulation, load_checkpoint, save
from planetengine.modules.interior import Interior, radiogenic_per_kg
from planetengine.modules.surface import vapour_pressure
from planetengine.modules.water import melting_point

WORLDS = Path(__file__).parent.parent / "worlds"


def spec(name):
    return yaml.safe_load((WORLDS / f"{name}.yaml").read_text())


def run(name, seed=None, **kwargs):
    """The planet alone; life has its own checks in test_life.py."""
    world = planets.build(spec(name), seed)
    world.life["origin"] = False
    return Simulation(world).run(**kwargs)


# Known science

def test_earth_heat_from_decay_today():
    earth = planets.build(spec("earth-interior"), None)
    assert radiogenic_per_kg(EARTH_AGE) * earth.mantle_mass / 1e12 == pytest.approx(20, abs=3)


def test_earth_today():
    """Observed: 46 +- 3 TW of heat, mantle near 1620 K, about 20 km3 of new sea floor a year.
    The plate law is matched to Earth, so this checks only that the history leads back to it."""
    end = run("earth-interior").final
    assert end.interior_power / 1e12 == pytest.approx(46, rel=0.2)
    assert end.mantle_temperature == pytest.approx(1620, abs=100)
    assert 5 < end.melt_rate * YEAR / 1e9 < 50


def test_mars_today():
    """Not matched to Mars: Parro et al. (2017) put its heat flow today at 14 to 25 mW/m2."""
    end = run("mars-interior").final
    assert 0.014 < end.heat_flux < 0.025


def test_europa_shell():
    """Juno saw a stiff layer 29 +- 10 km thick and could not see churning ice below it. The paper puts
    the matching heat flow at 15 to 35 mW/m2; the world file uses the middle of that."""
    assert 19e3 < run("europa-shell").final.ice_lid < 39e3


def dark_world(mass, oceans):
    """The setting of Abbot & Switzer (2011): heat flow and water scaled from Earth's."""
    area = mass ** 0.54
    return planets.build({
        "name": "dark", "physical": {"mass_earth": mass}, "orbit": {"type": "rogue"},
        "interior": {"constant_heat_flux": 0.087 * mass / area},
        "hydrosphere": {"ocean_depth_km": 4 * oceans * mass / area, "salinity": 0},
        "simulation": {"duration_years": 1e9}}, None)


def test_abbot_switzer_thresholds():
    """They find an ocean needs about 3.5 Earth masses with Earth's share of water, 0.3 with ten times."""
    ocean = lambda mass, oceans: Simulation(dark_world(mass, oceans)).run(samples=20).final.ocean_depth > 0
    assert not ocean(2.5, 1) and ocean(4.5, 1)
    assert not ocean(0.15, 10) and ocean(0.6, 10)


def test_abbot_switzer_ice_thickness():
    end = Simulation(dark_world(3.5, 1)).run(samples=20).final
    assert end.ice_thickness == pytest.approx(8e3, rel=0.15)


def test_melting_points():
    assert melting_point(0) == pytest.approx(273.16)
    assert melting_point(208.566e6) == pytest.approx(251.165, abs=0.3)
    assert melting_point(632.4e6) == pytest.approx(273.31, abs=0.3)


def test_melting_curve_has_no_jumps():
    for pressure in (208.566e6, 350.1e6, 632.4e6, 2216e6):
        assert abs(melting_point(pressure * 1.0001) - melting_point(pressure * 0.9999)) < 1.5


def test_nitrogen_snow():
    assert vapour_pressure("nitrogen", 37) == pytest.approx(1.3, rel=0.7)  # Pluto, Triton: about 1 Pa


# Bookkeeping

def test_water_and_salt_are_conserved():
    world = planets.build(spec("nereid"), None)
    for s in Simulation(world).run().samples[1:]:
        ordinary = min(s["ice_thickness"] * 917, world.water)
        if s["ocean_depth"]:
            total = ordinary + s["ocean_depth"] * 1000 + s["deep_ice"] * 1300
            assert total == pytest.approx(world.water, rel=1e-6)
            assert s["salinity"] * s["ocean_depth"] * 1000 <= 35 * world.water * 1.000001


def test_heat_is_conserved():
    """Heat lost by rock and core over the whole run equals heat out minus heat made."""
    world = planets.build(spec("nereid"), None)
    samples = Simulation(world).run(samples=2000).samples
    out = 0.0
    for a, b in zip(samples, samples[1:]):
        net = lambda s: s["interior_power"] - s["radiogenic_power"]
        out += 0.5 * (net(a) + net(b)) * (b["time"] - a["time"])
    first, last = samples[0], samples[-1]
    stored = (world.mantle_mass * 1250 * (first["mantle_temperature"] - last["mantle_temperature"])
              + world.core_mass * 850 * (first["core_temperature"] - last["core_temperature"]))
    assert stored == pytest.approx(out, rel=0.02)


def test_result_does_not_depend_on_step_length():
    coarse, fine = run("nereid").final, run("nereid", longest=1e6 * YEAR).final
    assert fine.mantle_temperature == pytest.approx(coarse.mantle_temperature, rel=0.005)
    assert fine.heat_flux == pytest.approx(coarse.heat_flux, rel=0.02)


# Machinery

def test_same_seed_same_history():
    a, b, c = run("nereid", 7), run("nereid", 7), run("nereid", 8)
    assert a.samples == b.samples and a.events == b.events
    assert a.samples != c.samples


def test_resume_gives_the_same_ending(tmp_path):
    whole = run("nereid", 3)
    save(whole, tmp_path / "run.db")
    middle = load_checkpoint(tmp_path / "run.db", 2.6e9)
    rest = Simulation(whole.planet).run(resume=middle)
    assert rest.samples[-1] == whole.samples[-1]
    cut = middle["state"]["time"] / YEAR
    assert rest.events == [e for e in whole.events if e[0] > cut]


def test_the_brief_is_a_valid_planet():
    world = planets.build(spec("nereid"))
    assert world.seed == 12345
    assert world.gravity / 9.82 == pytest.approx(0.67, abs=0.02)
    assert any("intelligence" in note for note in world.notes)


@pytest.mark.parametrize("path, value, reason", [
    (("physical", "surface_gravity"), 1.2, "does not fit"),
    (("physical", "radius_earth"), 1.5, "does not fit"),
    (("physical", "mas_earth"), 1, "unknown setting"),
    (("orbit", "type"), "star", "stellar_distance"),
    (("atmosphere", "nitrogen"), 0.9, "add up"),
    (("interior", "tectonic_activity"), "wild", "one of"),
])
def test_impossible_planets_are_refused(path, value, reason):
    bad = copy.deepcopy(spec("nereid"))
    bad["planet"][path[0]][path[1]] = value
    with pytest.raises(planets.PlanetError, match=reason):
        planets.build(bad)


def test_a_planet_of_foam_is_refused():
    bad = spec("nereid")
    bad["planet"]["physical"] = {"mass_earth": 0.35, "radius_earth": 1.5}
    with pytest.raises(planets.PlanetError, match="radius near"):
        planets.build(bad)


def test_two_modules_may_not_write_the_same_field():
    world = planets.build(spec("nereid"))
    from planetengine.modules import Water, standard
    with pytest.raises(ValueError, match="written by both"):
        Simulation(world, [*standard(world), Water(world)])


def test_no_number_ever_goes_bad():
    for seed in range(20):
        for s in run("nereid", seed, samples=60).samples:
            assert all(math.isfinite(v) for v in s.values() if isinstance(v, float))
            assert s["ocean_depth"] >= 0 and s["ice_thickness"] >= 0 and s["deep_ice"] >= 0


def test_life_that_is_given_takes_hold_at_once():
    given = spec("earth")
    given["planet"]["biology"]["initial_life"], given["planet"]["simulation"]["duration_years"] = True, 1e6
    assert Simulation(planets.build(given, 1)).run(samples=10).final.lineages


@pytest.mark.parametrize("plates", ["high", "none"])
def test_a_surface_hotter_than_the_mantle_lets_no_heat_through(plates):
    """A small planet under steam cools inside until the glowing surface is the hotter of the two."""
    plan = spec("earth-interior")
    plan["planet"]["interior"]["tectonic_activity"] = plates
    world = planets.build(plan, 1)
    state = Simulation(world).run(samples=2).final
    interior = Interior(world)
    state.ocean_temperature, state.surface_temperature = 0.0, state.mantle_temperature + 50.0
    interior.step(state, 1e5 * YEAR)
    assert state.interior_power == 0 and state.melt_rate == 0


def test_a_kneaded_moon_does_not_shoot_past_its_balance():
    """Tides and heat loss nearly balance in this moon. One long step once took its mantle to 6700 K, and the next below zero."""
    plan = {"name": "candidate", "biology": {"abiogenesis_enabled": False}, "simulation": {"duration_years": 9e7, "random_seed": 785034},
            "physical": {"mass_earth": 0.1391}, "interior": {"tectonic_activity": "none", "radiogenic_heat": 0.7118},
            "orbit": {"type": "star", "star_mass": 0.9245, "stellar_distance": 0.9108,
                      "moon_of": {"mass_jupiter": 3.773, "distance_km": 502900.0, "eccentricity": [0.002275, 0.06237], "cycle_years": 739300000.0}},
            "atmosphere": {"pressure_bar": 1.709, "carbon_dioxide": 0.2939, "nitrogen": 0.7061}, "hydrosphere": {"ocean_depth_km": 3.705}}
    seen = []
    Simulation(planets.build(plan)).run(samples=5, watch=lambda state, news: seen.append(state.mantle_temperature))
    assert max(seen) < 3600 and min(seen) > 1200
    assert max(abs(b - a) for a, b in zip(seen, seen[1:])) < 150
