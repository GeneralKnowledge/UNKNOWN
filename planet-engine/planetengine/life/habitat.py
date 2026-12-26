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

    dry: float = 0.0         # how much of the time there is no water around; 0 under water
    glare: float = 0.0       # harsh ultraviolet light, 1 with nothing in the air to stop it
    weight: float = 0.3      # m/s2, what is left of gravity after buoyancy
    spells: list = None      # rhythms of darkness: (share of the time that is dark, length of one dark spell in years)
    thick: float = 0.0       # kg/m3 of the air around, 0 under water
    falls: float = 0.0       # m of air below; 0 where there is ground or water to rest on
    joined: bool = False     # life can be carried here from open water although no water flows back
    far: bool = False        # across the sea from all other land
    followed: float = 1.0    # share of the last step that was worked through before what lives here came to rest
    sent: list = None        # mol/yr of each chemical that its water gave to the open water, noted when life has settled

    def __post_init__(self):
        self.air = self.air or [0.0] * len(self.stock)
        self.spells = self.spells or [[0.0, 0.0]] * 3
