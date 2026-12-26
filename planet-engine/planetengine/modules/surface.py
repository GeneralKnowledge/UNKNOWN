"""Surface of a world without a sun: its own heat, and air that freezes and falls as snow.

Each gas stays in the air only up to its vapour pressure at the surface temperature. The rest lies
as frost, which keeps heat in. Very thick air rich in hydrogen can keep the surface warm (Stevenson 1999), see air.py.
"""

import math

from .. import air as airs
from ..constants import GAS, MYR, SIGMA, T_BACKGROUND, YEAR

# Triple point (K, Pa), heat of sublimation (J/kg), gas constant (J/kg/K), frost density (kg/m3)
SPECIES = {
    "nitrogen": (63.15, 12520.0, 2.5e5, 296.8, 950.0),
    "carbon_dioxide": (216.6, 518000.0, 5.9e5, 188.9, 1560.0),
    "methane": (90.69, 11700.0, 6.0e5, 518.3, 490.0),
    "oxygen": (54.36, 146.0, 2.8e5, 259.8, 1400.0),
}
FROST_CONDUCTION = 100.0  # W/m, conductivity is this over temperature (Abbot & Switzer 2011, CO2)
FROST_LIMIT = 220.0       # K, warmer frost melts or flows away at its base


def vapour_pressure(gas, temperature):
    if gas not in SPECIES:           # hydrogen, which stays a gas everywhere
        return math.inf
    t3, p3, latent, r, _ = SPECIES[gas]
    if temperature >= t3:
        return math.inf  # liquid and warm gas are left in the air; only frost is modelled
    return p3 * math.exp(latent / r * (1 / t3 - 1 / temperature))


def frozen_out(columns, temperature, gravity):
    """Which part of each gas (kg/m2) stays in the air, which lies as frost, and how deep the frost is in m."""
    air, frost, depth = {}, {}, 0.0
    for gas, column in columns.items():
        air[gas] = min(column, vapour_pressure(gas, temperature) / gravity)
        frost[gas] = column - air[gas]
        depth += frost[gas] / SPECIES[gas][4] if frost[gas] else 0.0
    return air, frost, depth


class Surface:
    writes = ("surface_temperature", "ice_top_temperature", "pressure", "gases", "frosts", "co2", "hydrogen", "air_weight")

    def __init__(self, planet):
        self.planet = planet

    def start(self, state):
        state.gases = dict(self.planet.gases)
        state.frosts = {gas: 0.0 for gas in self.planet.gases}
        airs.begin(self.planet, state)
        self.step(state, 0.0)

    def temperature_for(self, flux):
        """Surface temperature that radiates away `flux` from inside."""
        if self.planet.fixed_surface_temperature:
            return self.planet.fixed_surface_temperature
        return (flux / SIGMA + T_BACKGROUND**4) ** 0.25

    def step(self, state, dt):
        p = self.planet
        if airs.rich(state):
            state.surface_temperature, state.gases, state.frosts, depth = self.under_hydrogen(state, dt)
        else:
            state.surface_temperature = self.temperature_for(state.heat_flux)
            state.gases, state.frosts, depth = frozen_out(p.gases, state.surface_temperature, p.gravity)
        state.pressure = sum(state.gases.values()) * p.gravity
        state.ice_top_temperature = self.under_frost(state.surface_temperature, state.heat_flux, depth)

    def under_hydrogen(self, state, dt):
        """Temperature, gases and frosts under air rich in hydrogen, and what volcanoes and rock do to its CO2."""
        p = self.planet
        airs.remix(p, state)
        if dt:
            state.co2 = self._carbon(state, dt / YEAR)
        columns, lying, warm = airs.as_columns(p, state), 0.0, 200.0
        for _ in range(40):                      # what freezes out no longer helps the hydrogen to hold heat
            warm = 0.5 * (warm + airs.dark_surface(state.heat_flux, airs.veil_of(p, state, lying)))
            gases, frosts, depth = frozen_out(columns, warm, p.gravity)
            lying = sum(frosts.values()) * p.gravity / 1e5
        return warm, gases, frosts, depth

    def _carbon(self, state, years):
        """Bar of CO2 after a step: volcanoes add, the warm sea floor and life take. Under ice the air keeps what it has."""
        from .climate import CO2_EARTH, EARTH_MELTING, FREEZING, SEAFLOOR_ACTIVATION, SEAFLOOR_SHARE, VOLCANIC_CO2
        p = self.planet
        if state.ice_mass > 0 or state.ocean_depth <= 0:
            return state.co2
        crust = state.mantle_melting * YEAR / EARTH_MELTING
        source = VOLCANIC_CO2 * p.draws["volcanic_carbon"] * crust * airs.left_in_rock(p, state) * years - state.methane_carbon
        per_bar, sea = 1e5 / p.gravity * p.area / state.air_weight, state.ocean_depth * p.area
        pace = SEAFLOOR_SHARE * VOLCANIC_CO2 * crust * math.exp(-SEAFLOOR_ACTIVATION / GAS * (1 / min(330.0, max(FREEZING, state.ocean_temperature)) - 1 / FREEZING))
        pace = min(pace, 3e13 * crust) if state.deep_ice == 0 else 0.0

        def held(co2):
            return co2 * per_bar + sea * (2.0 * math.sqrt(co2 / CO2_EARTH) + 40.0 * co2)

        have, low, high = held(state.co2) + source, math.log(1e-7), math.log(1e4)
        for _ in range(50):
            middle = 0.5 * (low + high)
            now = math.exp(middle)
            low, high = (middle, high) if have - years * pace * (now / CO2_EARTH) ** 0.23 > held(now) else (low, middle)
        return math.exp(low)

    @staticmethod
    def under_frost(surface, flux, depth):
        warmed = surface * math.exp(min(5.0, flux * depth / FROST_CONDUCTION))
        return max(surface, min(warmed, FROST_LIMIT)) if depth else surface

    def limit(self, state):
        return 25 * MYR
