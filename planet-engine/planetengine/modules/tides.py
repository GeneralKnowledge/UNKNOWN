"""Tides on a moon whose orbit is not round: it is squeezed and released on every lap, and the rubbing heats its rock.

Heat = 21/2 (-Im k2) G M^2 R^5 n e^2 / a^6, for a moon that keeps one face to its planet (Peale et al. 1979). How far
the rock gives way, and how much of that is lost as heat, follows from its stiffness and its viscosity with Andrade's
law, so hotter rock heats more. Neighbouring moons keep the orbit stretched; how strongly is part of the
specification, and it swings slowly between two limits, as has been proposed for Io (Hussmann & Spohn 2004).
Not included: tides in the ocean and in the ice, and the orbit losing what the moon gains.
"""

import math

from ..constants import G, MYR, YEAR
from .interior import ACTIVATION, GAS

STIFFNESS = 6.5e10          # Pa, shear modulus of mantle rock
ANDRADE = 0.3               # exponent, 0.2 to 0.4 for rock
MUSHY = 1e-4                # the partly molten layer that does most of the rubbing, over the mantle's viscosity. Matched to Io


def yielding(viscosity, rhythm, planet):
    """The share of the tide that is lost as heat, -Im k2, for a moon treated as one kind of rock."""
    slow = rhythm * viscosity / STIFFNESS
    creep = math.gamma(1 + ANDRADE) * (1j * slow) ** -ANDRADE - 1j / slow
    firm = 19 * STIFFNESS / (2 * planet.density * planet.gravity * planet.radius) / (1 + creep)
    return -(1.5 / (1 + firm)).imag


class Tides:
    writes = ("eccentricity", "tidal_power")

    def __init__(self, planet):
        self.planet, self.host = planet, planet.host

    def start(self, state):
        self.step(state, 0.0)

    def step(self, state, dt):
        p, h = self.planet, self.host
        swing = 0.5 - 0.5 * math.cos(2 * math.pi * (state.time + dt) / (h["cycle"] * YEAR))
        state.eccentricity = h["round"] + (h["stretched"] - h["round"]) * swing
        temperature = state.mantle_temperature or p.mantle_temperature
        viscosity = MUSHY * p.draws["mantle_viscosity"] * math.exp(ACTIVATION / GAS * (1 / temperature - 1 / 1600))
        state.tidal_power = (10.5 * yielding(viscosity, h["rhythm"], p) * G * h["mass"] ** 2 * p.radius**5
                             * h["rhythm"] * state.eccentricity**2 / h["distance"] ** 6)

    def limit(self, state):
        return self.host["cycle"] * YEAR / 24 if self.host["stretched"] > self.host["round"] else 25 * MYR
