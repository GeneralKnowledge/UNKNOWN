"""Heat inside the rock: radioactive decay, a cooling core, a convecting mantle, volcanism.

One temperature each for mantle and core (a "parameterised convection" model). Heat escapes either
through one unbroken shell (Solomatov & Moresi 2000) or through moving plates (Korenaga 2006).
Not included: early magma ocean, growth of an inner core, radioactive elements collecting in the crust.
"""

import math

from ..constants import EARTH_AGE, GAS, MYR, YEAR

# Bulk silicate Earth today: mass fraction, W per kg of isotope, half-life in years.
ISOTOPES = {
    "U238": (20e-9 * 0.9928, 9.46e-5, 4.468e9),
    "U235": (20e-9 * 0.0072, 5.69e-4, 0.7038e9),
    "Th232": (80e-9, 2.64e-5, 14.05e9),
    "K40": (240e-6 * 1.17e-4, 2.92e-5, 1.248e9),
}

CONDUCTIVITY = 4.0        # W/m/K
DIFFUSIVITY = 1e-6        # m2/s
EXPANSION = 3e-5          # 1/K
ACTIVATION = 3e5          # J/mol
HEAT_CAPACITY = 1250.0    # J/kg/K, mantle including the adiabat
CORE_HEAT_CAPACITY = 850.0
SHALLOW_DENSITY = 3300.0  # kg/m3
LATENT_HEAT = 6e5         # J/kg, melting rock
CRITICAL_RAYLEIGH = 1000.0
LOWER_MANTLE_STIFFNESS = 10.0  # deep mantle viscosity over shallow
ADIABAT = 1.2e-8          # K/Pa
EARTH_MANTLE = 1623.0     # K, Earth's mantle potential temperature today
EARTH_PLATE_FLUX = 0.090  # W/m2, Earth today: 46 TW over the whole surface
PLATE_SENSITIVITY = 0.05  # 1/3 would be the classical law, which cools Earth far too much
MELT_PER_PASCAL = 1.2e-10  # melt fraction gained per Pa of decompression


def radiogenic_per_kg(age):
    """Heat from decay, W per kg of mantle, `age` seconds after formation."""
    years_before_present = (EARTH_AGE - age) / YEAR
    return sum(c * h * 2 ** (years_before_present / half) for c, h, half in ISOTOPES.values())


def solidus(pressure):
    """Temperature at which mantle rock starts to melt, K (Hirschmann 2000), good to about 10 GPa."""
    p = pressure / 1e9
    return 1393.9 + 132.9 * p - 5.1 * p * p


