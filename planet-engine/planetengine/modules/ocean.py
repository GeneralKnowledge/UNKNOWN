"""Keeps the books of dissolved chemicals: supply from the planet, use and waste of life, mixing, loss.

Where there is life, the amounts left at the end of a step come from the biosphere, which has to work out both together.
"""

import numpy as np

from ..constants import YEAR
from ..life.chemicals import CARBON_DIOXIDE, COUNT, HYDROGEN, IRON, METHANE, ORGANIC, OXYGEN, PHOSPHATE, SULPHATE, SULPHIDE
from .chemistry import COOKED, DISSOLVES, HABITATS

ELECTRONS = {HYDROGEN: 2, METHANE: 8, SULPHIDE: 8, ORGANIC: 4, IRON: 1}      # that each mol can give to oxygen

# mol/m3 in the first ocean. Assumed: carbon like today's sea, sulphate scarce as on the early Earth.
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
    writes = ("stocks", "oxygen", "methane", "buried", "old_carbon", "runoff")

    def __init__(self, planet):
        self.planet = planet

    def start(self, state):
        first = [FIRST_OCEAN.get(c, 0.0) for c in range(COUNT)]
        state.stocks = {h["name"]: [x * h["volume"] for x in first] for h in state.habitats}

    def step(self, state, dt):
        years = dt / YEAR
        if years == 0:
            return
        # Life and water chemistry are worked out together, by the biosphere. This is for a world without life.
        after = advance(state.stocks, state.habitats, years)
        for i, h in enumerate(state.habitats):
            if state.settled and h["volume"] > 0:
                after[i] = state.settled[h["name"]]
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

    def _air(self, state, years):
        """What reaches the air, and the dead matter that ends in rock. Rock keeps it until it is burned or cooked."""
        lit, land = state.habitats[HABITATS.index("sunlit water")], state.habitats[HABITATS.index("land")]
        if lit["volume"] <= 0:
            state.oxygen = state.methane = state.buried = 0.0
            state.runoff = []
            return
        have, size = state.stocks[lit["name"]], [lit["volume"] + x for x in lit["air"]]
        state.oxygen, state.methane = (have[c] / size[c] / DISSOLVES[c] for c in (OXYGEN, METHANE))
        state.buried = sum(state.rain.get(h["name"], 0.0) * h["buried"] for h in (lit, land)) + sum(
            h["loss"][ORGANIC] * state.stocks[h["name"]][ORGANIC] for h in state.habitats if h is not land)
        self._shore(state, land)
        share = state.returned / state.old_carbon if state.old_carbon else COOKED
        state.old_carbon = (state.old_carbon + state.buried * years) / (1 + share * years)

    @staticmethod
    def _shore(state, land):
        """What leaves the land for the sea and the air. Life there took its electrons from water, so for all that leaves
        able to burn, oxygen was left over."""
        if land["volume"] <= 0:
            state.runoff = []
            return
        gone = [rate * amount for rate, amount in zip(land["loss"], state.stocks["land"])]
        spare = sum(ELECTRONS[c] * gone[c] for c in ELECTRONS) + 4 * state.rain.get("land", 0.0)
        gone[OXYGEN], gone[CARBON_DIOXIDE] = spare / 4, 0.0            # the climate keeps count of CO2
        state.runoff = gone

    def limit(self, state):
        return float("inf")
