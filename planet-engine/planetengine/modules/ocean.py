"""Keeps the books of dissolved chemicals: supply from the planet, use and waste of life, mixing, loss.

Where there is life, the amounts left at the end of a step come from the biosphere, which has to work out both together.
"""

import numpy as np

from .. import air as airs
from ..constants import R_EARTH, YEAR
from ..life.chemicals import CARBON_DIOXIDE, COUNT, HYDROGEN, IRON, METHANE, ORGANIC, OXYGEN, PHOSPHATE, SULPHATE, SULPHIDE
from .chemistry import COOKED, DISSOLVES, HABITATS, OXYGEN_NOW

ELECTRONS = {HYDROGEN: 2, METHANE: 8, SULPHIDE: 8, ORGANIC: 4, IRON: 1}      # that each mol can give to oxygen

# mol/m3 in the first ocean. Assumed: carbon like today's sea, sulphate scarce as on the early Earth.
SULPHATE_NOW = 28.0              # mol/m3 in the sea today
CARBON_IN_ROCK = 1.0e21          # mol of old dead matter in rock today, about 15e21 g (order of magnitude well known)
FIRST_OCEAN = {CARBON_DIOXIDE: 2.0, SULPHATE: 0.05, PHOSPHATE: 1e-3}


def advance(stocks, places, years):
    """Amounts of every chemical (habitat by chemical, mol) after `years` without life.

    One backward step for all habitats together, so amounts can never go below zero.
    """
    n = len(places)
    after = np.zeros((n, COUNT))
    for c in range(COUNT):
        a, b = np.eye(n), np.zeros(n)
        for i, h in enumerate(places):
            b[i] = stocks[h["name"]][c]
            a[i, i] += years * h["loss"][c]
            if h["volume"] <= 0:
                continue
            b[i] += years * h["inflow"][c]
            if h["exchange"] > 0 and places[0]["volume"] > 0:
                out, back = years * h["exchange"] / (h["volume"] + h["air"][c]), years * h["exchange"] / places[0]["volume"]
                a[i, i] += out
                a[0, i] -= out
                a[0, 0] += back
                a[i, 0] -= back
        after[:, c] = np.linalg.solve(a, b)
    return np.maximum(after, 0.0)


