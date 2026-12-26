"""What the planet offers to life: habitats, and the chemicals that reach each of them.

Three habitats without light, and two more on planets with a sun:
  open water  the ocean itself
  vents       where hot water leaves young volcanic rock and mixes with the ocean
  rock        water in cracks below the sea floor, fed by radioactivity splitting water

  sunlit water  the top 100 m, in touch with the air
  land          wet ground that is not frozen, if any land stands above the sea; the lower four fifths of it
  high ground   the same for the highest fifth, in thinner and colder air
  clouds        droplets that hang in the air until they rain out

Supplies are scaled from estimates for Earth and are uncertain by a factor of ten or more. Dense ice on
the sea floor is taken to close the vents and to cut the rock off from the ocean. Some studies find that
such ice can still pass salts slowly (Hernandez et al. 2022), so this is the pessimistic reading. Water
in the cracks is kept liquid by the planet's heat and stays a habitat after the ocean freezes.
"""

import math

import numpy as np

from .. import air as airs, heights
from ..constants import EARTH_AGE, MYR, R_EARTH, YEAR
from ..life.chemicals import (CARBON_DIOXIDE, COUNT, HYDROGEN, IRON, METHANE, ORGANIC, OXYGEN, PHOSPHATE, SULPHATE,
                              SULPHIDE)
from ..sky import dark_spells, light_by_place
from .climate import CO2_EARTH, EARTH_AIR, EARTH_LAND, EARTH_MELTING, VOLCANIC_CO2, X, clouds_by_place, frozen_share
from .interior import radiogenic_per_kg

