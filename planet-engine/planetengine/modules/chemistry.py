"""What the planet offers to life: habitats, and the chemicals that reach each of them.

Three habitats, all without light:
  open water  the ocean itself
  vents       where hot water leaves young volcanic rock and mixes with the ocean
  rock        water in cracks below the sea floor, fed by radioactivity splitting water

Supplies are scaled from estimates for Earth and are uncertain by a factor of ten or more. Dense ice on
the sea floor is taken to close the vents and to cut the rock off from the ocean. Some studies find that
such ice can still pass salts slowly (Hernandez et al. 2022), so this is the pessimistic reading. Water
in the cracks is kept liquid by the planet's heat and stays a habitat after the ocean freezes.
"""

from ..constants import EARTH_AGE, MYR, R_EARTH, YEAR
from ..life.chemicals import CARBON_DIOXIDE, COUNT, HYDROGEN, METHANE, SULPHATE, SULPHIDE
from .interior import radiogenic_per_kg

EARTH_CRUST = 20e9               # m3/yr of new sea floor
EARTH_VENTS = {                  # mol/yr for that much new sea floor
    HYDROGEN: 2e12,              # Worman et al. 2016, seawater altering young sea floor
    CARBON_DIOXIDE: 2e12,        # order of magnitude
    SULPHIDE: 3e11,              # order of magnitude
    METHANE: 2e10,               # assumed 1% of the hydrogen
}
EARTH_RADIOLYSIS = 2e10          # mol H2/yr, assumed: 2e8 in young sea floor, a few 1e10 in old crust
SULPHATE_PER_HYDROGEN = 0.1      # radiolysis also oxidises sulphide minerals; assumed share
VENT_FLUID_HYDROGEN = 10.0       # mol/m3 in undiluted vent water
VENT_DILUTION = 20.0
VENT_STAY = 0.01                 # years the mixed water lingers
VENT_TEMPERATURE = 320.0         # K, where hot and cold water mix
ROCK_TEMPERATURE = 300.0
ROCK_WATER = 10.0                # m3 of water in cracks under each m2 of sea floor
ROCK_FLUSHING = 1e-5             # share swapped with the ocean per year
JOULES_PER_HYDROGEN = 90e3 / 4   # 4 H2 + CO2 -> CH4 + 2 H2O
# Share lost each year without life: escape, reactions with rock, burial. Assumed.
LOSS = [1e-6, 1e-7, 1e-8, 1e-8, 1e-6, 1e-6, 1e-3]

HABITATS = ("open water", "vents", "rock")


class Chemistry:
    writes = ("hydrogen_vents", "hydrogen_radiolysis", "chemical_power", "habitats")

    def __init__(self, planet):
        self.planet = planet

    def start(self, state):
        self.step(state, 0.0)

    def step(self, state, dt):
        p = self.planet
        wet = p.water > 0 and state.surface_temperature < 400.0     # under steam the rock below bakes dry too
        touching = state.ocean_depth > 0 and state.deep_ice == 0
        crust = state.melt_rate * YEAR * p.draws["vent_efficiency"] / EARTH_CRUST if touching else 0.0
        decay = radiogenic_per_kg(state.time) * p.radiogenic / radiogenic_per_kg(EARTH_AGE)
        state.hydrogen_vents = EARTH_VENTS[HYDROGEN] * crust
        state.hydrogen_radiolysis = EARTH_RADIOLYSIS * decay * (p.radius / R_EARTH) ** 2 if wet else 0.0
        state.chemical_power = (state.hydrogen_vents + state.hydrogen_radiolysis) / YEAR * JOULES_PER_HYDROGEN

        vents, rock = [0.0] * COUNT, [0.0] * COUNT
        for chemical, amount in EARTH_VENTS.items():
            vents[chemical] = amount * crust
        rock[HYDROGEN] = state.hydrogen_radiolysis
        rock[CARBON_DIOXIDE] = state.hydrogen_radiolysis * p.draws["rock_carbon"]
        rock[SULPHATE] = state.hydrogen_radiolysis * SULPHATE_PER_HYDROGEN
        mixed = VENT_DILUTION * state.hydrogen_vents / VENT_FLUID_HYDROGEN
        cracks = ROCK_WATER * p.area if wet else 0.0
        state.habitats = [
            self._place("open water", state.ocean_temperature, state.ocean_depth * p.area, 0.0, [0.0] * COUNT),
            self._place("vents", max(VENT_TEMPERATURE, state.ocean_temperature), mixed * VENT_STAY, mixed, vents),
            self._place("rock", max(ROCK_TEMPERATURE, state.ocean_temperature), cracks, cracks * ROCK_FLUSHING if touching else 0.0, rock),
        ]

    @staticmethod
    def _place(name, temperature, volume, exchange, inflow):
        return {"name": name, "temperature": temperature, "volume": volume, "exchange": exchange,
                "inflow": inflow, "loss": LOSS}

    def limit(self, state):
        return 25 * MYR
