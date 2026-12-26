"""Warm and cold seas, warm and cold land, and a continent across the sea."""

import numpy as np
import pytest

from planetengine.engine import Simulation
from planetengine.life import ecology, founders
from planetengine.life.chemicals import COUNT, OXYGEN
from planetengine.life.habitat import Habitat
from planetengine.modules import chemistry
from planetengine.modules.biosphere import Biosphere
from planetengine.modules.ocean import ELECTRONS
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
