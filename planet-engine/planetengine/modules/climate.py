"""Climate of a planet with a sun: temperature by latitude, ice, carbon dioxide, and slow loss of water.

Sunlight absorbed in each of 18 bands of equal area balances heat radiated away and heat carried to the
neighbours (an energy balance model, as in Williams & Kasting 1997). Bright ice reflects sunlight, so the same
planet can be warm or frozen over depending on its past; each step starts from the last temperatures and keeps
that memory. Carbon dioxide comes from volcanoes and goes back into rock by weathering, which runs faster
when it is warm (Walker, Hays & Kasting 1981).

Methane that life gives off adds warmth. Great eruptions and slow change from outside come from the disasters module.

Where the light swings over years, because the orbit is oval or another star comes and goes, the temperatures are carried
through whole rounds of the strongest such swing. When a star is lost, air freezes out and the surface is left with the heat from inside.

Where a planet keeps one face to its star, the bands are rings around the point below the star instead of around the poles.
Land is then taken to be spread evenly over day and night.

Not included: seasons in temperature, other greenhouse gases, clouds that react to climate, water piling up as ice
on a night side, heat carried by the sea alone.
"""

import math

import numpy as np
from numba import njit

from ..life.chemicals import COUNT, OXYGEN
from .. import air as airs, heights
from ..constants import GAS, MYR, YEAR
from ..sky import light_by_place
from .surface import Surface, frozen_out, vapour_pressure

BANDS = 18
X = np.linspace(-1, 1, 2 * BANDS + 1)[1::2]      # sine of latitude at the middle of each band, or of the star's height, see above
HEAT = 8.0                     # W yr/m2/K that the top of the sea stores
EARTH_AIR = 1.0e4              # kg/m2
FREEZING = 271.0               # K, sea water
CLOUDS = 0.184                 # share of sunlight clouds send back, matched to Earth
DRY_AIR = 0.8                  # W/m2/K, extra heat let out by dry air, matched to Earth's response to warming
CLOUD_GREENHOUSE = 24.0        # W/m2 less heat lost than under clear sky, matched to Earth
OCEAN_ALBEDO, LAND_ALBEDO, ICE_ALBEDO = 0.07, 0.22, 0.60
SPREADING_OF_HEAT = 0.45       # W/m2/K, matched to Earth; published models use 0.4 to 0.6
# From a three-dimensional model of a planet that shows its star one face (Checlair, Menou & Abbot 2017, table 1): heat travels
# 7.6 times as easily as on Earth, and standing clouds send back about 0.1 more of the light. They stand
# where the star is high, so their share is taken to follow the light.
SLOW_TURNING = 7.6
FACING_CLOUDS = 0.30
CO2_EARTH = 2.8e-4             # bar, before industry
VOLCANIC_CO2 = 7.5e12          # mol/yr on Earth
SEAFLOOR_SHARE = 0.06          # part of Earth's weathering done by the sea floor
MOST_IN_CRUST = 3e13           # mol/yr that Earth's new sea floor could take up at the very most
SEAFLOOR_ACTIVATION = 75e3     # J/mol (Krissansen-Totton & Catling 2017)
EARTH_MELTING = 1.13e11        # m3/yr of mantle passing through melting, what the interior model gives for Earth now
EARTH_LAND = 1.48e14           # m2
CO2_MOLAR = 0.044
WET_LIMIT = 340.0              # K, water vapour reaches the top of the air (Kasting 1988)
FROST_LIMIT = 5.0         # bar. Dry ice is heavier than water ice: more than this sinks through the shell and stays on the sea floor. Assumed
SUBSTEP = 0.5 * MYR
SWING_STEPS = 24
airs_STEEPNESS = airs.STEEPNESS
TOP = 350.0                    # K, end of the fit below
RUNAWAY = 330.0                # K; hotter than this with no more CO2 than Earth has, sunlight alone boils the oceans
HOTTEST = airs.HOTTEST
STEAM = 1500.0                 # K, stands for "all water is steam over glowing rock"; not worked out

# Heat radiated to space for clear, moist air with 1 bar of nitrogen: Kadoya & Tajika (2019), as printed in
# Graham (2021, arXiv 2104.01224). Good to 3.3 W/m2 for 1e-5 to 10 bar of CO2 and 150 to 350 K.
THIN = np.array([
    [87.8373, -311.289, -504.408, -422.929, -134.611], [54.9102, -677.741, -1440.63, -1467.04, -543.371],
    [24.7875, 31.3614, -364.617, -747.352, -395.401], [75.8917, 816.426, 1565.03, 1453.73, 476.475],
    [43.0076, 339.957, 996.723, 1361.41, 612.967], [-31.4994, -261.362, -395.106, -261.600, -36.6589],
    [-28.8846, -174.942, -378.436, -445.878, -178.948]])
