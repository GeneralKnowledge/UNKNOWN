"""Checks on suns: how many, how far, and what happens when they come and go."""

import copy

import numpy as np
import pytest

from planetengine import planet, sky
from planetengine.constants import YEAR
from planetengine.engine import Simulation

BASE = {"name": "test", "physical": {"mass_earth": 1.0}, "orbit": {"type": "star", "stellar_distance": 1.0},
        "interior": {"tectonic_activity": "high"}, "atmosphere": {"pressure_bar": 1.0, "nitrogen": 0.99, "carbon_dioxide": 0.01},
        "hydrosphere": {"ocean_depth_km": 6.0}, "biology": {"abiogenesis_enabled": False}, "simulation": {"duration_years": 1e9, "random_seed": 1}}


def with_orbit(**orbit):
    spec = copy.deepcopy(BASE)
    spec["orbit"].update(orbit)
    return spec


def test_limits_of_lasting_orbits_match_the_paper():
    # Holman & Wiegert (1999), tables 3 and 7, equal stars on round orbits: 0.26 inside, 2.3 to 2.4 around both.
    assert sky.furthest_around_one(0.5, 0.0) == pytest.approx(0.274, abs=0.01)
    assert sky.nearest_around_pair(0.5, 0.0) == pytest.approx(2.39, abs=0.05)


@pytest.mark.parametrize("orbit", [
    {"second_star": {"mass": 0.8, "separation": 0.7}},                          # inside the planet's orbit but too wide
    {"second_star": {"mass": 1.0, "separation": 2.0}},                          # outside but too close
    {"star_mass": 0.5, "stellar_distance": 0.3, "second_star": {"mass": 1.0, "separation": 4.0}, "third_star": {"mass": 0.5, "separation": 6.0}},
])
def test_orbits_that_would_not_last_are_refused(orbit):
    with pytest.raises(planet.PlanetError):
        planet.build(with_orbit(**orbit))


def test_two_equal_stars_give_twice_the_light():
    one = sky.Sky({"stellar_distance": 1.0, "star_mass": 0.8}, 1e9).light(1e9)
    two = sky.Sky({"stellar_distance": 1.0, "star_mass": 0.8, "second_star": {"mass": 0.8, "separation": 0.05}}, 1e9).light(1e9)
    assert two == pytest.approx(2 * one, rel=0.01)


def test_an_oval_orbit_gets_more_light_by_the_known_amount():
    even, oval = (sky.Sky({"stellar_distance": 1.0, "eccentricity": e}, 1e9) for e in (0.0, 0.6))
    assert oval.light(0) / even.light(0) == pytest.approx(1 / np.sqrt(1 - 0.36))
    period, series = oval.swings(0)[0]
    assert period == pytest.approx(1.0) and series.max() / series.min() == pytest.approx((1.6 / 0.4) ** 2, rel=0.01)


def test_the_far_star_brings_summers_that_last_for_years():
    orbit = {"star_mass": 0.6, "stellar_distance": 0.35, "second_star": {"mass": 1.2, "separation": 6.0, "eccentricity": 0.55}}
    spec = with_orbit(**orbit)
    spec["simulation"]["duration_years"] = 5e7
    end = Simulation(planet.build(spec)).run(samples=20).final
    assert max(end.band_highs) - max(end.band_temperatures) > 3


def test_a_planet_that_loses_its_star_keeps_its_air_as_snow():
    world = planet.build(with_orbit(star_leaves_after_years=6e8))
    run = Simulation(world).run(samples=60)
    before = next(s for s in reversed(run.samples) if s["sunlight"] > 0)
    end = run.final
    assert end.sunlight == 0 and end.surface_temperature < 60 and end.ice_cover == 1
    for gas in ("nitrogen", "carbon_dioxide"):
        assert end.gases[gas] + end.frosts[gas] == pytest.approx(before["gases"][gas] + before["frosts"].get(gas, 0), rel=0.05)
    assert [years for years, kind, _ in run.events if kind == "star leaves"][0] == pytest.approx(6e8, rel=0.01)
    assert before["time"] / YEAR <= 6e8


def test_nights_do_not_starve_but_a_dark_year_does():
    from planetengine.life.ecology import in_the_dark
    night, year = np.array([[0.5, 0.5 / 365]]), np.array([[0.5, 1.0]])
    assert in_the_dark(0.0, 40.0, night)[1] < 0.01 < 0.3 < in_the_dark(0.0, 40.0, year)[1]
    asleep, hungry = in_the_dark(0.1, 40.0, year)
    assert asleep > 0.3 and hungry < 0.1


def test_close_planets_of_dim_stars_keep_one_face_to_them():
    def spin(**orbit):
        return planet.build(with_orbit(**orbit)).star
    assert not spin(stellar_distance=0.39)["facing"]                                    # Mercury's distance from our sun
    assert spin(star_mass=0.2, stellar_distance=0.07)["facing"]
    uneven = spin(star_mass=0.2, stellar_distance=0.07, eccentricity=0.2)
    assert not uneven["facing"] and uneven["day"] == pytest.approx(2 * uneven["sky"].year * 365.25 * 24)
    assert not spin(star_mass=0.2, stellar_distance=0.07, one_face=False)["facing"]


def faced(**air):
    spec = with_orbit(star_mass=0.2, stellar_distance=0.0713)
    spec["atmosphere"].update(air)
    spec["hydrosphere"]["ocean_depth_km"] = 2.7
    return Simulation(planet.build(spec, None)).run().samples[-1]


def test_a_lit_side_stays_open_while_the_night_side_freezes():
    now = faced()
    night, day = now["band_temperatures"][0], now["band_temperatures"][-1]
    # Three-dimensional models of such planets with one bar of air find nights of about 240 K and open water by day.
    assert 225 < night < 255 and day > 290
    assert 0.2 < now["ice_cover"] < 0.6


def test_thick_air_evens_out_day_and_night():
    def gap(state):
        return state["band_temperatures"][-1] - state["band_temperatures"][0]
    assert gap(faced(pressure_bar=8.0)) < 0.35 * gap(faced())


def test_life_that_needs_light_has_only_the_day_side():
    spells = sky.dark_spells(sky.Sky({"stellar_distance": 0.07, "star_mass": 0.2}, 1e9), 0.0, 400.0, np.array([-0.5, 0.5]), 0.0, True)
    assert spells.sum() == 0
    share = sky.light_by_place({"facing": True}, np.linspace(-0.95, 0.95, 20))
    assert (share[:10] == 0).all() and share[-1] == pytest.approx(3.8, abs=0.05)


def test_red_light_warms_ice_and_feeds_less():
    ice, haze, visible = sky.Sky({"stellar_distance": 0.07, "star_mass": 0.2}, 1e9).tint(0.0)
    assert ice == pytest.approx(0.53, abs=0.01) and haze < 0.15 and 0.1 < visible < 0.3
    assert sky.Sky({"stellar_distance": 1.0}, 1e9).tint(0.0) == pytest.approx([1.0, 1.0, 1.0])
