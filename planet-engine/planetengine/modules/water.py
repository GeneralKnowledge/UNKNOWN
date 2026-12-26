"""Ice shell, ocean, and the dense ice that can form on a deep sea floor.

The shell grows until it lets out exactly the heat arriving from below. It passes heat by conduction,
or by slow churning of warm ice under a stiff lid, whichever makes the thicker shell, as in
Abbot & Switzer (2011). Freezing leaves salt behind, so a shrinking ocean gets saltier and harder to freeze.
"""

import math

from .. import air as airs
from ..constants import MYR, SIGMA, T_BACKGROUND, YEAR

ICE_DENSITY = 917.0
WATER_DENSITY = 1000.0
DEEP_ICE_DENSITY = 1300.0
ORDINARY_ICE_LIMIT = 208.566e6  # Pa
LATENT_HEAT = 3.34e5
ICE_CONDUCTION = 651.0     # W/m, conductivity is this over temperature
ICE_K = 3.3
ICE_DIFFUSIVITY = 1.47e-6
ICE_EXPANSION = 1.56e-4
ICE_STIFFENING = 25.0
OCEAN_ADIABAT = 2e-8       # K/Pa
SALT_DEPRESSION = 0.056    # K per g/kg
SALT_LIMIT = 230.0         # g/kg, beyond this salt settles out
CONVECTION_CONTRAST = 10.0
CLEAR_ICE = 1.0            # m of ice that still lets enough light through
VOLCANO_REACH = 3000.0     # m of water that a volcano's heat rises through before it is spread too thin, at Earth's gravity. Assumed


def melting_point(pressure):
    """Melting temperature of pure water ice, K, over the ice Ih, III, V, VI and VII ranges (IAPWS)."""
    mpa = max(pressure, 0.0) / 1e6
    if mpa <= 208.566:
        return 273.16 * (1 - mpa / 395.2) ** (1 / 9)
    if mpa <= 350.1:
        return 251.165 * (1 + (mpa / 208.566 - 1) / 0.299948) ** (1 / 60)
    if mpa <= 632.4:
        return 256.164 * (1 + (mpa / 350.1 - 1) / 1.18721) ** (1 / 8)
    if mpa <= 2216:
        return 273.31 * (1 + (mpa / 632.4 - 1) / 1.07476) ** (1 / 4.6)
    return 355.0 * (mpa / 2216) ** 0.24  # rough fit, only to say "solid"