THICK = np.array([
    [87.8373, -52.1056, 35.2800, -1.64935, -3.43858], [54.9102, -49.6404, -93.8576, 130.671, -41.1725],
    [24.7875, 94.7348, -252.996, 171.685, -34.7665], [75.8917, -180.679, 385.989, -344.020, 101.455],
    [43.0076, -327.589, 523.212, -351.086, 81.0478], [-31.4994, 235.321, -462.453, 346.483, -90.0657],
    [-28.8846, 284.233, -469.600, 311.854, -72.4874]])


@njit(cache=True)
def _radiated(temperature, co2, thin, thick):
    """The same without hydrogen."""
    level = math.log10(min(10.0, max(1e-5, co2)))
    rows, y = (thin, 0.2 * level) if level < 0 else (thick, level)
    x = 0.01 * (min(TOP, max(150.0, temperature)) - 250.0)
    out = 0.0
    for i in range(6, -1, -1):
        row = 0.0
        for j in range(4, -1, -1):
            row = row * y + rows[i, j]
        out = out * x + row
    if temperature < 150.0:                    # colder than the fit: fall off like any warm body
        out *= (temperature / 150.0) ** 4
    # The fit is for air full of moisture. Real air is drier where it sinks and lets more heat out there.
    # That stops helping when a hot, steamy atmosphere fills up everywhere.
    if temperature > 260.0:
        out += DRY_AIR * min(temperature - 260.0, 50.0) * min(1.0, max(0.0, (340.0 - temperature) / 30.0))
    return out


@njit(cache=True)
def radiated(temperature, co2, thin, thick, veiled=0.0):
    """W/m2 lost to space under clear sky. `veiled` says how much hydrogen is in the way, see air.py; it and the other
    gases are taken to hold heat back one after the other."""
    bare = _radiated(temperature, co2, thin, thick)
    if veiled == 0:
        return bare
    whole = 5.670374e-8 * temperature**4
    return 1 / (1 / min(bare, whole) + ((1 + veiled) ** airs_STEEPNESS - 1) / whole)


def methane_warming(methane, co2):
    """W/m2 of heat held in by methane (bar). Follows Byrne & Goldblatt (2015): 7 at 1e-4, about 9 at most. Beyond a
    fifth as much methane as CO2 an organic haze forms, which is taken to undo the warming, no more."""
    level = max(methane, 0.0) ** 0.7
    haze = min(1.0, max(0.0, (methane / max(co2, 1e-9) - 0.2) / 0.3))
    return 9.0 * level / (level + 4e-4) * (1 - haze)


@njit(cache=True)
def frozen_share(temperature):
    """Share of a band under ice: none above -3 C on average over the year, all below -17 C."""
    return min(1.0, max(0.0, (270.0 - temperature) / 14.0))


@njit(cache=True)
def _advance(t, step, sunlight, land, co2, scatter, spreading, thin, thick, extra, shine, work, veiled=0.0):
    """Carry the temperatures `t` through `step` years, in place. Returns the largest change."""
    n, width = len(t), 2.0 / len(t)
    upper, lower, middle, right = work[0], work[1], work[2], work[3]
    for i in range(n):
        ice = frozen_share(t[i])
        ground = ice * shine + (1 - ice) * (land * LAND_ALBEDO + (1 - land) * OCEAN_ALBEDO)
        above = scatter[i]
        back = above + (1 - above) ** 2 * ground / (1 - above * ground)
        clear = radiated(t[i], co2, thin, thick, veiled)
        slope = max(0.5, (radiated(t[i] + 1, co2, thin, thick, veiled) - clear))
        edge_low, edge_high = -1 + i * width, -1 + (i + 1) * width
        down = spreading * (1 - edge_low ** 2) / width ** 2 if i > 0 else 0.0
        up = spreading * (1 - edge_high ** 2) / width ** 2 if i < n - 1 else 0.0
        clouds = CLOUD_GREENHOUSE * min(1.0, max(0.0, clear / 250.0))
        lower[i], upper[i] = -down, -up
        middle[i] = HEAT / step + slope + down + up
        right[i] = HEAT / step * t[i] + sunlight[i] * (1 - back) - (clear - clouds) + extra + slope * t[i]
    for i in range(1, n):
        w = lower[i] / middle[i - 1]
        middle[i] -= w * upper[i - 1]
        right[i] -= w * right[i - 1]
    change = 0.0
    top = TOP if veiled == 0 else HOTTEST
    after = 0.0
    for i in range(n - 1, -1, -1):
        after = (right[i] - (upper[i] * after if i < n - 1 else 0.0)) / middle[i]
        after = min(top, max(60.0, after))
        change = max(change, abs(after - t[i]))
        t[i] = after
    return change


