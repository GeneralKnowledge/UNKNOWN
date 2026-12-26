"""Land with height: how high it stands, how far that takes it into thinner and colder air, and the clouds between.

Heights of land above the sea are taken to fall off exponentially, as Earth's roughly do, up to the peak that rock can bear.
Weaker gravity lets the same rock stand higher, but the air thins out more slowly there too, by the same factor.
"""

import math

GAS = 8.314
EARTH_GRAVITY = 9.82
COVERS = 3.8e6         # kg of water per m2 that would just cover Earth's land; leaves Earth's 29% dry
MEAN = 840.0           # m, mean height of Earth's land above the sea
STRENGTH = 2.5e8       # Pa that rock bears at the foot of a mountain; gives Earth 9 km. The order of magnitude is that of granite
ROCK = 2800.0          # kg/m3
UPLANDS = 0.2          # share of the land counted as high ground: its highest fifth
COOLS = 0.8            # share of the cooling that dry rising air would show; with the next line, 6.5 K per km on Earth
THIN = 2e4             # Pa. In thinner air the ground is heated where the light falls, whatever its height (as on Mars). Assumed
HEAT = 29.1            # J/mol/K that air of two-atom molecules takes up
CLOUDS_AT = 0.75       # share of the air's weight that lies above the middle of the clouds. Assumed for every planet


def covers(planet):
    """kg/m2 of water that would just cover the land. Mountains stand higher in low gravity."""
    return COVERS * planet.relief / (planet.gravity / EARTH_GRAVITY)


def heights(planet):
    """m above the sea: mean of the lower land, mean of the high ground, and the highest peak."""
    mean, peak = MEAN * planet.relief * EARTH_GRAVITY / planet.gravity, STRENGTH / ROCK / planet.gravity
    full = -math.expm1(-peak / mean)
    at = lambda share: -mean * math.log1p(-share * full)                     # this share of the land lies lower
    upto = lambda h: (mean - (h + mean) * math.exp(-h / mean)) / full         # sum of heights below h
    line = at(1 - UPLANDS)
    return upto(line) / (1 - UPLANDS), (upto(peak) - upto(line)) / UPLANDS, peak


def mol_weight(state):
    """kg per mol of air."""
    if state.air_weight > 0:
        return state.air_weight
    carbonic = min(1.0, max(0.0, state.co2) * 1e5 / max(1.0, state.pressure))
    return 0.029 + 0.015 * carbonic


def thinner(planet, state, height, warm):
    """Share of the air's pressure left at a height, and how much colder it is there."""
    weight = mol_weight(state)
    share = math.exp(-height * weight * planet.gravity / (GAS * warm))
    slope = COOLS * planet.gravity * weight / HEAT * state.pressure / (state.pressure + THIN)
    return share, min(slope * height, 0.6 * warm)


def density(state, warm, share=1.0):
    """kg/m3 of air."""
    return share * state.pressure * mol_weight(state) / (GAS * warm)


def cloud_height(planet, state, warm):
    return -math.log(CLOUDS_AT) * GAS * warm / (mol_weight(state) * planet.gravity)
