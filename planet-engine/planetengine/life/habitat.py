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
    light: float = 0.0   # W/m2, unused until there is a sun