@njit(cache=True)
def balance(start, sunlight, land, co2, scatter, spreading, thin, thick, extra=0.0, shine=ICE_ALBEDO, veiled=0.0):
    """Temperatures that settle from `start`, K. `extra` is heat held in by other gases, W/m2, `shine` the share
    of light that ice sends back, `scatter` the share in each band that clouds and air send back."""
    t, work = start.copy(), np.zeros((4, len(start)))
    for _ in range(400):
        if _advance(t, 4.0, sunlight, land, co2, scatter, spreading, thin, thick, extra, shine, work, veiled) < 1e-3:
            break
    return t


@njit(cache=True)
def through_swings(start, sunlight, series, period, land, co2, scatter, spreading, thin, thick, extra=0.0,
                   shine=ICE_ALBEDO, veiled=0.0):
    """Mean, lowest and highest temperatures once light that rises and falls as `series` over `period` years has run
    for so long that every round is like the last. What the sea stores evens out what is quick."""
    t, work, n, places = start.copy(), np.zeros((4, len(start))), len(series), len(start)
    mean, low, high, lit = start.copy(), start.copy(), start.copy(), start.copy()
    for _ in range(80):
        before = mean.copy()
        for i in range(places):
            mean[i], low[i], high[i] = 0.0, t[i], t[i]
        for k in range(n):
            for i in range(places):
                lit[i] = sunlight[i] * series[k]
            _advance(t, period / n, lit, land, co2, scatter, spreading, thin, thick, extra, shine, work, veiled)
            for i in range(places):
                mean[i] += t[i] / n
                low[i], high[i] = min(low[i], t[i]), max(high[i], t[i])
        moved = 0.0
        for i in range(places):
            moved = max(moved, abs(mean[i] - before[i]))
        if moved < 0.02:
            break
    return mean, low, high


def clouds_by_place(star, share):
    """Share of light that clouds send back in each band."""
    return FACING_CLOUDS * share * share.sum() / (share**2).sum() if star["facing"] else np.full(BANDS, CLOUDS)


