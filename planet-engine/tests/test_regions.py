"""Warm and cold seas, warm and cold land, and a continent across the sea."""

from types import SimpleNamespace

import numpy as np
import pytest

from planetengine.engine import Simulation
from planetengine.life import ecology, founders
from planetengine.life.chemicals import COUNT, OXYGEN
from planetengine.life.habitat import Habitat
from planetengine.modules import chemistry
from planetengine.modules.biosphere import Biosphere
from planetengine.modules.ocean import ELECTRONS, Ocean
from test_founders import garden


@pytest.fixture(scope="module")
def run():
    """A garden followed for 8 million years, with every settling of the sea put on the scales."""
    real, scales = ecology.solve, []

    def solve(*given):
        before = given[1].copy()
        found = real(*given)
        room, exchange, inflow, loss, buried, years = (given[i] for i in (8, 9, 10, 11, 15, 25))
        if len(room) > 1:
            weigh = np.array([ELECTRONS.get(c, 0) for c in range(COUNT)], dtype=float)
            weigh[OXYGEN] = -4
            followed, usual, rain = found[5], found[6], found[3] * years
            rise = ((given[1] - before) * room).sum(axis=0) @ weigh
            passed = followed * (inflow - loss * room * usual).sum(axis=0) @ weigh
            through = followed * np.abs(inflow).sum(axis=0) @ np.abs(weigh) + 4 * rain.sum()
            scales.append(((rise - passed + 4 * (rain * buried).sum()) / through, years))
        return found
    ecology.solve = solve
    try:
        return Simulation(garden(8e6, seed=1)).run(samples=12), scales
    finally:
        ecology.solve = real


def test_the_parts_make_up_the_whole(run):
    state = run[0].final
    places = {h["name"]: h for h in state.habitats}
    assert places["cold sea"]["temperature"] < places["sunlit water"]["temperature"] - chemistry.ALIKE
    assert places["cold land"]["temperature"] < places["land"]["temperature"] - chemistry.ALIKE
    assert places["far land"]["temperature"] == places["land"]["temperature"]
    assert places["far land"]["volume"] == pytest.approx(places["land"]["volume"] * chemistry.FAR / (1 - chemistry.FAR))
    warm, cold = chemistry.Chemistry._zones(np.linspace(300, 270, 9), np.full(9, 0.8))
    assert (warm + cold == pytest.approx(np.full(9, 0.8))) and cold.sum() / 7.2 == pytest.approx(chemistry.COOL)


def test_alike_places_stay_one():
    warm, cold = chemistry.Chemistry._zones(np.linspace(300, 299, 9), np.ones(9))
    assert warm.sum() == 9 and cold.sum() == 0


def test_no_oxygen_goes_missing(run):
    """What the seas give and take adds up, and the air of a living planet does not empty for no reason."""
    end, scales = run
    assert len(scales) > 10
    assert max(abs(off) for off, years in scales if years > 1e4) < 1e-3
    assert end.final.oxygen > 0.1


def test_places_grow_their_own_species(run):
    homes = [{name for name, amount in zip(chemistry.HABITATS, one["biomass"]) if amount > 0} for one in run[0].final.lineages]
    assert any(home & {"cold sea", "cold land"} and not home & {"sunlit water", "land"} for home in homes)


def test_a_far_shore_is_hard_to_reach():
    """A walker stays where it is; the wind carries a speck across."""
    state = Simulation(garden(1e5)).run(samples=2).final
    walker = {"genome": founders.genome(next(o for o in founders.FOUNDERS if o["lives"] == "land" and o.get("limbs")), 295.0)}
    speck = {"genome": founders.genome(next(o for o in founders.FOUNDERS if o["size"] < 1e-5), 295.0)}
    fields = Habitat.__dataclass_fields__
    places = [Habitat(**{k: v for k, v in h.items() if k in fields}, stock=np.zeros(COUNT)) for h in state.habitats]
    for one in (walker, speck):
        one["biomass"] = [1e10 if h.name == "land" else 0.0 for h in places]
    assert not Biosphere._crosses(walker, places)
    assert Biosphere._crosses(speck, places)


