"""The scientific modules. Each has `writes`, `start(state)`, `step(state, dt)` and `limit(state)`."""

from .biosphere import Biosphere
from .chemistry import Chemistry
from .climate import Climate
from .disasters import Disasters
from .impacts import Impacts
from .interior import Interior
from .ocean import Ocean
from .surface import Surface
from .tides import Tides
from .water import Water


def standard(planet):
    """The reduced models, in the order they run. Replace any entry to raise its fidelity."""
    return [*([Disasters(planet)] if planet.disasters else []), *([Tides(planet)] if planet.host else []), Interior(planet), Climate(planet) if planet.star else Surface(planet),
            Water(planet), Chemistry(planet), *([Impacts(planet)] if planet.impacts or planet.disasters and any(one["kind"] == "rock" for one in planet.disasters["planned"]) else []), Biosphere(planet), Ocean(planet)]
