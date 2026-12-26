"""Surface of a world without a sun: its own heat, and air that freezes and falls as snow.

Each gas stays in the air only up to its vapour pressure at the surface temperature. The rest lies
as frost, which keeps heat in. Not included: the greenhouse effect of a very thick hydrogen
atmosphere, which could keep a dark planet's surface warm (Stevenson 1999).
"""

import math

from ..constants import MYR, SIGMA, T_BACKGROUND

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
        depth += frost[gas] / SPECIES[gas][4]
    return air, frost, depth


class Surface:
    writes = ("surface_temperature", "ice_top_temperature", "pressure", "gases", "frosts")

    def __init__(self, planet):
        self.planet = planet

    def start(self, state):
        state.gases = dict(self.planet.gases)
        state.frosts = {gas: 0.0 for gas in self.planet.gases}
        self.step(state, 0.0)

    def temperature_for(self, flux):
        """Surface temperature that radiates away `flux` from inside."""
        if self.planet.fixed_surface_temperature:
            return self.planet.fixed_surface_temperature
        return (flux / SIGMA + T_BACKGROUND**4) ** 0.25

    def step(self, state, dt):
        p = self.planet
        state.surface_temperature = self.temperature_for(state.heat_flux)
        state.gases, state.frosts, depth = frozen_out(p.gases, state.surface_temperature, p.gravity)
        state.pressure = sum(state.gases.values()) * p.gravity
        state.ice_top_temperature = self.under_frost(state.surface_temperature, state.heat_flux, depth)

    @staticmethod
    def under_frost(surface, flux, depth):
        warmed = surface * math.exp(min(5.0, flux * depth / FROST_CONDUCTION))
        return max(surface, min(warmed, FROST_LIMIT)) if depth else surface

    def limit(self, state):
        return 25 * MYR