class Climate:
    writes = ("surface_temperature", "ice_top_temperature", "pressure", "gases", "frosts", "sunlight",
              "band_temperatures", "ice_cover", "co2", "unburied", "outgassing", "weathering", "floor_weathering", "land", "water_lost", "freezes",
              "band_lows", "band_highs", "hydrogen", "air_weight")

    def __init__(self, planet):
        self.planet = planet
        star = planet.star
        self.share = light_by_place(star, X)
        self.clouds = clouds_by_place(star, self.share)
        self.other = {gas: column for gas, column in planet.gases.items() if gas not in ("carbon_dioxide", "methane", "hydrogen")}
        air = sum(planet.gases.values()) + (airs.CARRIES - 1) * planet.gases.get("hydrogen", 0.0)
        # Thick air and slow turning carry heat further (Williams & Kasting 1997), up to what a hardly turning planet reaches.
        turning = SLOW_TURNING if star["facing"] else min(SLOW_TURNING, (star["day"] / 24.0) ** 2)
        self.spreading = min(50.0, max(0.02, SPREADING_OF_HEAT * air / EARTH_AIR * turning))
        self.relief = heights.covers(planet)

    def start(self, state):
        state.co2 = self.planet.gases.get("carbon_dioxide", 0.0) * self.planet.gravity / 1e5
        airs.begin(self.planet, state)
        state.band_temperatures = [288.0] * BANDS
        self._update(state, 0.0, self._settle(state, state.co2))

    weight, debt = 0.0, 0.0      # of the air, if rich in hydrogen; carbon that went into methane, mol/yr

    def _land(self, state):
        return max(0.0, 1 - (self.planet.water - state.water_lost) / self.relief)

    def _sunlight(self, state):
        return self.planet.star["sky"].light(state.time / YEAR)

    def _shine(self, state):
        """Share of light that ice sends back; less of a red star's."""
        return ICE_ALBEDO * float(self.planet.star["sky"].tint(state.time / YEAR)[0])

    def _scatter(self, state, co2):
        """Share of light that clouds and air send back before it reaches the ground."""
        return 1 - (1 - self.clouds) * (1 - self._haze(co2, float(self.planet.star["sky"].tint(state.time / YEAR)[1]), state))

    def _swung(self, state, temperatures):
        """The same climate with the coming and going of the light: (mean, lowest, highest) for each band."""
        swings = [s for s in self.planet.star["sky"].swings(state.time / YEAR) if np.ptp(s[1]) > 0.1 and s[0] > 0.3]
        if not swings or temperatures.mean() >= RUNAWAY:
            return temperatures, temperatures, temperatures
        # Of several swings the one that moves temperatures most; the sea evens out those shorter than a few years.
        period, series = max(swings, key=lambda s: np.ptp(s[1]) * min(1.0, s[0] / 5.0))
        series = series.reshape(SWING_STEPS, -1).mean(axis=1)
        co2 = min(state.co2, self._holds(state))
        scatter = self._scatter(state, co2)
        return through_swings(temperatures, self._sunlight(state) / 4 * self.share, series, period, self._land(state), co2,
                              scatter, self.spreading, THIN, THICK, self._held_in(state, co2), self._shine(state), airs.veil_of(self.planet, state))

    @staticmethod
    def _held_in(state, co2):
        """W/m2 besides sunlight."""
        return state.forced + methane_warming(state.methane, co2) + Climate._from_below(state)

    @staticmethod
    def _from_below(state):
        """Heat from inside, W/m2. It counts where hydrogen lets out little, and on moons that are kneaded hard. Earth's 0.09 is lost in
        the clouds, which are matched to Earth."""
        return state.heat_flux if airs.rich(state) or state.heat_flux > 1.0 else 0.0

    def _settle(self, state, co2):
        # Only as much CO2 stays in the air as the coldest place can hold.
        co2 = min(co2, self._holds(state))
        scatter = self._scatter(state, co2)
        return balance(np.array(state.band_temperatures), self._sunlight(state) / 4 * self.share, self._land(state), co2,
                       scatter, self.spreading, THIN, THICK, self._held_in(state, co2), self._shine(state), airs.veil_of(self.planet, state))

    @staticmethod
    def _holds(state):
        """Bar of CO2 that the air can hold over the coldest place."""
        return vapour_pressure("carbon_dioxide", min(state.band_temperatures)) / 1e5

    def _boils(self, state):
        """A hot, CO2-rich planet cools again as rock takes up the gas. It boils for good only if sunlight, with the heat
        from inside, would do it alone. Three-dimensional models find that CO2 hardly moves that limit."""
        if state.surface_temperature >= STEAM:
            return True
        lit = self._sunlight(state) / 4 * self.share
        scatter = self._scatter(state, CO2_EARTH)
        return balance(np.full(BANDS, 300.0), lit, self._land(state), CO2_EARTH, scatter, self.spreading, THIN,
                       THICK, 0.0 if airs.rich(state) else self._from_below(state), self._shine(state)).mean() > RUNAWAY

    def _haze(self, co2, blue=1.0, state=None):
        """Share of light that the air itself scatters: about 6% for Earth's column. CO2 scatters more than nitrogen
        per kilogram. `blue` is how well the star's light scatters, 1 for our sun's."""
        column = (sum(self.other.values()) + 1.6 * co2 * 1e5 / self.planet.gravity) / EARTH_AIR
        if state and airs.rich(state):
            column = airs.scattering(self.planet, state) / EARTH_AIR
        return 0.07 * blue * column / (1 + 0.07 * blue * column)

    def outgassing(self, state):
        """mol of CO2 a year. Carbon leaves with the first drop of melt, so it follows the rock that passes through
        melting, not the volume of magma."""
        return VOLCANIC_CO2 * self.planet.draws["volcanic_carbon"] * state.mantle_melting * YEAR / EARTH_MELTING * airs.left_in_rock(self.planet, state)

    def weathering(self, state, temperatures, co2):
        """mol of CO2 turned to rock each year, on land and on the sea floor."""
        p, warmth = self.planet, self.planet.draws["weathering_warmth"]
        open_land = np.array([1 - frozen_share(t) for t in temperatures])
        # Rain grows with temperature too; both are folded into one e-folding warmth.
        rate = open_land * np.exp((np.minimum(temperatures, 330.0) - 288.0) / warmth)
        rate = float(rate.mean()) / EARTH_RATE(warmth)
        level = max(co2, 1e-9) / CO2_EARTH
        ground = (1 - SEAFLOOR_SHARE) * VOLCANIC_CO2 * self._land(state) * p.area / EARTH_LAND * rate * level**0.3
        floor = 0.0
        if state.ocean_depth > 0 and state.deep_ice == 0:
            deep = max(FREEZING, float(min(temperatures)))
            crust = state.mantle_melting * YEAR / EARTH_MELTING     # new sea floor follows spreading, not thickness
            floor = SEAFLOOR_SHARE * VOLCANIC_CO2 * crust * level**0.23 * math.exp(
                -SEAFLOOR_ACTIVATION / GAS * (1 / deep - 1 / FREEZING))
            floor = floor / (1 + floor / (MOST_IN_CRUST * crust)) if crust else 0.0
        return ground + floor, floor

    def _carbon(self, state, co2):
        """mol of carbon in air and ocean when the air holds `co2` bar. The sea is kept near saturation with lime,
        so its bicarbonate follows the square root of CO2. Under global ice the two are still in touch."""
        p = self.planet
        air = co2 * 1e5 / p.gravity * p.area / (self.weight or CO2_MOLAR)
        sea = max(0.0, state.ocean_depth) * p.area * (2.0 * math.sqrt(co2 / CO2_EARTH) + 40.0 * co2)
        return air + sea

    @staticmethod
    def _greening(co2):
        """How fast plants grow for lack of CO2, between 0 and 1: half speed at the level before industry, as Berner's GEOCARB has it
        (from memory, without its further exponent)."""
        return co2 / (co2 + CO2_EARTH)

    def _dark(self, state, dt):
        """The star is gone: only heat from inside is left, and the air falls as snow."""
        columns = {gas: state.gases.get(gas, 0.0) + state.frosts.get(gas, 0.0) for gas in {**state.gases, **state.frosts}}
        if airs.rich(state):
            cold, state.gases, state.frosts, depth = Surface(self.planet).under_hydrogen(state, dt)
        else:
            cold = Surface(self.planet).temperature_for(state.heat_flux)
            state.gases, state.frosts, depth = frozen_out(columns, cold, self.planet.gravity)
        state.pressure = sum(state.gases.values()) * self.planet.gravity
        state.surface_temperature = cold
        state.ice_top_temperature = Surface.under_frost(cold, state.heat_flux, depth)
        state.band_temperatures = state.band_lows = state.band_highs = [cold] * BANDS
        iced = cold < FREEZING
        state.freezes += iced and state.ice_cover < 0.999
        state.ice_cover, state.sunlight = float(iced), 0.0
        state.outgassing, state.weathering, state.floor_weathering = self.outgassing(state), 0.0, 0.0

    def step(self, state, dt):
        state.unburied = 0.0
        if self._sunlight(state) == 0:
            self._dark(state, dt)
            return
        airs.remix(self.planet, state)
        self.weight, self.debt = state.air_weight, state.methane_carbon * YEAR / dt if dt else 0.0
        left = dt
        self.seen, self.spare = state.co2, (state.stocks.get("sunlit water") or [0.0] * COUNT)[OXYGEN]
        if dt == 0:
            self._update(state, 0.0, self._settle(state, state.co2))
        while left > 0:
            part = min(left, SUBSTEP)
            self._substep(state, part)
            left -= part

    def _substep(self, state, dt):
        years = dt / YEAR
        # Burying dead matter takes carbon out of air and sea; burning or cooking old dead matter brings it back.
        source = self.outgassing(state) + state.erupting + state.recycled - self.debt
        if state.surface_temperature >= STEAM and airs.rich(state):
            # Under hydrogen the first heat of the rock can boil the sea. It rains out again when that heat has faded.
            state.band_temperatures = [HOTTEST] * BANDS
            cooler = self._settle(state, state.co2)
            if cooler.mean() < HOTTEST - 20:
                state.band_temperatures, state.surface_temperature = [float(t) for t in cooler], float(cooler.mean())
        if state.surface_temperature >= STEAM:
            # A steam atmosphere holds its heat even if the sun were to dim a little, so there is no way back.
            state.co2 += (source - state.buried) * years * (self.weight or CO2_MOLAR) * self.planet.gravity / self.planet.area / 1e5
            self._update(state, dt, np.full(BANDS, STEAM))
            return
        have = self._carbon(state, state.co2)

        def buried(co2):
            """Life was worked out with the CO2 there was before. As it runs low plants grow less, so less is buried than they said.
            Every mol that stays unburied takes back the oxygen it had left over, so there must be that much of it."""
            eased = min(1.0, self._greening(co2) / self._greening(self.seen))
            return max(state.buried * eased, state.buried - max(0.0, self.spare - state.unburied) / years)

        def surplus(co2):
            temperatures = self._settle(state, co2)
            return have + years * (source - buried(co2) - self.weathering(state, temperatures, co2)[0]) - self._carbon(state, co2)

        low, high = math.log(1e-7), math.log(100.0)
        # Search near the present value first; most steps change little.
        now = math.log(max(state.co2, 1e-7))
        for reach in (0.05, 0.5):
            if surplus(math.exp(now - reach)) > 0 > surplus(math.exp(now + reach)):
                low, high = now - reach, now + reach
                break
        while high - low > 2e-3:
            middle = 0.5 * (low + high)
            if surplus(math.exp(middle)) > 0:
                low = middle
            else:
                high = middle
        reached = math.exp(0.5 * (low + high))
        state.unburied += years * (state.buried - buried(reached))
        state.co2 = min(reached, self._holds(state) + FROST_LIMIT)
        self._update(state, dt, self._settle(state, state.co2))

    def _update(self, state, dt, temperatures):
        if temperatures.mean() > RUNAWAY and (temperatures.mean() > HOTTEST - 1 if airs.rich(state) else self._boils(state)):
            temperatures = np.full(BANDS, STEAM)
        p, frozen_before = self.planet, state.ice_cover >= 0.999
        temperatures, lows, highs = self._swung(state, temperatures)
        state.band_lows, state.band_highs = [float(t) for t in lows], [float(t) for t in highs]
        state.band_temperatures = [float(t) for t in temperatures]
        state.surface_temperature = float(temperatures.mean())
        state.ice_top_temperature = state.surface_temperature
        state.ice_cover = float(np.mean([frozen_share(t) for t in temperatures]))
        if state.ice_cover >= 0.999 and not frozen_before and dt > 0:
            state.freezes += 1
        state.sunlight = self._sunlight(state)
        state.outgassing = self.outgassing(state)
        state.weathering, state.floor_weathering = self.weathering(state, temperatures, state.co2)
        state.land = self._land(state)
        # CO2 snows out where a band is too cold to hold it.
        holds = vapour_pressure("carbon_dioxide", float(temperatures.min())) / 1e5
        airborne = min(state.co2, holds)
        state.gases = {**self.other, "carbon_dioxide": airborne * 1e5 / p.gravity}
        state.frosts = {**{gas: 0.0 for gas in self.other}, "carbon_dioxide": (state.co2 - airborne) * 1e5 / p.gravity}
        for gas, bar, weight in (("oxygen", state.oxygen, 32 / 29), ("methane", state.methane, 16 / 29)):
            if bar > 1e-9:
                state.gases = {**state.gases, gas: bar * weight * 1e5 / p.gravity}
        if airs.rich(state):
            gases = airs.as_columns(p, state)
            lying = gases.get("carbon_dioxide", 0.0) * (1 - airborne / max(state.co2, 1e-30))
            state.gases = {**gases, "carbon_dioxide": gases.get("carbon_dioxide", 0.0) - lying}
            state.frosts = {**state.frosts, "carbon_dioxide": lying}
        state.pressure = sum(state.gases.values()) * p.gravity
        # Above about 340 K water vapour reaches the top of the air, where light splits it and hydrogen escapes.
        # Thicker air must be hotter for as large a share of it to be water.
        limit = 1 / (1 / WET_LIMIT - 461.5 / 2.3e6 * math.log(max(1.0, state.hydrogen)))
        wet = min(1.0, 10 ** ((state.surface_temperature - limit) / 8.0))
        state.water_lost = min(p.water, state.water_lost + wet * 2.7e6 * dt / (1000 * MYR))

    def limit(self, state):
        left = self.planet.star["sky"].leaves * YEAR - state.time
        return min(10 * MYR, left) if left > 0 else 10 * MYR


def EARTH_RATE(warmth):
    """The same sum for Earth's present temperatures, so that Earth's land gives Earth's weathering."""
    return float(np.mean([(1 - frozen_share(t)) * math.exp((t - 288.0) / warmth) for t in 299.0 - 36.0 * X**2]))
