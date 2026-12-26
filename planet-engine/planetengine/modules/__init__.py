"""The scientific modules. Each has `writes`, `start(state)`, `step(state, dt)` and `limit(state)`."""

from .chemistry import Chemistry
from .interior import Interior
from .surface import Surface
from .water import Water


def standard(planet):
    """The reduced models, in the order they run. Replace any entry to raise its fidelity."""
    return [Interior(planet), Surface(planet), Water(planet), Chemistry(planet)]
