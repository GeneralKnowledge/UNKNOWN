"""Chemical energy at the sea floor.

Two sources of hydrogen need no sunlight: seawater reacting with fresh volcanic rock, and radioactivity
splitting water held in rock. Both are scaled from estimates for Earth and are uncertain by a factor of
ten or more. The energy figure is what microbes making methane from hydrogen and CO2 could release.
It is a ceiling on life, not a sign of life. CO2 is assumed never to run out, which flatters the total.
Dense ice on the sea floor is taken to cut the ocean off from the rock. Some studies find that it can
still pass salts slowly (Hernandez et al. 2022), so "cut off" is the pessimistic reading.
"""

from ..constants import EARTH_AGE, MYR, R_EARTH, YEAR
from .interior import radiogenic_per_kg

EARTH_VENT_HYDROGEN = 2e12       # mol/yr from seawater altering young sea floor (Worman et al. 2016)
EARTH_CRUST = 20e9               # m3/yr of new sea floor
EARTH_RADIOLYSIS = 2e10          # mol/yr, assumed: 2e8 in young sea floor, a few 1e10 in old crust
JOULES_PER_HYDROGEN = 90e3 / 4   # 4 H2 + CO2 -> CH4 + 2 H2O


class Chemistry:
    writes = ("hydrogen_vents", "hydrogen_radiolysis", "chemical_power")

    def __init__(self, planet):
        self.planet = planet

    def start(self, state):
        self.step(state, 0.0)

    def step(self, state, dt):
        p = self.planet
        touching = state.ocean_depth > 0 and state.deep_ice == 0
        if touching:
            crust = state.melt_rate * YEAR * p.draws["vent_efficiency"]
            state.hydrogen_vents = EARTH_VENT_HYDROGEN * crust / EARTH_CRUST
            decay = radiogenic_per_kg(state.time) * p.radiogenic / radiogenic_per_kg(EARTH_AGE)
            state.hydrogen_radiolysis = EARTH_RADIOLYSIS * decay * (p.radius / R_EARTH) ** 2
        else:
            state.hydrogen_vents = state.hydrogen_radiolysis = 0.0
        state.chemical_power = (state.hydrogen_vents + state.hydrogen_radiolysis) / YEAR * JOULES_PER_HYDROGEN

    def limit(self, state):
        return 25 * MYR