def test_continents_meet_and_part():
    planet = garden(1e5)
    here = chemistry.Chemistry(planet)

    class Then:
        def __init__(self, years):
            self.time = years * chemistry.YEAR
    joined = [here._joined(Then(x)) for x in np.linspace(0, chemistry.WANDERS, 200, endpoint=False)]
    assert np.mean(joined) == pytest.approx(chemistry.MEETS, abs=0.02)


def test_years_that_were_not_followed_leave_the_air_alone():
    """Life may swing too fast to follow for a whole step. What rots and what was given must then stop together."""
    def oxygen_after(followed):
        sea, land = {"name": "sunlit water", "volume": 1.0, "air": [0.0] * COUNT}, {"name": "land", "volume": 1.0, "loss": [0.0] * COUNT, "air": [0.0] * COUNT}
        held = [0.0] * COUNT
        held[OXYGEN] = 1e6
        state = SimpleNamespace(runoff=[0.0] * COUNT, stocks={"sunlit water": list(held), "land": [0.0] * COUNT}, rain={"land": 10.0}, sent={},
                                settled={"land": 1}, habitats=[sea, land], owed=0.0, unburied=0.0, followed=followed, usual=list(held))
        Ocean._shore(state, [land], 1000.0, list(held))
        return state.stocks["sunlit water"][OXYGEN] - 1e6
    assert oxygen_after(0.0) == 0
    assert oxygen_after(0.5) == pytest.approx(5000) and oxygen_after(1.0) == pytest.approx(10000)


def test_what_is_taken_from_the_air_goes_by_what_it_really_held():
    sea = {"name": "sunlit water", "volume": 1.0, "air": [0.0] * COUNT}
    land = {**sea, "name": "land", "loss": [0.0] * COUNT}
    before, after, usual, came = ([0.0] * COUNT for _ in range(4))
    before[OXYGEN], after[OXYGEN], usual[OXYGEN], came[OXYGEN] = 1e6, 1e5, 2e5, -100.0
    state = SimpleNamespace(runoff=came, stocks={"sunlit water": after, "land": [0.0] * COUNT}, rain={}, sent={}, settled={"land": 1},
                            habitats=[sea, land], owed=0.0, unburied=0.0, followed=1.0, usual=usual)
    Ocean._shore(state, [land], 1000.0, before)
    assert after[OXYGEN] == pytest.approx(1e5 + 100.0 * 1000 * 0.2)       # the land did not breathe it, so it goes back


def test_carbon_that_was_not_buried_takes_its_oxygen_back():
    sea = {"name": "sunlit water", "volume": 1.0, "air": [0.0] * COUNT}
    held = [0.0] * COUNT
    held[OXYGEN] = 1e6
    state = SimpleNamespace(runoff=[0.0] * COUNT, stocks={"sunlit water": held}, rain={}, sent={}, settled={}, habitats=[sea], owed=0.0,
                            unburied=4e5, followed=1.0, usual=list(held))
    Ocean._shore(state, [], 1000.0, list(held))
    assert held[OXYGEN] == 6e5 and state.owed == 0
    state.unburied = 8e5                                            # more than there is: the rest stays owed
    Ocean._shore(state, [], 1000.0, list(held))
    assert held[OXYGEN] == 0 and state.owed == pytest.approx(2e5)


def test_rock_gives_the_air_what_it_loses():
    """With a hundredth of the step followed, the air once got all the old carbon that a whole step would have freed."""
    for followed in (0.01, 1.0):
        state = SimpleNamespace(old_carbon=1e20, returned=1e13, unburied=1e17, buried=2e12, recycled=0.0)
        Ocean._rock(state, 1e6, followed)
        assert 1e20 - 1e17 + 2e12 * 1e6 == pytest.approx(state.old_carbon + state.recycled * 1e6)
        assert state.recycled == pytest.approx(1e13 * followed, rel=0.15)