class Interior:
    writes = ("mantle_temperature", "core_temperature", "radiogenic_power", "core_power",
              "interior_power", "heat_flux", "volcanic_flux", "lithosphere", "melt_rate", "mantle_melting")

    def __init__(self, planet):
        self.planet = planet

    def start(self, state):
        state.mantle_temperature = self.planet.mantle_temperature
        # A core a few hundred degrees hotter than the bottom of the mantle.
        state.core_temperature = self._mantle_base(state.mantle_temperature) + 500
        self.step(state, 0.0)

    def viscosity(self, temperature):
        return self.planet.draws["mantle_viscosity"] * math.exp(
            ACTIVATION / GAS * (1 / temperature - 1 / 1600))

    def _mantle_base(self, temperature):
        p = self.planet
        # Expansion falls with depth, so the average adiabat is about half the shallow one.
        return temperature * math.exp(0.5 * EXPANSION * p.gravity * p.mantle_depth / HEAT_CAPACITY)

    def _melting(self, state, top_pressure):
        """Average melt fraction and thickness of the zone where rising rock melts."""
        excess = state.mantle_temperature + ADIABAT * top_pressure - solidus(top_pressure)
        if excess <= 0:
            return 0.0, 0.0
        # Rising rock crosses the solidus where its adiabat meets it. Search downward, 10 GPa at most.
        low, high = top_pressure, 10e9
        if state.mantle_temperature + ADIABAT * high < solidus(high):
            for _ in range(40):
                mid = 0.5 * (low + high)
                if state.mantle_temperature + ADIABAT * mid > solidus(mid):
                    low = mid
                else:
                    high = mid
        span = max(0.0, high - top_pressure)
        fraction = min(0.4, 0.5 * span * MELT_PER_PASCAL)
        return fraction, span / (SHALLOW_DENSITY * self.planet.gravity)

    def _shell(self, state, surface):
        """One unbroken shell: heat flux, its thickness, and per area per second the magma and the mantle
        rock it came from."""
        p, t = self.planet, state.mantle_temperature
        eta = self.viscosity(t)
        rate = ACTIVATION / (GAS * t * t)
        buoyancy = EXPANSION * SHALLOW_DENSITY * p.gravity / (DIFFUSIVITY * eta)
        flux = 0.53 * CONDUCTIVITY * rate ** (-4 / 3) * buoyancy ** (1 / 3)
        contrast = t - surface
        thickness = min(CONDUCTIVITY * contrast / flux, 0.5 * p.mantle_depth)
        rayleigh = buoyancy * contrast * p.mantle_depth**3
        speed = 0.38 * DIFFUSIVITY / p.mantle_depth * math.sqrt(rayleigh / (rate * contrast))
        fraction, zone = self._melting(
            state, state.seafloor_pressure + SHALLOW_DENSITY * p.gravity * thickness)
        passing = 2 * zone * speed / p.mantle_depth
        return flux, thickness, passing * fraction, passing if fraction else 0.0

    def _plates(self, state, surface):
        """Moving plates: heat flow set by the plates' own stiffness, so it changes little as the mantle
        cools (Korenaga 2006). Matched to Earth's heat flow today, then scaled to other planets."""
        p, t = self.planet, state.mantle_temperature
        contrast = t - surface
        softness = (self.viscosity(t) / 1e20 / math.exp(
            ACTIVATION / GAS * (1 / EARTH_MANTLE - 1 / 1600))) ** -PLATE_SENSITIVITY
        flux = EARTH_PLATE_FLUX * softness * (contrast / (EARTH_MANTLE - 288)) ** (4 / 3) * (
            p.gravity / 9.82) ** (1 / 3)
        thickness = CONDUCTIVITY * contrast / flux
        lifetime = 4 * thickness**2 / (math.pi * DIFFUSIVITY)
        fraction, zone = self._melting(state, state.seafloor_pressure)
        return flux, thickness, fraction * zone / lifetime, zone / lifetime if fraction else 0.0

    def _outflow(self, state, surface):
        """Heat flux, thickness of the lid, and per area per second the magma and the rock it came from."""
        # Under a steam sky the surface can become as hot as the rock below. Then hardly any heat gets out, and none goes back in.
        easy = min(1.0, max(0.0, state.mantle_temperature - surface - 1.0) / 100.0)
        shell, shell_depth, shell_melt, shell_passing = self._shell(state, surface)
        plate, plate_depth, plate_melt, plate_passing = self._plates(state, surface)
        w = self.planet.plates
        return (easy * shell ** (1 - w) * plate**w, shell_depth ** (1 - w) * plate_depth**w, easy * (shell_melt * (1 - w) + plate_melt * w),
                shell_passing * (1 - w) + plate_passing * w)

    def step(self, state, dt):
        p = self.planet
        if p.constant_heat_flux is not None:
            state.heat_flux = p.constant_heat_flux + p.tidal_flux
            state.interior_power = p.constant_heat_flux * p.area
            return
        surface = state.ocean_temperature or state.surface_temperature or 250.0
        surface = min(surface, state.mantle_temperature - 1.0)
        flux, state.lithosphere, melt, passing = self._outflow(state, surface)
        w = p.plates
        state.melt_rate = melt * p.area
        state.mantle_melting = passing * p.area
        # Magma carries its own heat out as it freezes and cools at the surface.
        carried = melt * SHALLOW_DENSITY * (LATENT_HEAT + HEAT_CAPACITY * 0.5 * (state.mantle_temperature - surface))
        magma = carried * (1 - w)                      # with plates it is already part of their heat flow
        state.volcanic_flux = min(carried, flux + magma)
        state.interior_power = (flux + magma) * p.area
        state.heat_flux = flux + magma + p.tidal_flux
        soft = self._softness(state, surface, flux + magma) if dt else 0.0
        state.radiogenic_power = radiogenic_per_kg(state.time + p.past * YEAR) * p.radiogenic * p.mantle_mass

        base = self._mantle_base(state.mantle_temperature)
        drop = state.core_temperature - base
        if drop > 0:
            eta = LOWER_MANTLE_STIFFNESS * self.viscosity(
                0.5 * (state.core_temperature + base) * state.mantle_temperature / base)
            layer = (CRITICAL_RAYLEIGH * DIFFUSIVITY * eta / (
                EXPANSION * 0.5 * p.mantle_density * p.gravity * drop)) ** (1 / 3)
            state.core_power = 2 * CONDUCTIVITY * drop / layer * p.core_area
        else:
            state.core_power = 0.0

        # Near a balance of two large flows, as in a kneaded moon, a step can be long next to the time it takes to settle.
        # Then count in that a hotter mantle loses more, or it would shoot far past the balance.
        state.mantle_temperature += dt * self._warming(state) / (1 + dt * soft if dt * soft > 0.1 else 1)
        state.core_temperature -= dt * state.core_power / (p.core_mass * CORE_HEAT_CAPACITY)

    def _softness(self, state, surface, now):
        """How much faster the mantle cools for each kelvin that it is hotter, per second."""
        kept, state.mantle_temperature = state.mantle_temperature, state.mantle_temperature + 1.0
        flux, _, melt, _ = self._outflow(state, surface)
        magma = melt * SHALLOW_DENSITY * (LATENT_HEAT + HEAT_CAPACITY * 0.5 * (state.mantle_temperature - surface)) * (1 - self.planet.plates)
        state.mantle_temperature = kept
        return max(0.0, flux + magma - now) * self.planet.area / (self.planet.mantle_mass * HEAT_CAPACITY)

    def _warming(self, state):
        return (state.radiogenic_power + state.tidal_power + state.core_power - state.interior_power) / (
            self.planet.mantle_mass * HEAT_CAPACITY)

    def limit(self, state):
        """Longest safe step: neither mantle nor core may change by more than 2 K."""
        if self.planet.constant_heat_flux is not None:
            return 10 * MYR
        p = self.planet
        mantle = abs(self._warming(state))
        core = state.core_power / (p.core_mass * CORE_HEAT_CAPACITY)
        return 2.0 / max(mantle, core, 1e-30)
