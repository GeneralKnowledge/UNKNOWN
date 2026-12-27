"""Checks on planets with a sun."""

from pathlib import Path

import numpy as np
import pytest
import yaml

from planetengine import planet as planets
from planetengine.constants import YEAR
from planetengine.engine import Simulation
from planetengine import sky
from planetengine.modules import climate
from planetengine.sky import light_by_place

LIGHT = light_by_place({"facing": False, "tilt": 23.4}, climate.X)
WORLDS = Path(__file__).parent.parent / "worlds"


def settle(sunlight=1.0, co2=climate.CO2_EARTH, start=288.0):
    """Average temperature in C of an Earth with this much of today's sunlight and this much CO2 in bar."""
    haze = 0.07 / 1.07
    t = climate.balance(np.full(climate.BANDS, start), sunlight * 1361 / 4 * LIGHT, 0.29,
                        co2, np.full(climate.BANDS, 1 - (1 - climate.CLOUDS) * (1 - haze)), climate.SPREADING_OF_HEAT, climate.THIN,
                        climate.THICK)
    return t.mean() - 273.15


def lifeless():
    """Earth as it would be without life, whose effects on the air are checked in test_life."""
    spec = yaml.safe_load((WORLDS / "earth.yaml").read_text())
    spec["planet"]["biology"] = {"abiogenesis_enabled": False, "evolution_enabled": False}
    return spec


@pytest.fixture(scope="module")
def earth():
    return Simulation(planets.build(lifeless(), None)).run(samples=60)


def test_earth_now():
    """Matched to Earth, so this only guards the matching: 13.7 C before industry."""
    assert settle() == pytest.approx(13.7, abs=0.7)


def test_doubling_carbon_dioxide():
    """Not matched directly: the IPCC (2021) gives 2.5 to 4 C as likely."""
    assert 2.5 < settle(co2=2 * climate.CO2_EARTH) - settle() < 4.0


def test_ice_has_two_answers():
    """The same sunlight gives a warm or a frozen planet, depending on its past."""
    assert settle(0.95) > -5 and settle(0.95, start=220.0) < -40


def test_frozen_earth_thaws():
    """Hoffman et al. (1998) needed about 0.12 bar of CO2; later models need more."""
    assert settle(0.94, 0.05, 220.0) < -20 and settle(0.94, 0.4, 220.0) > 20


def test_too_far_to_thaw():
    """Beyond about 1.27 times Earth's distance a frozen Earth can never thaw: CO2 freezes out at the poles before
    there is enough of it (Turbet et al. 2017). Not matched."""
    def thaws(distance):
        t = np.full(climate.BANDS, 200.0)
        for total in 10 ** np.arange(-1, 2, 0.05):
            for _ in range(3):
                co2 = min(total, climate.vapour_pressure("carbon_dioxide", t.min()) / 1e5)
                column = 1 + 1.6 * co2 * 1e5 / 9.82 / climate.EARTH_AIR
                haze = 0.07 * column / (1 + 0.07 * column)
                t = climate.balance(t, 1361 / 4 / distance**2 * LIGHT, 0.29, co2,
                                    np.full(climate.BANDS, 1 - (1 - climate.CLOUDS) * (1 - haze)), climate.SPREADING_OF_HEAT * column,
                                    climate.THIN, climate.THICK)
            if t.mean() > 273:
                return True
        return False
    assert thaws(1.15) and not thaws(1.4)


def test_too_much_sun():
    """Three-dimensional models put the steam limit for Earth near 1.10 times today's sunlight (Leconte 2013)."""
    assert settle(1.05) < 30 and settle(1.15) > 55


def test_faint_young_sun():
    assert sky.luminosity(1.0, 0) == pytest.approx(0.714, abs=0.01)
    assert sky.luminosity(1.0, 4.57e9) == pytest.approx(1.0)


