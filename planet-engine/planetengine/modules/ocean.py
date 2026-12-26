"""Keeps the books of dissolved chemicals: supply from the planet, use and waste of life, mixing, loss.

Knows nothing of what life is. It gets two numbers per chemical and habitat: how much something gives off,
and what share of the stock something takes.
"""

import numpy as np

from ..constants import YEAR
from ..life.chemicals import CARBON_DIOXIDE, COUNT, SULPHATE
from .chemistry import HABITATS

# mol/m3 in the first ocean. Assumed: carbon like today's sea, sulphate scarce as on the early Earth.
FIRST_OCEAN = {CARBON_DIOXIDE: 2.0, SULPHATE: 0.05}


NOTHING = [0.0] * COUNT


def advance(stocks, places, made, taken, years):
    """Amounts of every chemical (habitat by chemical, mol) after `years`.

    One backward step for all habitats together, so amounts can never go below zero.
    """
    n = len(places)
    after = np.zeros((n, COUNT))
    for c in range(COUNT):
        a, b = np.eye(n), np.zeros(n)
        for i, h in enumerate(places):
            name = h["name"]
            b[i] = stocks[name][c]
            a[i, i] += years * h["loss"][c]
            if h["volume"] <= 0:
                continue
            b[i] += years * (h["inflow"][c] + made.get(name, NOTHING)[c])
            a[i, i] += years * taken.get(name, NOTHING)[c]
            if h["exchange"] > 0 and places[0]["volume"] > 0:
                out, back = years * h["exchange"] / h["volume"], years * h["exchange"] / places[0]["volume"]
                a[i, i] += out
                a[0, i] -= out
                a[0, 0] += back
                a[i, 0] -= back
        after[:, c] = np.linalg.solve(a, b)
    return np.maximum(after, 0.0)


class Ocean:
    writes = ("stocks",)

    def __init__(self, planet):
        self.planet = planet

    def start(self, state):
        first = [FIRST_OCEAN.get(c, 0.0) for c in range(COUNT)]
        state.stocks = {h["name"]: [x * h["volume"] for x in first] for h in state.habitats}

    def step(self, state, dt):
        years = dt / YEAR
        if years == 0:
            return
        after = advance(state.stocks, state.habitats, state.made, state.taken, years)
        # A habitat that has closed gives what it held to the open water.
        for i, h in enumerate(state.habitats):
            if i and h["volume"] <= 0:
                after[0] += after[i]
                after[i] = 0.0
        state.stocks = {name: [float(x) for x in after[i]] for i, name in enumerate(HABITATS)}

    def limit(self, state):
        return float("inf")
