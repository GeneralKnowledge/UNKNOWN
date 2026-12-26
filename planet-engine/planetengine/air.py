"""Air rich in hydrogen: the heat it holds in, what it weighs, and how it is lost.

Hydrogen molecules that collide absorb heat at every wavelength, so the effect grows with the square of the pressure. Such
air lets heat out only from high up, where it is cold: below that it warms by the fixed ratio of rising gas. Together
this gives  heat let out = sigma T^4 (level / pressure)^1.16.  The level is matched to one case of Pierrehumbert & Gaidos
(2011): 10 bar under a sun a 34th as strong as Earth's keeps a planet of 3 Earth masses at 280 K. Their cases of 40 and 100
bar then come out within a third. Mixed with other gases, hydrogen counts as Ramirez & Kaltenegger (2017) need for 1 to 50%.

Hydrogen leaves for space. A star's hardest light can lift only so much against gravity; that light fades as the star ages
(Ribas et al. 2005). Without a star the hydrogen stays.

Not included: hydrogen that dissolves in magma, the stronger flares of red dwarfs (they would lose it faster), helium.
"""

import math

from .constants import M_EARTH, SIGMA, T_BACKGROUND

WEIGHT = {"hydrogen": 0.002016, "nitrogen": 0.028, "carbon_dioxide": 0.044, "methane": 0.016, "oxygen": 0.032}      # kg/mol
USUAL = 0.029            # kg/mol, taken for all air that is not rich in hydrogen
RICH = 0.01              # bar; with less hydrogen than this the air counts as ordinary
LEVEL = 0.37             # bar of pure hydrogen, from where heat escapes at 17 m/s2
STEEPNESS = 0.58         # half of four times 0.29, the exponent of rising hydrogen
OTHERS = 0.5             # what a molecule of another gas counts for in a collision with hydrogen
METHANE = 0.5            # what a molecule of methane counts for; it too absorbs in collisions, as on Titan, but less widely. Assumed
SCATTERS = 0.8           # light sent back per kilogram, times nitrogen. It scatters more, but also absorbs. Matched to the same cases
CARRIES = 14.0           # heat that a kilogram carries, times nitrogen
HOTTEST = 640.0          # K; just below the point where water can no longer be liquid
LIFTS = 6.3e-5           # kg/m2 of hydrogen a year that the sun's hardest light can lift from Earth now
CARBON = 4e22             # mol inside Earth: 120 parts per million of its rock (McDonough & Sun 1995); others find several times more
EARTH_ESCAPE = 11186.0   # m/s


def moles(columns):
    return {gas: column / WEIGHT[gas] for gas, column in columns.items()}


def columns(shares, pressure, gravity):
    """kg/m2 of each gas, from shares by number of molecules and the pressure in Pa."""
    mean = sum(share * WEIGHT[gas] for gas, share in shares.items())
    return {gas: share * WEIGHT[gas] / mean * pressure / gravity for gas, share in shares.items()}


def mixture(amounts, gravity):
    """Pressure of each gas in bar, and the mean weight of a mol, from mol/m2 of each."""
    whole = sum(amounts.values())
    mean = sum(n * WEIGHT[gas] for gas, n in amounts.items()) / whole
    return {gas: n * mean * gravity / 1e5 for gas, n in amounts.items()}, mean


def veil(hydrogen, others, gravity, methane=0.0):
    """How far the air reaches above the level that heat escapes from, squared. 0 without hydrogen or much methane."""
    hydrogen += METHANE * methane
    if hydrogen < RICH:
        return 0.0
    return hydrogen * (hydrogen + OTHERS * others) / (LEVEL**2 * gravity / 17.0)


def dark_surface(flux, veiled):
    """Surface temperature of a planet without a star, from the heat that comes from inside."""
    return min(700.0, ((flux / SIGMA + T_BACKGROUND**4) * (1 + veiled) ** STEEPNESS) ** 0.25)


def lifted(planet, state, years):
    """mol/m2 of hydrogen a year that the star can drive off."""
    if not planet.star or state.sunlight <= 0:
        return 0.0
    age = max(0.1, (years + planet.star["sky"].age) / 1e9)
    return LIFTS / WEIGHT["hydrogen"] * state.sunlight / 1361.0 * (4.56 / age) ** 1.23 * (EARTH_ESCAPE / planet.escape_velocity) ** 2


def rich(state):
    return state.air_weight > 0


def begin(planet, state):
    """The first air. Carbon dioxide is counted by its own share of the pressure once there is much hydrogen."""
    if "hydrogen" not in planet.gases:
        return
    shares, state.air_weight = mixture(moles(planet.gases), planet.gravity)
    state.hydrogen, state.co2 = shares["hydrogen"], shares.get("carbon_dioxide", 0.0)


def remix(planet, state):
    """Pressures again after hydrogen came or went. The number of molecules of everything else stays."""
    if not rich(state):
        return
    per_bar = 1e5 / planet.gravity / state.air_weight
    held = state.hydrogen_moles if state.hydrogen_moles >= 0 else planet.gases["hydrogen"] / WEIGHT["hydrogen"]
    amounts = {**moles({g: x for g, x in planet.gases.items() if g not in ("hydrogen", "carbon_dioxide", "methane")}),
               "hydrogen": held, "carbon_dioxide": state.co2 * per_bar, "methane": state.methane_moles}
    shares, weight = mixture(amounts, planet.gravity)
    state.hydrogen = shares["hydrogen"]
    if state.hydrogen + shares["methane"] >= RICH:
        state.air_weight, state.co2 = weight, shares["carbon_dioxide"]
    else:                                        # ordinary air again, where the weight of CO2 stands for its pressure
        state.hydrogen, state.air_weight = 0.0, 0.0
        state.co2 = amounts["carbon_dioxide"] * WEIGHT["carbon_dioxide"] * planet.gravity / 1e5


def as_columns(planet, state):
    """kg/m2 of each gas in air rich in hydrogen, with what may lie frozen."""
    per_bar = 1e5 / planet.gravity / state.air_weight
    ours = {"hydrogen": state.hydrogen, "carbon_dioxide": state.co2, "methane": state.methane_moles / per_bar}
    return {**{g: x for g, x in planet.gases.items() if g not in ours}, **{g: bar * per_bar * WEIGHT[g] for g, bar in ours.items() if bar > 1e-9}}


def left_in_rock(planet, state):
    """Share of the planet's carbon still inside. Carbonate goes back down with the sea floor; methane in the air does not."""
    if not rich(state):
        return 1.0
    out = (state.co2 * 1e5 / planet.gravity / state.air_weight + state.methane_moles) * planet.area
    return max(0.0, 1 - out / (CARBON * planet.mass / M_EARTH))


def scattering(planet, state):
    """Column of air that scatters light, in kg/m2 of nitrogen that would scatter as much."""
    gases = as_columns(planet, state)
    return sum(gases.values()) + 0.6 * gases.get("carbon_dioxide", 0.0) - (1 - SCATTERS) * gases.get("hydrogen", 0.0)


def veil_of(planet, state, frozen=0.0):
    """The veil for the present air; `frozen` is the bar of other gases that lie on the ground."""
    if not rich(state):
        return 0.0
    methane = state.methane_moles * state.air_weight * planet.gravity / 1e5
    others = sum(as_columns(planet, state).values()) * planet.gravity / 1e5 - state.hydrogen - methane - frozen
    return veil(state.hydrogen, max(0.0, others), planet.gravity, methane)
