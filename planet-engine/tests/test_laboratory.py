"""The layer above the engine: chance kept apart, runs that can stop anywhere, and finds that rest on the record."""

import json
import random

from laboratory import discovery, request, scenarios, universe
from laboratory.universe import Universe
from planetengine import planet

DARK = {"name": "Test", "physical": {"mass_earth": 1.0}, "orbit": {"type": "rogue"}, "interior": {"tectonic_activity": "high"},
        "atmosphere": {"pressure_bar": 1.0, "nitrogen": 1.0}, "hydrosphere": {"ocean_depth_km": 10},
        "biology": {"abiogenesis_enabled": True, "initial_life": True, "evolution_enabled": True},
        "simulation": {"duration_years": 6e7, "random_seed": 3}}


def runnable():
    return [s for s in scenarios.load_all().values() if "planet" in s]


def emptied(folder):
    """A universe without worlds, made without the quick look so that the test is fast."""
    old, universe.choose = universe.choose, lambda *_: []
    try:
        return Universe.create(folder, seed=1, worlds=1, candidates=1, histories=1, only=["dark-wanderer"], workers=1)
    finally:
        universe.choose = old


def test_every_scenario_runs_or_says_what_it_waits_for():
    for one in scenarios.load_all().values():
        assert one["name"] and one["question"]
        assert ("planet" in one) != ("waits_for" in one)


def test_the_same_experiment_seed_gives_the_same_worlds():
    some = runnable()
    assert [scenarios.candidate(4, n, some) for n in range(20)] == [scenarios.candidate(4, n, some) for n in range(20)]
    assert scenarios.candidate(4, 0, some)["spec"] != scenarios.candidate(5, 0, some)["spec"]


def test_physics_refuses_and_the_refusal_is_kept():
    torn = {"id": "torn", "planet": {"physical": {"mass_earth": 0.3}, "orbit": {"type": "star", "stellar_distance": 1.0, "moon_of": {
        "mass_jupiter": 1.0, "distance_km": {"one_of": [50000, 1000000]}, "eccentricity": [0.0, 0.05]}}, "hydrosphere": {"ocean_depth_km": 3}}}
    many = [scenarios.candidate(1, n, [torn]) for n in range(12)]
    assert all(c["spec"]["orbit"]["moon_of"]["distance_km"] == 1000000 for c in many)
    assert any("tear it apart" in why for c in many for why in c["refused"])


def test_evolution_can_vary_while_the_planet_stays():
    one, two = (planet.build({**DARK, "simulation": {**DARK["simulation"], "evolution_seed": luck}}) for luck in (1, 2))
    assert one.draws == two.draws and one.luck != two.luck
    assert planet.build(DARK).luck == DARK["simulation"]["random_seed"]


def test_a_paused_history_ends_exactly_as_one_that_never_stopped(tmp_path, monkeypatch):
    results = []
    for name, pause in (("straight", False), ("paused", True)):
        lab = emptied(tmp_path / name)
        world = lab.add_world(json.loads(json.dumps(DARK)), histories=1)
        if pause:
            monkeypatch.setattr(universe, "SLICE", 0.0)
            job = lab._claim()
            lab.pause()
            universe._history(lab, job)
            assert lab.histories()[0]["status"] == "paused" and lab.path(world, 1, "paused").exists()
            lab.resume()
            monkeypatch.setattr(universe, "SLICE", 0.05)
        universe._history(lab, lab._claim())
        assert lab.histories()[0]["status"] == "done"
        results.append((lab.full(world, 1), lab.digests()))
    assert results[0] == results[1]


def history(world, number, **facts):
    """A made-up digest, enough for the search for rare facts."""
    return {"world": world, "number": number, "facts": {"life": True, "light": True, "a metre": False, **facts}, "events": {}, "actors": {}}


def test_a_rare_pair_of_facts_is_found_without_asking_for_it():
    many = [history(w, 1, **{"light": w % 2 == 0, "a metre": w in (2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 7)}) for w in range(1, 41)]
    found = discovery._rarity(many, range(40))
    assert max(found, key=lambda i: found[i]["value"]) == 6
    assert found[6]["text"].startswith("A body reached a metre, although nothing ever fed on light")


def test_a_request_in_words_becomes_a_planet_and_says_what_it_assumed():
    answer = request.understand("Give me a planet where life has to survive without sunlight, with a thick insulating atmosphere and substantial geothermal activity.")
    assert answer["spec"]["orbit"] == {"type": "rogue"} and answer["spec"]["atmosphere"]["pressure_bar"] == 500 and answer["refused"] is None
    assert answer["spec"]["atmosphere"]["hydrogen"] == 0.95 and not answer["not_yet"] and len(answer["assumed"]) >= 3
    assert request.understand("something purple")["spec"] is None
    peaks = request.understand("a mountain planet where things fly")
    assert peaks["spec"]["physical"]["relief"] > 2 and any("up to evolution" in line for line in peaks["assumed"])
    twins = request.understand("two planets side by side with asteroid impacts")
    assert twins["refused"] is None and twins["spec"]["neighbour"] and twins["spec"]["orbit"]["impacts"]
    three = request.understand("a planet with three suns")
    assert three["refused"] is None and three["spec"]["orbit"]["third_star"]


def test_no_scenario_crowds_out_the_others():
    many = [{"scenario": "wild" if n < 20 else "tame", "look": {"place": [float(n * 100 if n < 20 else n / 100)]}} for n in range(40)]
    chosen = universe.choose(many, 10, random.Random(2))
    assert len(chosen) == 10 and sum(c["scenario"] == "tame" for c, _ in chosen) >= 2
    assert sum(how == "blindly" for _, how in chosen) == 3


def test_a_living_planet_and_disasters_can_be_asked_for():
    asked = request.understand("a planet full of life with mass extinctions and viruses")
    assert asked["refused"] is None and asked["spec"]["biology"]["founders"] and asked["spec"]["disasters"]["eruptions"] > 1
    assert asked["spec"]["simulation"]["duration_years"] == 2e8
    dark = request.understand("a dark planet with extreme weather")
    assert dark["refused"] is None and "disasters" not in dark["spec"] and dark["not_yet"]


def test_a_scenario_can_start_full_of_life():
    living = scenarios.load_all()["living-planet"]
    spec = scenarios.candidate(1, 0, [living])["spec"]
    assert planet.build({"name": "Test", **spec}).life["founders"] and spec["simulation"]["duration_years"] == 2e8