EARTH_CRUST = 20e9               # m3/yr of new sea floor
EARTH_VENTS = {                  # mol/yr for that much new sea floor
    HYDROGEN: 2e12,              # Worman et al. 2016, seawater altering young sea floor
    CARBON_DIOXIDE: 2e12,        # order of magnitude
    SULPHIDE: 3e11,              # order of magnitude
    METHANE: 2e10,               # assumed 1% of the hydrogen
    IRON: 2e12,                  # as quoted by Ozaki et al. 2019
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
LOSS = [1e-6, 1e-7, 1e-8, 1e-8, 1e-6, 1e-6, 1e-3, 1e-7, 1e-5]
IN_ROCK = 1e-3                   # mol/m3 of phosphate that minerals keep in water that sits on rock
KEPT = 1e-3                      # share renewed each year by those minerals

# With a sun. Numbers are for Earth, scaled by surface, land or volcanism.
LIT = 100.0                      # m of water that light reaches
MIXING = 10.0                    # m of water a year swapped between the lit layer and the deep
CRACKS = 1e-3                    # share of frozen sea still open where it is not too cold: cracks and meltwater ponds. Assumed
PONDLESS = (210.0, 230.0)        # K, between these the ponds and cracks disappear. Assumed
VISIBLE = 0.45                   # share of sunlight that pigments can use
SINKING = 0.15                   # share of what dies in the lit layer that sinks out of it; 10 to 20% today
TURNOVER = 12.0                  # times a year that life in the lit layer is replaced, by viruses, storms and age. Assumed
WELL_AIRED = 0.03                # mol/m3 of oxygen in the deep at which half the protection of burial is gone. Assumed
BURIED_IN_AIR = 0.15             # burial with oxygen compared with without (0.3% against 2%)
EATEN_LONGER = 0.35              # mol/m3 of oxygen in the deep at which even more of what falls there is eaten first; today it holds 0.2. The more
                                 # oxygen, the less is buried (Hartnett et al. 1998); how far that goes on is assumed
PHOSPHATE_FROM_LAND = 1.0e11     # mol/yr that life can use (10 to 15e10, as compiled by Hao et al. 2020)
PHOSPHATE_LOSS = 1.5e-5          # share taken up by minerals each year; gives today's stay of about 30,000 years
SULPHATE_LOSS = 4e-8
LET_GO = 0.25                    # share of that loss left where the deep has no oxygen: mud then gives phosphate back. Dead matter buried
                                 # there holds 4 to 20 times less of it (Van Cappellen & Ingall 1994, Algeo & Ingall 2007)
OXIC = 0.02                      # mol/m3 of oxygen in the deep that keeps half of the rest in the mud. Order of magnitude
BURNS_AT = 0.3                   # bar of oxygen at which half of what would become peat burns; fires spread readily above 0.25 to 0.35
PYRITE = 1 / 7.5                 # mol of sulphur that ends in rock as sulphide with each mol of dead matter (Berner 1982: carbon to
                                 # sulphur 2.8 by weight). Life has turned it from sulphate, which leaves two O2 for each
LITTLE_SULPHATE = 1.0            # mol/m3 below which sulphate runs short in the mud. Order of magnitude (Habicht et al. 2002: 0.2)
VOLCANIC_HYDROGEN = 2.4e12       # mol/yr, 1.7 to 2.9e12 (Catling & Kasting)
VOLCANIC_SULPHUR = 1e11          # mol/yr that ends as sulphate without oxygen. Order of magnitude
SULPHUR_FROM_LAND = 1.5e12       # mol/yr freed from old rock by today's oxygen
HELD = 0.1                       # share of the sea's CO2 renewed from the air each year
OXYGEN_NOW = 0.21                # bar
UPLIFT = 6e-9                    # share of old carbon that comes up and burns each year in today's air
COOKED = 2e-9                    # share of old carbon that heat returns as CO2 each year, some of it with hydrogen
IRON_LOSS = 1e-4                 # share of dissolved iron settling out as minerals each year without oxygen
AIRLESS = 1e-3                   # mol/m3 of oxygen in the deep that keeps iron from trapping phosphate (Reinhard et al. 2017)
ESCAPE = 6.7e15                  # mol H2/yr lost from Earth's air if it were all hydrogen (diffusion limit)
DISSOLVES = {HYDROGEN: 0.78, METHANE: 1.4, OXYGEN: 1.3}     # mol/m3 of water per bar

# On land
SOIL = 0.3                       # m of water held by each m2 of ground
DRY = 0.5                        # share of the time that the ground has no water to spare. Assumed, the same everywhere
RUNOFF = 1.0                     # share of what the soil water holds that rivers carry off each year
MAGMA_REACHES = 0.03             # share of hydrogen in gas that is in balance with ordinary magma at 1200 C
VENTS_REACH = 100.0              # bar of hydrogen at which water stops making more in hot sea floor. Order of magnitude
BURNS = 1.0                      # share of the oxygen that hydrogen-rich air uses up each year. Assumed
AIRED = 1e4                      # times a year that the gases in the soil are renewed
ADRIFT = 0.01                    # share of what dies on land that ends in rivers or peat, about 1% today
PEAT = 0.1                       # share of that buried on land; the two together give today's few 1e12 mol/yr
SHIELD = 2e-3                    # bar of oxygen that halves the harsh ultraviolet light, by the ozone it feeds
THIN_SOIL = 0.1                  # m of water held on high ground. Assumed
STEEP = 3.0                      # times faster that it runs off there. Assumed
DROPLETS = 8e-5                  # m of water in the clouds over each m2, half the sky covered. Order of magnitude for Earth
RAINS_OUT = 52.0                 # times a year that a cloud's droplets rain out: once a week. Assumed the same everywhere
DUST = 0.03                      # share of the phosphate from land that goes through the clouds as dust. Assumed
BUOYED = 0.03                    # share of its weight that a body still has under water

# Regions of a planet with a sun
COOL = 1 / 3                     # share of the open sea and of the land, the coldest, that counts as a region of its own
ALIKE = 3.0                      # K; where the two differ less than this there is one region
FAR = 0.3                        # share of the warmer low land that lies across the sea on a continent of its own. Assumed
WANDERS = 400e6                  # years from one meeting of the continents to the next where plates move, about as on Earth
MEETS = 0.2                      # share of that time that they stay joined. Order of magnitude

LAND, COLD_SEA = 4, 7            # places in the next list
HABITATS = ("open water", "vents", "rock", "sunlit water", "land", "high ground", "clouds", "cold sea", "cold land", "far land")


class Chemistry:
    writes = ("hydrogen_vents", "hydrogen_radiolysis", "chemical_power", "habitats", "returned", "high_temperature", "high_pressure")

    def __init__(self, planet):
        self.planet = planet
        self.share = light_by_place(planet.star, X) if planet.star else None

    def start(self, state):
        self.step(state, 0.0)

    def step(self, state, dt):
        p = self.planet
        wet = p.water > 0 and state.surface_temperature < 400.0     # under steam the rock below bakes dry too
        touching = state.ocean_depth > 0 and state.deep_ice == 0
        crust = state.melt_rate * YEAR * p.draws["vent_efficiency"] / EARTH_CRUST if touching else 0.0
        decay = radiogenic_per_kg(state.time + p.past * YEAR) * p.radiogenic / radiogenic_per_kg(EARTH_AGE)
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
        places = [
            self._place("open water", state.ocean_temperature, state.ocean_depth * p.area, 0.0, [0.0] * COUNT),
            self._place("vents", max(VENT_TEMPERATURE, state.ocean_temperature), mixed * VENT_STAY, mixed, vents),
            self._place("rock", max(ROCK_TEMPERATURE, state.ocean_temperature), cracks, cracks * ROCK_FLUSHING if touching else 0.0, rock),
        ]
        for place in places[1:]:                         # minerals keep phosphate in the water that sits on them
            place["loss"] = place["loss"][:PHOSPHATE] + [KEPT] + place["loss"][PHOSPHATE + 1:]
            place["inflow"][PHOSPHATE] = KEPT * IN_ROCK * place["volume"]
        if p.star:
            places += self._sunlit(state, places[0]) if state.sunlight > 0 else [
                self._place(name, 273.0, 0.0, 0.0, [0.0] * COUNT) for name in HABITATS[3:]]
        for place in places[:4]:
            place["weight"] = BUOYED * p.gravity
        if state.hydrogen_moles > 0 and state.air_weight > 0:
            self._under_hydrogen(state, places, dt / YEAR)
        state.habitats = places

    def _sunlit(self, state, deep):
        """The lit layer with the air above it. Also gives the open water what rivers and volcanoes supply."""
        p, size = self.planet, self.planet.area / (4 * math.pi * R_EARTH**2)
        bands = np.array(state.band_temperatures)
        ice = np.array([frozen_share(t) for t in bands])
        ponds = CRACKS * np.clip((bands - PONDLESS[0]) / (PONDLESS[1] - PONDLESS[0]), 0.0, 1.0)
        clear = np.maximum(1 - ice, np.maximum(ponds, max(state.openings, 1e-12)))
        clear = clear * (self.share > 0)             # a side that never sees its star is no home for what needs light
        sea = max(0.0, 1 - state.land)
        whole_opening = float(clear.mean()) * sea
        warmer, colder = self._zones(bands, clear) if state.hydrogen_moles <= 0 else (clear, np.zeros(len(bands)))
        opening = float(warmer.mean()) * sea
        layer = min(LIT, 0.5 * state.ocean_depth / max(sea, 0.01)) if deep["volume"] > 0 and whole_opening > 1e-9 else 0.0
        volume = layer * opening * p.area
        warm = max(271.0, float((bands * warmer).sum() / warmer.sum()))
        volcanoes = state.outgassing / VOLCANIC_CO2
        inflow = [0.0] * COUNT
        inflow[HYDROGEN] = VOLCANIC_HYDROGEN * volcanoes + 2 * min(1.0, p.draws["cooked_gas"]) * COOKED * state.old_carbon
        aired = (max(0.0, state.oxygen) / OXYGEN_NOW) ** 0.4 * state.land * p.area / EARTH_LAND
        sulphur = SULPHUR_FROM_LAND * aired
        inflow[SULPHATE] = VOLCANIC_SULPHUR * volcanoes
        inflow[PHOSPHATE] = PHOSPHATE_FROM_LAND / VOLCANIC_CO2 * p.draws["sea_floor_phosphate"] * state.floor_weathering
        dry = self._ground(state, bands, clear, sulphur) + [self._cold_sea(state, bands, colder, layer, sea)]
        dry += self._regions(state, dry[0], bands, clear)
        shore = state.runoff or ([0.0] * COUNT)      # what rivers brought and life on land gave to the air in the last step
        burned = UPLIFT * aired * state.old_carbon
        state.returned = burned + COOKED * state.old_carbon
        loss = list(LOSS)
        air_moles = p.area * 1e5 / p.gravity / 0.029                  # in one bar
        whole_air = air_moles * max(0.01, state.pressure / 1e5)
        loss[HYDROGEN] = ESCAPE * size / whole_air
        loss[METHANE] = 0.5 * loss[HYDROGEN]                          # two H2 for each, four needed to lose its carbon
        deep_oxygen = state.stocks.get("open water", [0.0] * COUNT)[OXYGEN] / max(deep["volume"], 1.0)
        sulphate = state.stocks.get("open water", [0.0] * COUNT)[SULPHATE] / max(deep["volume"], 1.0)
        rising = MIXING * whole_opening * p.area / max(deep["volume"], 1.0)
        loss[SULPHATE], loss[IRON] = SULPHATE_LOSS, IRON_LOSS
        loss[PHOSPHATE] = PHOSPHATE_LOSS * (LET_GO + (1 - LET_GO) * deep_oxygen / (deep_oxygen + OXIC)) + p.draws["iron_trap"] * rising / (1 + deep_oxygen / AIRLESS) / (1 + sulphate / LITTLE_SULPHATE)
        # Where sulphate is plentiful, the sulphide made from it takes the iron before phosphate can stick to it.
        pyrite = PYRITE * state.buried * sulphate / (sulphate + LITTLE_SULPHATE)
        loss[SULPHATE] += pyrite / max(1.0, sulphate * (deep["volume"] + volume))
        inflow[OXYGEN] += 2 * pyrite
        loss[OXYGEN] = min(1.0, (burned + 2 * sulphur) / max(1.0, state.oxygen * air_moles)) if state.oxygen > 0 else 0.0
        # The air and the climate decide how much CO2 the sea holds.
        carbon = 2.0 * math.sqrt(max(state.co2, 1e-9) / CO2_EARTH) + 40.0 * state.co2
        deep["loss"] = [HELD if c == CARBON_DIOXIDE else 0.0 if c == OXYGEN else loss[c] if c in (SULPHATE, PHOSPHATE, IRON)
                        else x for c, x in enumerate(deep["loss"])]
        deep["inflow"][CARBON_DIOXIDE] = HELD * carbon * deep["volume"]
        loss[CARBON_DIOXIDE] = HELD
        inflow[CARBON_DIOXIDE] = HELD * carbon * volume
        air = [air_moles / DISSOLVES[c] if c in DISSOLVES and volume > 0 else 0.0 for c in range(COUNT)]
        for c, amount in enumerate(shore):
            if amount >= 0:
                inflow[c] += amount
            elif state.stocks.get("sunlit water", [0.0] * COUNT)[c] > 0:
                loss[c] += -amount / state.stocks["sunlit water"][c]
        buried = p.draws["burial"] * (BURIED_IN_AIR * (1 + 0.2 / EATEN_LONGER) / (1 + deep_oxygen / EATEN_LONGER) + (1 - BURIED_IN_AIR) / (1 + deep_oxygen / WELL_AIRED))
        place = self._place("sunlit water", warm, volume, MIXING * opening * p.area if volume else 0.0, inflow)
        place.update(loss=loss, air=air, lit_area=opening * p.area, sinking=SINKING, death=TURNOVER, buried=buried,
                     air_scale=air_moles / DISSOLVES[OXYGEN] / 1e12 / size)
        dry[COLD_SEA - LAND]["buried"] = buried
        spells = dark_spells(p.star["sky"], p.star["tilt"], p.star["day"], X, state.time / YEAR, p.star["facing"])
        clouds, visible = clouds_by_place(p.star, self.share), float(p.star["sky"].tint(state.time / YEAR)[2])
        for one in [place] + dry:
            zone = one.pop("zone", warmer if one is place else clear)
            weight = zone / zone.sum()
            shares = (weight[:, None] * spells[:, :, 0]).sum(axis=0)
            lengths = (weight[:, None] * spells[:, :, 0] * spells[:, :, 1]).sum(axis=0) / np.maximum(shares, 1e-12)
            one["spells"] = [[float(a), float(b)] for a, b in zip(shares, lengths)]
            one["light"] = state.sunlight / 4 * VISIBLE * visible * float((weight * self.share * (1 - clouds)).sum())
            if airs.rich(state):                     # so much air that it dims the light
                one["light"] /= 1 + 0.07 * airs.scattering(p, state) / EARTH_AIR
        return [place] + dry

    def _under_hydrogen(self, state, places, years):
        """Air rich in hydrogen shares its gases with the water it touches: the lit sea, or on a warm planet without a sun
        the whole sea. Life there can use up the air itself, so what it may take of CO2 is limited to what there is."""
        p, deep = self.planet, places[0]
        lit = places[3] if len(places) > 3 and places[3]["volume"] > 0 else None
        bare = deep["volume"] > 0 and state.ice_mass == 0 and not lit
        place = lit or (deep if bare or state.touched == "open water" and deep["volume"] > 0 else None)
        for each in places[:4]:                          # nothing is lost on the way that would not come back from such air
            each["loss"] = [0.0 if c in (HYDROGEN, METHANE) else x for c, x in enumerate(each["loss"])]
        # Rock gives off hydrogen only until water and hydrogen are in balance with it.
        places[1]["inflow"][HYDROGEN] *= max(0.0, 1 - state.hydrogen / VENTS_REACH)
        if not place:
            return
        if lit:
            lit["inflow"][HYDROGEN] *= max(0.0, 1 - state.hydrogen * 1e5 / max(1e3, state.pressure) / MAGMA_REACHES)
        air_moles = p.area * 1e5 / p.gravity / state.air_weight
        place["air"] = [air_moles / DISSOLVES[c] if c in DISSOLVES and (lit or c != OXYGEN) else 0.0 for c in range(COUNT)]
        place["closing"] = not lit and not bare          # ice has just formed: the air is shut off at the end of this step
        inflow, loss = list(place["inflow"]), list(place["loss"])
        carbon = 2.0 * math.sqrt(max(state.co2, 1e-9) / CO2_EARTH) + 40.0 * state.co2
        volcanoes = VOLCANIC_CO2 * p.draws["volcanic_carbon"] * state.mantle_melting * YEAR / EARTH_MELTING * airs.left_in_rock(p, state)
        there = state.co2 * air_moles + carbon * deep["volume"]
        held = min(HELD, (there / max(years, 1e6) + volcanoes) / max(1.0, carbon * (deep["volume"] + (lit["volume"] if lit else 0.0))))
        inflow[CARBON_DIOXIDE], loss[CARBON_DIOXIDE] = held * carbon * place["volume"], held
        if lit:
            deep["inflow"][CARBON_DIOXIDE] = held * carbon * deep["volume"]
            deep["loss"] = deep["loss"][:CARBON_DIOXIDE] + [held] + deep["loss"][CARBON_DIOXIDE + 1:]
        # Light drives hydrogen off. Oxygen that life sets free burns with it.
        most = ESCAPE * p.area / (4 * math.pi * R_EARTH**2) * min(1.0, (state.hydrogen + state.methane) * 1e5 / max(state.pressure, 1e3))
        gone = min(most, airs.lifted(p, state, state.time / YEAR) * p.area)
        oxygen = state.stocks.get("sunlit water", [0.0] * COUNT)[OXYGEN]
        light = max(1.0, state.hydrogen_moles + state.methane_moles) * p.area
        loss[HYDROGEN] = gone / light + min(1.0, 2 * BURNS * oxygen / (max(1.0, state.hydrogen_moles) * p.area))
        loss[METHANE] = gone / light
        if lit:
            loss[OXYGEN] = max(loss[OXYGEN], BURNS)
        if years and state.overhead and not place["closing"]:        # the air meets open water again
            inflow[HYDROGEN] += state.overhead[0] / years
            inflow[METHANE] += state.overhead[1] / years
            place["given"] = True
        place.update(inflow=inflow, loss=loss)

    @staticmethod
    def _zones(bands, clear):
        """The open bands in two parts, the warmer and the colder, as shares of each band. One part if they are alike."""
        cold, left = np.zeros(len(bands)), COOL * clear.sum()
        for i in np.argsort(bands):
            cold[i] = min(clear[i], left)
            left -= cold[i]
        warm = clear - cold
        if (bands * warm).sum() / warm.sum() - (bands * cold).sum() / cold.sum() < ALIKE:
            return clear, np.zeros(len(bands))
        return warm, cold

    def _cold_sea(self, state, bands, colder, layer, sea):
        """The lit layer of the colder part of the sea. It shares its gases with the air, all else with the deep."""
        p, area = self.planet, float(colder.mean()) * sea * self.planet.area
        if area <= 0 or layer <= 0 or state.hydrogen_moles > 0:
            return self._place("cold sea", 273.0, 0.0, 0.0, [0.0] * COUNT)
        warm = max(271.0, float((bands * colder).sum() / colder.sum()))
        place = self._air_place(state, "cold sea", area, layer, 1.0, warm, 0.0, 0.0, 0.0)
        place.update(exchange=MIXING * area, sinking=SINKING, dry=0.0, weight=BUOYED * p.gravity, thick=0.0, glare=0.0, zone=colder, joined=False)
        return place

    def _regions(self, state, land, bands, clear):
        """Parts the low land: what lies across the sea and what is colder become places of their own."""
        p, ground = self.planet, clear * (clear > 0.5)
        none = [self._place(name, 273.0, 0.0, 0.0, [0.0] * COUNT) for name in ("cold land", "far land")]
        if land["volume"] <= 0:
            return none
        warmer, colder = self._zones(bands, ground)
        out, whole = [], dict(land)
        shift = lambda zone: float((bands * zone).sum() / zone.sum()) - float((bands * ground).sum() / ground.sum())
        cool = float(colder.sum() / ground.sum())
        for name, zone, share in (("land", warmer, (1 - cool) * (1 - FAR)), ("cold land", colder, cool), ("far land", warmer, (1 - cool) * FAR)):
            if share <= 0:
                out.append(none[0])
                continue
            part = dict(whole, name=name, temperature=whole["temperature"] + shift(zone), volume=whole["volume"] * share, lit_area=whole["lit_area"] * share,
                        inflow=[x * share for x in whole["inflow"]], loss=list(whole["loss"]), zone=zone)
            out.append(part)
        land.clear()
        land.update(out[0])
        out[2]["far"] = not self._joined(state)
        return out[1:]

    def _joined(self, state):
        """Whether moving plates have brought the continents together for now."""
        p = self.planet
        turn = (state.time / YEAR + p.past) / WANDERS + ((p.seed or 0) % 97) / 97
        return p.plates > 0 and turn % 1 < MEETS

    def _ground(self, state, bands, clear, sulphur):
        """The land and the clouds as homes for life. The air there is that of the last step; what life there changes, the ocean
        module passes on with the next."""
        p = self.planet
        area = state.land * p.area * float((clear * (clear > 0.5)).mean()) if state.ocean_depth > 0 else 0.0
        warm = float((bands * clear).sum() / clear.sum())
        low, high, _ = heights.heights(p)
        left, colder = heights.thinner(p, state, high - low, warm)
        top = np.array([1 - frozen_share(t - colder) for t in bands]) * (clear > 0.5)
        upper = heights.UPLANDS * state.land * p.area * float((top * (top > 0.5)).mean()) if area else 0.0
        state.high_temperature, state.high_pressure = (warm - colder, left * state.pressure / 1e5) if state.land > 0 else (0.0, 0.0)
        over = heights.cloud_height(p, state, warm)
        aloft, chill = heights.thinner(p, state, over, warm)
        sky = p.area * float((clear * (clear > 0.5)).mean()) if state.ocean_depth > 0 and state.pressure > 1e3 else 0.0
        phosphate = PHOSPHATE_FROM_LAND / VOLCANIC_CO2 * (state.weathering - state.floor_weathering)
        places, whole = [], (1 - heights.UPLANDS) * area + upper
        for name, ground, held, air, cooler, drains in (("land", (1 - heights.UPLANDS) * area, SOIL, 1.0, 0.0, RUNOFF), ("high ground", upper, THIN_SOIL, left, colder, STEEP * RUNOFF),
                                                        ("clouds", sky, DROPLETS, aloft, chill, RAINS_OUT)):
            cloud = name == "clouds"
            part = (DUST if sky else 0.0) if cloud else (1 - (DUST if sky else 0.0)) * ground / whole if whole else 0.0
            place = self._air_place(state, name, ground, held, air, warm - cooler, drains, phosphate * part, 0.0 if cloud else sulphur * part)
            if cloud:
                place.update(death=RAINS_OUT, falls=over, sinking=0.0, buried=0.0)
            places.append(place)
        return places

    def _air_place(self, state, name, area, held, air, warm, drains, phosphate, sulphate):
        """Somewhere wet with air around it, `air` times as dense as at the sea."""
        inflow, loss, volume = [0.0] * COUNT, [drains] * COUNT, held * area
        inflow[PHOSPHATE], inflow[SULPHATE] = phosphate, sulphate
        for c in (HYDROGEN, METHANE, OXYGEN, CARBON_DIOXIDE):
            loss[c] = AIRED
        inflow[OXYGEN] = AIRED * volume * DISSOLVES[OXYGEN] * air * max(0.0, state.oxygen)
        inflow[CARBON_DIOXIDE] = AIRED * volume * 40.0 * air * state.co2
        place = self._place(name, warm, volume, 0.0, inflow)
        place.update(loss=loss, lit_area=area, sinking=ADRIFT, buried=PEAT / (1 + (max(0.0, state.oxygen) / BURNS_AT) ** 6), death=TURNOVER, dry=DRY, weight=self.planet.gravity, thick=heights.density(state, warm, air),
                     glare=1 / (1 + max(0.0, state.oxygen) / SHIELD), joined=True)
        return place

    @staticmethod
    def _place(name, temperature, volume, exchange, inflow):
        return {"name": name, "temperature": temperature, "volume": volume, "exchange": exchange,
                "inflow": inflow, "loss": LOSS, "air": [0.0] * COUNT}

    def limit(self, state):
        return 25 * MYR