class Ocean:
    writes = ("stocks", "oxygen", "methane", "buried", "old_carbon", "runoff", "overhead", "touched", "hydrogen_moles", "methane_moles", "methane_carbon")

    def __init__(self, planet):
        self.planet = planet

    def start(self, state):
        first = [FIRST_OCEAN.get(c, 0.0) for c in range(COUNT)]
        bar = self.planet.first_oxygen
        if bar:                              # a planet that life has long since changed, in the state such air implies
            first[OXYGEN], first[SULPHATE] = DISSOLVES[OXYGEN] * bar, SULPHATE_NOW * min(1.0, bar / OXYGEN_NOW)
            state.oxygen = bar
            state.old_carbon = CARBON_IN_ROCK * bar / OXYGEN_NOW * self.planet.area / (4 * np.pi * R_EARTH**2)
        state.stocks = {h["name"]: [x * (h["volume"] + (h["air"][c] if c == OXYGEN else 0.0)) for c, x in enumerate(first)] for h in state.habitats}
        if airs.rich(state):
            state.hydrogen_moles = self.planet.gases["hydrogen"] / airs.WEIGHT["hydrogen"]
            state.methane_moles = self.planet.gases.get("methane", 0.0) / airs.WEIGHT["methane"]
            state.overhead = [state.hydrogen_moles * self.planet.area, state.methane_moles * self.planet.area]

    def step(self, state, dt):
        years = dt / YEAR
        if years == 0:
            return
        # Life and water chemistry are worked out together, by the biosphere. This is for a world without life.
        after = advance(state.stocks, state.habitats, years)
        for i, h in enumerate(state.habitats):
            if state.settled and h["volume"] > 0:
                after[i] = state.settled[h["name"]]
        above = self._overhead(state, after) if state.hydrogen_moles > 0 else None
        # A habitat that has closed gives what it held to the open water.
        for i, h in enumerate(state.habitats):
            if i and h["volume"] <= 0:
                if h["name"] == "sunlit water" and state.oxygen:
                    after[i][list(DISSOLVES)] = 0.0       # nearly all of these gases is in the air, and stays there or falls as snow
                after[0] += after[i]
                after[i] = 0.0
        state.stocks = {h["name"]: [float(x) for x in after[i]] for i, h in enumerate(state.habitats)}
        if self.planet.star:
            self._air(state, years)
        if above:
            self._count(state, above)

    @staticmethod
    def _overhead(state, after):
        """Splits hydrogen and methane into what lies over water and what is in it. Air that lost its open water keeps its own."""
        above = list(state.overhead) or [0.0, 0.0]
        for i, h in enumerate(state.habitats):
            if h.get("given"):
                above = [0.0, 0.0]
            shut = h["volume"] <= 0 and h["name"] in ("sunlit water", state.touched)
            for k, c in enumerate((HYDROGEN, METHANE)):
                if shut or h.get("closing"):
                    share = 1.0 if shut else h["air"][c] / (h["air"][c] + h["volume"])
                    above[k] += share * after[i][c]
                    after[i][c] *= 1 - share
        return above

    def _count(self, state, above):
        """How much hydrogen and methane the air holds now."""
        place = next((h for h in state.habitats if any(h["air"]) and h["volume"] > 0 and not h.get("closing")), None)
        state.touched = place["name"] if place else ""
        state.overhead = above if any(above) else []
        held = list(above)
        if place:
            for k, c in enumerate((HYDROGEN, METHANE)):
                held[k] += state.stocks[place["name"]][c] * place["air"][c] / (place["air"][c] + place["volume"])
        state.hydrogen_moles = max(1e-9, held[0] / self.planet.area)
        state.methane_carbon = held[1] - state.methane_moles * self.planet.area if airs.rich(state) else 0.0
        state.methane_moles = held[1] / self.planet.area
        if airs.rich(state):
            state.methane = state.methane_moles * self.planet.gravity * state.air_weight / 1e5

    def _air(self, state, years):
        """What reaches the air, and the dead matter that ends in rock. Rock keeps it until it is burned or cooked."""
        lit, dry = state.habitats[HABITATS.index("sunlit water")], state.habitats[HABITATS.index("land"):]
        if lit["volume"] <= 0:
            state.oxygen = state.methane = state.buried = 0.0
            state.runoff = []
            return
        have, size = state.stocks[lit["name"]], [lit["volume"] + x for x in lit["air"]]
        state.oxygen, state.methane = (have[c] / size[c] / DISSOLVES[c] for c in (OXYGEN, METHANE))
        state.buried = sum(state.rain.get(h["name"], 0.0) * h["buried"] for h in [lit] + dry) + sum(
            h["loss"][ORGANIC] * state.stocks[h["name"]][ORGANIC] for h in state.habitats if h not in dry)
        self._shore(state, dry)
        share = state.returned / state.old_carbon if state.old_carbon else COOKED
        state.old_carbon = (state.old_carbon + state.buried * years) / (1 + share * years)

    @staticmethod
    def _shore(state, places):
        """What leaves the land and the clouds for the sea and the air. Life there took its electrons from water, so for all that leaves
        able to burn, oxygen was left over."""
        places = [h for h in places if h["volume"] > 0]
        if not places:
            state.runoff = []
            return
        gone = [sum(h["loss"][c] * state.stocks[h["name"]][c] for h in places) for c in range(COUNT)]
        spare = sum(ELECTRONS[c] * gone[c] for c in ELECTRONS) + 4 * sum(state.rain.get(h["name"], 0.0) for h in places)
        gone[OXYGEN], gone[CARBON_DIOXIDE] = spare / 4, 0.0            # the climate keeps count of CO2
        state.runoff = gone

    def limit(self, state):
        return float("inf")