class Water:
    writes = ("ice_mass", "ice_thickness", "ice_lid", "ocean_depth", "deep_ice", "ocean_temperature",
              "salinity", "seafloor_pressure", "ice_convecting", "openings")

    def __init__(self, planet):
        self.planet = planet

    def start(self, state):
        state.salinity = self.planet.salinity
        self._layers(state, 0.0)

    def shell_for(self, flux, state):
        """Steady shell thickness that lets out `flux`, its stiff part, and whether the rest churns."""
        if self.planet.fixed_surface_temperature:
            top = self.planet.fixed_surface_temperature
        elif state.sunlight > 0:
            top = state.surface_temperature
        else:
            # The frost keeps its warming ratio while this step looks for the matching flux.
            bare = (flux / SIGMA + T_BACKGROUND**4) ** 0.25
            top = bare * state.ice_top_temperature / state.surface_temperature
            if airs.rich(state):                  # the warmth under hydrogen follows the same fourth root
                top = state.ice_top_temperature * bare / (state.heat_flux / SIGMA + T_BACKGROUND**4) ** 0.25
        if airs.rich(state):
            # So warm a surface lets ice grow only until its foot melts under its own weight.
            low, high = 0.0, self.planet.water / ICE_DENSITY
            for _ in range(40):
                middle = 0.5 * (low + high)
                foot = melting_point(min(ORDINARY_ICE_LIMIT, middle * ICE_DENSITY * self.planet.gravity)) - SALT_DEPRESSION * state.salinity
                low, high = (middle, high) if self._shell(flux, top, foot)[0] > middle else (low, middle)
            return low, *self._shell(flux, top, foot)[1:]
        return self._shell(flux, top, state.ocean_temperature)

    def _shell(self, flux, top, base):
        if top >= base:
            return 0.0, 0.0, False
        conducting = ICE_CONDUCTION / flux * math.log(base / top)

        # Ice softer than ten times the basal viscosity takes part in the churning.
        lid_base = base / (1 + math.log(CONVECTION_CONTRAST) / ICE_STIFFENING)
        lid = ICE_CONDUCTION / flux * math.log(max(1.0, lid_base / top))
        warm = base - lid_base
        middle = 0.5 * (base + lid_base)
        eta = self.planet.draws["ice_viscosity"] * math.exp(ICE_STIFFENING * (base / middle - 1))
        rayleigh = self.planet.gravity * ICE_EXPANSION * ICE_DENSITY * warm / (ICE_DIFFUSIVITY * eta)
        # Nu = 0.12 Ra^0.3, solved for thickness. The tenth power makes this close to a switch.
        churning = min(1e7, (0.12 * ICE_K * warm / flux * rayleigh**0.3))
        churning = min(1e9, churning**10)
        if lid + churning > conducting:
            return lid + churning, lid, True
        return conducting, conducting, False

    def step(self, state, dt):
        total = self.planet.water - state.water_lost
        if self.planet.water <= 0:
            return
        flux, lid = state.heat_flux, state.ice_lid
        if self.planet.star and state.ice_cover < 0.999 or state.surface_temperature > 647.0:
            state.ice_mass, state.ice_convecting = 0.0, False      # open water somewhere; sea ice is thin
            if state.surface_temperature > 647.0:                  # above this no liquid water exists at any pressure
                state.ice_thickness = state.ocean_depth = state.deep_ice = 0.0
                state.seafloor_pressure = total * self.planet.gravity
                return
        elif dt > 0:
            before = state.ice_mass / ICE_DENSITY
            # Freezing gives off heat that must also get out. Find the outflow where both agree.
            low, high = flux * 1e-3, 1e6
            for _ in range(60):
                out = math.sqrt(low * high)
                grown = before + dt * (out - flux) / (ICE_DENSITY * LATENT_HEAT)
                thickness, lid, churning = self.shell_for(out, state)
                if thickness > grown:
                    low = out
                else:
                    high = out
            state.ice_convecting = churning
            state.ice_mass = min(total, max(0.0, thickness * ICE_DENSITY))
        self._layers(state, lid)
        state.openings = self._openings(state)

    def _openings(self, state):
        """Share of a global shell that volcanoes keep open. Holding ice to a metre takes the heat that a metre of ice
        conducts. Only magma is hot enough in one spot, and the deeper the water, the more of its heat is spread out
        before it reaches the ice. Ice flowing in from the sides is not counted."""
        if state.ice_mass == 0 or state.ocean_depth == 0:
            return 0.0
        needed = ICE_CONDUCTION / CLEAR_ICE * math.log(max(1.05, state.ocean_temperature / state.ice_top_temperature))
        reach = VOLCANO_REACH * 9.82 / self.planet.gravity
        return min(0.5, state.volcanic_flux * math.exp(-state.ocean_depth / reach) / needed)

    def _layers(self, state, lid):
        """Split the water column into shell, ocean and dense ice; conserves water and salt."""
        p = self.planet
        g, total = p.gravity, p.water - state.water_lost
        top = state.ice_mass * g
        bottom = total * g
        # Saltier water resists freezing, and freezing makes it saltier: settle the two together.
        for _ in range(30):
            ocean = self._ocean_mass(state, top, bottom, total)
            salinity = min(SALT_LIMIT, p.salinity * total / ocean) if ocean else SALT_LIMIT
            if abs(salinity - state.salinity) < 0.01:
                break
            state.salinity += 0.5 * (salinity - state.salinity)
        # Ordinary ice turns into denser kinds below a certain pressure.
        ordinary = min(state.ice_mass if ocean else total, ORDINARY_ICE_LIMIT / g)
        rest = total - ordinary - ocean
        state.ice_thickness = ordinary / ICE_DENSITY
        state.ice_lid = min(lid, state.ice_thickness)
        state.ocean_depth = ocean / WATER_DENSITY
        state.deep_ice = rest / DEEP_ICE_DENSITY if rest > 1.0 else 0.0
        state.salinity = salinity
        state.seafloor_pressure = bottom

    @staticmethod
    def _ocean_mass(state, top, bottom, total):
        """Liquid water between the shell and any dense ice below, kg/m2. Also sets its temperature."""
        depression = SALT_DEPRESSION * state.salinity
        state.ocean_temperature = melting_point(top) - depression
        if state.band_temperatures and state.ice_mass == 0:
            # Deep water is as cold as the coldest place it can sink from.
            state.ocean_temperature = max(state.ocean_temperature, min(state.band_temperatures))

        elif airs.rich(state) and state.ice_mass == 0:
            state.ocean_temperature = max(state.ocean_temperature, state.surface_temperature)

        def liquid(pressure):
            return (state.ocean_temperature + OCEAN_ADIABAT * (pressure - top)
                    >= melting_point(pressure) - depression - 1e-9)

        deepest = bottom
        if bottom > top and not liquid(bottom):
            low, high = top, bottom
            for _ in range(50):
                mid = 0.5 * (low + high)
                low, high = (mid, high) if liquid(mid) else (low, mid)
            deepest = low
        ocean = max(0.0, deepest - top) * total / bottom if bottom else 0.0
        return ocean if ocean >= 1.0 else 0.0  # under a millimetre counts as none

    def limit(self, state):
        """Short steps while the first ice forms, then set by how fast the planet cools."""
        if self.planet.water <= 0:
            return 25 * MYR
        gone = state.time - self.planet.star["sky"].leaves * YEAR if self.planet.star else -1.0
        if 0 <= gone < 100 * MYR:                           # a new shell forms when the star is lost
            return max(0.001 * MYR, 0.1 * gone)
        return max(0.001 * MYR, 0.1 * state.time) if state.time < 100 * MYR else 10 * MYR
