"""Checks on tidal heat and on ice that volcanoes keep open."""

import copy
from pathlib import Path

import pytest
import yaml

from planetengine import planet as planets
from planetengine.engine import Simulation
from planetengine.modules.tides import Tides
from planetengine.modules.water import Water
from planetengine.state import WorldState

WORLDS = Path(__file__).parent.parent / "worlds"


def spec(name, **changes):
    out = yaml.safe_load((WORLDS / f"{name}.yaml").read_text())
    out["planet"]["biology"] = {}
    for section, values in changes.items():
        out["planet"][section].update(values)
    return out


def kneading(uneven, distance=421800, mantle=1650.0):
    """Tidal heat in W of a moon like Io."""
    world = planets.build({"planet": {
        "name": "Io", "physical": {"mass_earth": 0.01496, "radius_earth": 0.2859},
        "orbit": {"type": "star", "stellar_distance": 5.2,
                  "moon_of": {"mass_jupiter": 1.0, "distance_km": distance, "eccentricity": [uneven]}}}}, None)
    state = WorldState(mantle_temperature=mantle)
    Tides(world).step(state, 0.0)
    return state.tidal_power


def test_io_gives_off_what_was_measured():
    assert 0.5e14 < kneading(0.0041) < 2e14               # 1.0e14 W measured


def test_tides_fade_with_distance_and_vanish_on_a_round_orbit():
    assert kneading(0.0) == 0
    assert kneading(0.0082) / kneading(0.0041) == pytest.approx(4)
    assert kneading(0.0041, 843600) < 0.02 * kneading(0.0041)


def test_moons_that_cannot_exist_are_refused():
    for change, reason in (({"distance_km": 60000}, "tear it apart"), ({"distance_km": 9e6}, "pull this moon away"),
                           ({"eccentricity": [0.2, 0.1]}, "lowest and a highest")):
        bad = spec("ondra")
        bad["planet"]["orbit"]["moon_of"].update(change)
        with pytest.raises(planets.PlanetError, match=reason):
            planets.build(bad)


def test_the_orbit_swings_and_the_rock_follows():
    run = Simulation(planets.build(spec("ondra", simulation={"duration_years": 1.2e9}), None)).run()
    uneven = [s["eccentricity"] for s in run.samples if s["time"] > 0]
    assert min(uneven) < 0.01 and max(uneven) > 0.075
    late = [s for s in run.samples if s["time"] > 0.3 * run.samples[-1]["time"]]
    calm, kneaded = min(late, key=lambda s: s["tidal_power"]), max(late, key=lambda s: s["tidal_power"])
    assert kneaded["heat_flux"] > 1.5 * calm["heat_flux"]


def test_volcanoes_open_the_ice_and_deep_water_stops_them():
    world = planets.build(spec("isfell"), None)
    run = Simulation(world).run()
    middle = run.samples[len(run.samples) // 2]
    assert middle["ice_cover"] == 1 and 1e-5 < middle["openings"] < 0.01
    state = WorldState.from_dict(copy.deepcopy(middle))
    shallow = Water(world)._openings(state)
    state.ocean_depth *= 3
    assert Water(world)._openings(state) < 0.2 * shallow
    state.volcanic_flux = 0.0
    assert Water(world)._openings(state) == 0
