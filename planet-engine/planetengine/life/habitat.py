"""A habitat: everything life is told about where it lives."""

from dataclasses import dataclass


@dataclass
class Habitat:
    name: str
    temperature: float   # K
    volume: float        # m3 of water
    exchange: float      # m3 of water swapped with the open water each year; 0 for the open water itself
    stock: list          # mol/m3 of each chemical now
    inflow: list         # mol/yr of each chemical arriving from the planet
    loss: list           # share of each chemical that non-living processes remove each year
    light: float = 0.0       # W/m2 of light that pigments can use, averaged over the water it falls on
    lit_area: float = 0.0    # m2
    air: list = None         # for each chemical, m3 of this water that would hold as much as the air above does
    sinking: float = 0.0     # share of what dies that sinks to the open water before anything can eat it
    buried: float = 0.0      # share of what sinks that is buried in the sea floor
    death: float = 0.05      # share of living things lost each year to all but hunger and being eaten
    air_scale: float = 0.0   # 1e12 mol of oxygen in the air for each mol/m3 in the water, per Earth-sized surface

    def __post_init__(self):
        self.air = self.air or [0.0] * len(self.stock)
