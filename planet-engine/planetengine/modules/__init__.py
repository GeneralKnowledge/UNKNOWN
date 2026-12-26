"""The scientific modules. Each has `writes`, `start(state)`, `step(state, dt)` and `limit(state)`."""

from .biosphere import Biosphere
from .chemistry import Chemistry
from .interior import Interior
from .ocean import Ocean
from .surface import Surface
from .water import Water


def standard(planet):
    """The reduced models, in the order they run. Replace any entry to raise its fidelity."""
    return [Interior(planet), Surface(planet), Water(planet), Chemistry(planet),
            Biosphere(planet), Ocean(planet)]