def test_earth_history(earth):
    """Rocks show liquid water for almost all of Earth's past, although the young sun was 30% fainter. Only the
    present-day volcanoes and weathering are matched; the past is not."""
    end = earth.final
    assert 5 < end.surface_temperature - 273.15 < 25
    assert 3e-5 < end.co2 < 2e-3
    assert all(0 < s["surface_temperature"] - 273.15 < 60 for s in earth.samples if s["time"] / YEAR > 1e8)


def test_carbon_balances(earth):
    """On a quiet planet weathering returns what volcanoes give."""
    for s in earth.samples[-10:]:
        assert s["weathering"] == pytest.approx(s["outgassing"], rel=0.05)


def test_step_length_does_not_matter(earth):
    fine = Simulation(planets.build(lifeless(), None)).run(samples=20, longest=2e6 * YEAR).final
    assert fine.surface_temperature == pytest.approx(earth.final.surface_temperature, abs=0.3)


def test_planet_too_close_loses_its_water():
    spec = lifeless()
    spec["planet"]["orbit"]["stellar_distance"] = 0.72
    end = Simulation(planets.build(spec, None)).run(samples=20).final
    assert end.ocean_depth == 0 and end.water_lost == pytest.approx(2.7e6)


def test_hot_thaw_does_not_boil_the_sea(earth):
    """Carbon dioxide left over from a frozen spell makes a hot sea, but only the sun can keep it boiling."""
    model, state = climate.Climate(planets.build(lifeless(), None)), earth.final
    was = state.surface_temperature, state.time
    state.surface_temperature = 335.0
    assert not model._boils(state)
    state.time = 7e9 * YEAR                             # a brighter, older sun
    assert model._boils(state)
    state.surface_temperature, state.time = was


def test_star_must_outlive_the_run():
    spec = yaml.safe_load((WORLDS / "earth.yaml").read_text())
    spec["planet"]["orbit"]["star_mass"] = 1.4
    with pytest.raises(planets.PlanetError):
        planets.build(spec, None)


def test_boiling_oceans_kill_everything():
    world = planets.load(WORLDS / "thalassa.yaml", 1)
    world.draws["origin_rate"], world.draws["mutation_tempo"] = 1e-7, 0.5      # life sure to start, few variants
    run = Simulation(world).run(samples=60)
    kinds = [kind for _, kind, _ in run.events]
    assert "life" in kinds and kinds.index("steam") < kinds.index("life ends")
    assert not run.final.lineages


def test_plants_cannot_bury_more_carbon_than_the_air_holds():
    """In a step of a million years they once drew CO2 to nothing, froze the planet for that one step and let it thaw in the next."""
    plan = yaml.safe_load((Path(__file__).parents[1] / "worlds" / "garden.yaml").read_text())["planet"]
    plan["simulation"]["duration_years"] = 4.2e7
    seen = []
    Simulation(planets.build(plan, 7)).run(samples=10, watch=lambda state, news: seen.append((state.co2, state.surface_temperature)))
    assert min(co2 for co2, _ in seen) > 5e-5
    assert max(abs(b[1] - a[1]) for a, b in zip(seen, seen[1:])) < 8


def test_a_moon_kneaded_as_hard_as_it_is_lit_cannot_freeze():
    """Heat from below leaves through the surface like any other. 250 W/m2 of it alone keep a black ball at 258 K."""
    plan = yaml.safe_load((Path(__file__).parents[1] / "worlds" / "earth.yaml").read_text())["planet"]
    module = climate.Climate(planets.build(plan, 1))
    state = Simulation(planets.build({**plan, "simulation": {**plan["simulation"], "duration_years": 1e6}}, 1)).run(samples=2).final
    state.co2, state.band_temperatures = climate.CO2_EARTH, [220.0] * climate.BANDS
    state.heat_flux = 0.1
    cold = module._settle(state, state.co2).mean()
    state.heat_flux = 250.0
    assert cold < 240 and module._settle(state, state.co2).mean() > 280
