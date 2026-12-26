"""Great eruptions, extreme weather and slow change: they come when asked, act through the ordinary rules, and their cost is counted."""

import pytest
import yaml

from planetengine import planet
from planetengine.engine import Simulation
from planetengine.modules import disasters
from planetengine.planet import PlanetError


def garden(years, seed=3, **trouble):
    spec = yaml.safe_load(open("worlds/garden.yaml", encoding="utf-8"))["planet"]
    spec["simulation"]["duration_years"] = years
    spec["disasters"] = trouble
    return planet.build(spec, seed)


def follow(made):
    seen = []
    run = Simulation(made).run(samples=4, watch=lambda state, news: seen.append(
        (state.time / disasters.YEAR, state.co2, state.surface_temperature, state.erupting, state.forced, len(state.lineages), list(state.crises))))
    return run, seen


def test_an_eruption_gives_all_its_carbon_and_warms():
    run, seen = follow(garden(1.5e6, planned=[{"kind": "eruption", "at_years": 6e5, "carbon": 2e18}]))
    poured = sum(row[3] * (row[0] - before[0]) for before, row in zip(seen, seen[1:]))
    assert poured == pytest.approx(2e18, rel=1e-6)
    before = [row for row in seen if row[0] <= 6e5 + 1][-1]
    after = max((row for row in seen if row[0] > 6e5 + 1), key=lambda row: row[1])
    assert after[1] > 1.3 * before[1] and after[2] > before[2] + 0.5
    assert seen[-1][1] < 0.8 * after[1]                        # weathering takes it down again
    assert any(kind == "disaster eruption" for _, kind, _ in run.events)


def test_a_rock_kills_and_life_is_counted_back():
    run, seen = follow(garden(3e6, planned=[{"kind": "rock", "at_years": 1.5e6, "km": 14}]))
    toll = run.final.toll[0]
    assert toll["at"] == pytest.approx(1.5e6) and toll["least"] < 0.75 * toll["before"]
    assert any("strikes" in text for _, _, text in run.events)


def test_worse_weather_leaves_fewer():
    def left(strength):
        made = garden(1.1e6, planned=[{"kind": "cold", "at_years": 1e6, "strength": strength}])
        return follow(made)[0].final.toll[0]
    mild, dire = left(0.5), left(6)
    assert mild["least"] > 0.8 * mild["before"]
    assert dire["least"] < 0.7 * dire["before"]


def test_weather_strikes_one_region_and_the_same_ones_each_time():
    first, again = (follow(garden(1e7, weather=3))[1] for _ in range(2))
    crises = [one for row in first for one in row[6]]
    assert len(crises) > 3 and all(len(one["where"]) == 1 for one in crises)
    assert crises == [one for row in again for one in row[6]]


def test_slow_change_comes_and_goes():
    module = disasters.Disasters(garden(1e7, planned=[{"kind": "warming", "at_years": 2e6, "watts": 8, "years": 4e6}]))
    assert [module.push(year) for year in (1e6, 2.5e6, 4e6, 5.5e6, 7e6)] == pytest.approx([0, 4, 8, 4, 0])
    swinging = disasters.Disasters(garden(1e7, swing={"watts": 5, "period_years": 4e6}))
    assert [swinging.push(year) for year in (0, 1e6, 3e6)] == pytest.approx([0, 5, -5])


def test_settings_that_make_no_sense_are_refused():
    for wrong in ({"planned": [{"kind": "dragons", "at_years": 1}]}, {"planned": [{"kind": "heat"}]}, {"weather": -1}, {"swing": {"watts": 900}},
                  {"planned": [{"kind": "drought", "at_years": 1, "where": "open water"}]}):
        with pytest.raises(PlanetError):
            garden(1e6, **wrong)
    assert garden(1e6).disasters is None
