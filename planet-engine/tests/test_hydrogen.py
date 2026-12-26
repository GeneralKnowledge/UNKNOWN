"""Checks on air rich in hydrogen."""

import copy

import pytest

from planetengine import air, planet
from planetengine.constants import SIGMA, YEAR
from planetengine.engine import Simulation
from planetengine.modules import climate as c

DARK = {"name": "Dark", "physical": {"mass_earth": 2.0}, "orbit": {"type": "rogue"}, "interior": {"tectonic_activity": "high"},
        "atmosphere": {"pressure_bar": 600, "hydrogen": 0.97, "nitrogen": 0.02, "carbon_dioxide": 0.01}, "hydrosphere": {"ocean_depth_km": 3},
        "biology": {"abiogenesis_enabled": True, "evolution_enabled": True, "initial_life": True}, "simulation": {"duration_years": 2e8}}


def spec(**more):
    out = copy.deepcopy(DARK)
    for section, values in more.items():
        out[section] = {**out[section], **values}
    return out


def lets_out(pressure, temperature=280.0):
    return SIGMA * temperature**4 / (1 + air.veil(pressure, 0.0, 17.0)) ** air.STEEPNESS


def test_hydrogen_keeps_far_planets_warm_as_published():
    # Within half: the paper's own reflected light is only drawn, not printed. Pierrehumbert & Gaidos (2011), 3 Earth masses at 280 K under a sun like ours: 40 bar out to 10 AU, 100 bar to 15 AU.
    for pressure, distance in ((40, 10), (100, 15)):
        column = air.SCATTERS * pressure * 1e5 / 17 / c.EARTH_AIR
        taken_in = 1361 / distance**2 / 4 / (1 + 0.07 * column)
        assert lets_out(pressure) == pytest.approx(taken_in, rel=0.55)


def test_a_kilobar_melts_ice_without_a_star():
    # Stevenson (1999): about a kilobar on an Earth-like planet.
    assert air.dark_surface(0.04, air.veil(1000, 0, 9.8)) > 273 > air.dark_surface(0.04, air.veil(100, 0, 9.8))


def test_ordinary_air_is_untouched():
    assert c.radiated(288.0, 3e-4, c.THIN, c.THICK, 0.0) == c.radiated(288.0, 3e-4, c.THIN, c.THICK)
    assert c.radiated(288.0, 3e-4, c.THIN, c.THICK, 5.0) < c.radiated(288.0, 3e-4, c.THIN, c.THICK)


def test_life_in_a_sea_under_hydrogen_makes_no_matter():
    world = planet.build(spec(), None)
    gained, last = [0.0, 0.0], [0.0]

    def watch(state, events):
        years, last[0] = state.time / YEAR - last[0], state.time / YEAR
        gained[0] += years * sum(h["inflow"][0] for h in state.habitats[1:])
        watch.state = state
    run = Simulation(world).run(samples=5, watch=watch)
    end = watch.state
    held = lambda k: sum(x[2 * k] for x in end.stocks.values()) + (end.overhead[k] if end.overhead else 0.0)
    start = world.gases["hydrogen"] / air.WEIGHT["hydrogen"] * world.area
    assert held(1) > 1e21                                       # methane from hydrogen and CO2, four to one
    assert held(0) + 4 * held(1) == pytest.approx(start + gained[0], rel=0.01)
    assert run.samples[-1]["ice_thickness"] == 0 and run.samples[-1]["lineages"]


def test_a_nearby_star_strips_hydrogen():
    lost = spec(orbit={"type": "star", "stellar_distance": 1.6}, atmosphere={"pressure_bar": 5, "hydrogen": 0.9, "nitrogen": 0.05, "carbon_dioxide": 0.05},
                biology={"initial_life": False, "abiogenesis_enabled": False}, simulation={"duration_years": 3e8})
    run = Simulation(planet.build(lost, None)).run(samples=10)
    assert run.samples[0]["hydrogen"] > 4 and run.samples[-1]["hydrogen"] == 0
    assert any(kind == "hydrogen gone" for _, kind, _ in run.events)


def test_a_planet_under_hydrogen_can_lose_its_star_and_pause():
    lost = spec(orbit={"type": "star", "stellar_distance": 30.0, "star_leaves_after_years": 1e8}, atmosphere={"pressure_bar": 400})
    whole = Simulation(planet.build(lost, 3)).run(samples=20)
    last = whole.samples[-1]
    assert last["sunlight"] == 0 and last["ocean_depth"] > 0 and last["touched"] == "open water"
    paused = Simulation(planet.build(lost, 3)).run(samples=20, watch=lambda state, news: state.time > 5e7 * YEAR)
    assert Simulation(planet.build(lost, 3)).run(samples=20, resume=paused).samples == whole.samples
