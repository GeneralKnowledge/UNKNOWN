"""Planet specification: reads a YAML file, checks it is physically possible, derives the rest."""

import math
import random
from dataclasses import dataclass, field

import yaml

from .constants import AU, CORE_DENSITY_RATIO, CORE_MASS_FRACTION, G, M_EARTH, M_JUPITER, M_SUN, R_EARTH
from .air import RICH as air_rich, columns as air_columns
from .life.founders import FOUNDERS, Unfit, genome
from .modules import disasters as trouble
from .sky import Impossible, Sky

KNOWN = {
    "name": None,
    "description": None,
    "physical": {"mass_earth", "radius_earth", "surface_gravity", "relief", "magnetic_field"},
    "orbit": {"type", "stellar_distance", "orbital_period", "surface_temperature", "star_mass", "star_age",
              "axial_tilt", "day_hours", "moon_of", "eccentricity", "second_star", "third_star", "star_leaves_after_years",
              "one_face", "impacts"},
    "interior": {"composition", "primordial_heat", "initial_mantle_temperature", "radiogenic_heat",
                 "core_state", "tectonic_activity", "tidal_flux", "constant_heat_flux"},
    "atmosphere": {"pressure_bar", "nitrogen", "oxygen", "hydrogen", "carbon_dioxide", "methane", "other"},
    "hydrosphere": {"surface_water", "subsurface_ocean", "ice_coverage", "ocean_depth_km", "salinity"},
    "biology": {"abiogenesis_enabled", "initial_life", "evolution_enabled", "intelligence_enabled", "several_origins", "founders", "viruses"},
    "neighbour": None,
    "disasters": {"eruptions", "weather", "swing", "planned"},
    "simulation": {"duration_years", "random_seed", "evolution_seed", "begins_at_age_years"},
}

# Accepted so that specifications stay valid as the engine grows, but nothing reads them yet.
NOT_MODELLED = {
    "physical": ["magnetic_field"],
    "orbit": ["orbital_period"],
    "interior": ["core_state"],
    "biology": ["intelligence_enabled"],
}

# How much of the plate-tectonics heat flow a planet gets; the rest behaves as one unbroken shell.
TECTONICS = {"none": 0.0, "low": 0.0, "moderate": 0.5, "high": 1.0}

# Numbers nobody knows well. Each seed draws one value of each, so many seeds show how much the
# answer depends on them. (middle, spread, kind)
UNCERTAIN = {
    "mantle_viscosity": (1e20, 0.35, "log10"),      # Pa s at 1600 K
    "initial_temperature_shift": (0.0, 75.0, "add"),  # K
    "radiogenic_factor": (1.0, 0.15, "add"),
    "ice_viscosity": (1e13, 0.5, "log10"),          # Pa s at the melting point
    "vent_efficiency": (0.3, 0.4, "log10"),         # share of new crust that seawater reaches
    "origin_rate": (3e-9, 1.0, "log10"),            # tries at a first cell per year; nobody knows this
    "upkeep": (40.0, 0.5, "log10"),                 # kJ per mol of carbon per year to stay alive
    "mutation_tempo": (40.0, 0.3, "log10"),         # new variants tested per million years
    "rock_carbon": (0.1, 0.7, "log10"),             # mol of CO2 from minerals per mol of hydrogen in deep rock
    "volcanic_carbon": (1.0, 0.2, "log10"),         # CO2 per volume of magma, times Earth's
    "weathering_warmth": (13.7, 3.0, "add"),        # K of warming that speeds weathering 2.7 times
    "burial": (0.035, 0.4, "log10"),                 # share of sinking dead matter buried where water holds no oxygen
    "iron_trap": (0.02, 0.5, "log10"),              # share of rising phosphate that iron takes out of airless water
    "cooked_gas": (0.3, 0.25, "log10"),             # share of cooked old carbon that comes out with its hydrogen
    "sea_floor_phosphate": (0.1, 0.7, "log10"),     # phosphate freed per CO2 weathered at sea, times that on land
    "stowaway": (1e-5, 1.0, "log10"),               # chance that one stone from a neighbour brings cells that live on; nobody knows
}


GROWN = 4.5e9                    # years; the age of a planet that begins with large creatures, unless given
COOLED = 1620.0                  # K, potential temperature of Earth's mantle now


class PlanetError(ValueError):
    """The specification contradicts itself or physics."""


def _founders(wanted):
    """The creatures a planet starts with: none, all of our own list, some of them by name, the reader's own, or `ours` and more."""
    if not wanted:
        return []
    ours = {one["name"]: one for one in FOUNDERS}
    chosen = list(ours.values()) if wanted is True else []
    for one in [] if wanted is True else wanted:
        if one == "ours":
            chosen += ours.values()
            continue
        if isinstance(one, str) and one not in ours:
            raise PlanetError(f"no founder is called '{one}'; there are {', '.join(ours)}")
        chosen.append(ours[one] if isinstance(one, str) else one)
    for one in chosen:
        try:
            genome(one, 290.0)
        except (Unfit, KeyError, TypeError, ValueError) as problem:
            raise PlanetError(f"founder {one.get('name', '')}: {problem}") from None
    return chosen


@dataclass
class Planet:
    name: str
    mass: float
    radius: float
    orbit: str
    fixed_surface_temperature: float | None
    mantle_temperature: float
    radiogenic: float
    plates: float
    tidal_flux: float
    constant_heat_flux: float | None
    gases: dict
    water: float
    salinity: float
    duration_years: float
    seed: int                 # draws the numbers that nobody knows well
    draws: dict
    luck: int                 # decides every chance event of life; the same as the seed unless given
    life: dict
    star: dict | None = None
    host: dict | None = None
    relief: float = 1.0              # how mountainous it is, times Earth; gravity comes on top of that
    impacts: float = 0.0             # rocks from space, times what Earth gets
    disasters: dict | None = None    # great eruptions, weather, slow change and planned events
    past: float = 0.0                # years between the birth of the planet and the start of the run
    first_oxygen: float = 0.0        # bar in the air at the start
    neighbour: object = None         # another planet that stones can reach, run side by side with this one
    link: dict | None = None         # how well stones pass between the two, and from when
    notes: list = field(default_factory=list)
    spec: dict = field(default_factory=dict)

    def __post_init__(self):
        self.gravity = G * self.mass / self.radius**2
        self.area = 4 * math.pi * self.radius**2
        self.density = self.mass / (4 / 3 * math.pi * self.radius**3)
        self.core_mass = CORE_MASS_FRACTION * self.mass
        self.mantle_mass = self.mass - self.core_mass
        self.core_radius = self.radius * (CORE_MASS_FRACTION / CORE_DENSITY_RATIO) ** (1 / 3)
        self.mantle_depth = self.radius - self.core_radius
        self.mantle_density = self.mantle_mass / (
            4 / 3 * math.pi * (self.radius**3 - self.core_radius**3))
        self.core_area = 4 * math.pi * self.core_radius**2
        self.escape_velocity = math.sqrt(2 * G * self.mass / self.radius)


def draw(seed):
    """One value for each uncertain number. Seed None gives the middle of every range."""
    rng = random.Random(seed)
    out = {}
    for name, (middle, spread, kind) in UNCERTAIN.items():
        z = 0.0 if seed is None else max(-2.0, min(2.0, rng.gauss(0, 1)))
        out[name] = middle * 10 ** (z * spread) if kind == "log10" else middle + z * spread
    return out


def _star(orbit, duration):
    """The sun and the planet's place beside it. Distance in astronomical units, star mass in Suns."""
    distance = orbit.get("stellar_distance")
    if not distance or distance <= 0:
        raise PlanetError("orbit type 'star' needs a stellar_distance in astronomical units")
    try:
        sky = Sky(orbit, duration)
    except Impossible as problem:
        raise PlanetError(str(problem)) from None
    star = {"mass": sky.masses[0], "distance": sky.distance, "age": sky.age, "sky": sky, "facing": False,
            "tilt": float(orbit.get("axial_tilt", 23.4)), "day": float(orbit.get("day_hours", 24.0))}
    wanted = orbit.get("one_face")                 # left out: tides decide
    spin = None if orbit.get("moon_of") or wanted is False else sky.held() or ("one face" if wanted else None)
    if spin:                                       # tides also set the axis upright
        star.update(facing=spin == "one face", tilt=0.0, day=sky.year * 365.25 * 24 * (1 if spin == "one face" else 2))
    return star


def _host(moon, star, mass, radius):
    """The giant planet that a moon circles. Distance in km, mass in Jupiters, and how far from round the orbit gets."""
    unknown = set(moon) - {"mass_jupiter", "distance_km", "eccentricity", "cycle_years"}
    if unknown:
        raise PlanetError(f"unknown setting 'orbit.moon_of.{unknown.pop()}'")
    heavy, distance = float(moon.get("mass_jupiter", 1.0)) * M_JUPITER, float(moon["distance_km"]) * 1e3
    low, high = (list(moon.get("eccentricity", [0.0])) * 2)[:2]
    if not 0 <= low <= high < 0.3:
        raise PlanetError("moon_of.eccentricity needs a lowest and a highest value, from 0 to 0.3")
    if distance * (1 - high) < 2.5 * radius * (heavy / mass) ** (1 / 3):
        raise PlanetError("this moon comes so close to its planet that the tides would tear it apart")
    held = star["distance"] * AU * (heavy / (3 * star["sky"].held_by * M_SUN)) ** (1 / 3)
    if distance * (1 + high) > 0.4 * held:
        raise PlanetError(f"the star would pull this moon away; it must stay within {0.4 * held / 1e9:.1f} million km")
    return {"mass": heavy, "distance": distance, "round": low, "stretched": high,
            "cycle": float(moon.get("cycle_years", 2e8)), "rhythm": math.sqrt(G * heavy / distance**3)}


def _neighbour(spec, seed):
    """The other planet: this one's settings with its own laid over them. Its uncertain numbers are the same, its luck is not."""
    own = dict(spec["neighbour"])
    link = {"share": float(own.pop("share", 0.04)), "from_years": float(own.pop("from_years", 0.0))}
    if not 0 <= link["share"] <= 1:
        raise PlanetError("neighbour.share is the part of the stones that arrive, from 0 to 1")
    whole = {k: v for k, v in spec.items() if k != "neighbour"}
    for section, values in own.items():
        whole[section] = {**whole.get(section, {}), **values} if isinstance(values, dict) else values
    whole.setdefault("name", "Neighbour")
    if whole["name"] == spec["name"]:
        whole["name"] = f"{spec['name']} B"
    try:
        other = build(whole, seed)
    except PlanetError as problem:
        raise PlanetError(f"its neighbour: {problem}") from None
    first, orbit = spec.get("orbit", {}), whole.get("orbit", {})
    if first.get("type") == orbit.get("type") == "star":
        apart = abs(first["stellar_distance"] - orbit["stellar_distance"]) / (0.5 * (first["stellar_distance"] + orbit["stellar_distance"]))
        both = (float(spec["physical"]["mass_earth"]) * M_EARTH + other.mass) / (3 * other.star["sky"].held_by * M_SUN)
        if apart < 2 * 3**0.5 * both ** (1 / 3):           # Gladman (1993): closer than this they meet sooner or later
            raise PlanetError("these two planets circle so close together that they would meet or throw each other out")
    other.luck, other.link = f"{other.luck}, next door", link
    return other, link


def load(path, seed="from file"):
    with open(path, encoding="utf-8") as handle:
        return build(yaml.safe_load(handle), seed)


def build(spec, seed="from file"):
    """Turn a specification into a Planet, or raise PlanetError saying what is wrong with it."""
    spec = spec.get("planet", spec)
    notes = []
    for section, values in spec.items():
        if section not in KNOWN:
            raise PlanetError(f"unknown section '{section}'")
        if KNOWN[section]:
            for key in values:
                if key not in KNOWN[section]:
                    raise PlanetError(f"unknown setting '{section}.{key}'")
    for section, keys in NOT_MODELLED.items():
        for key in keys:
            if spec.get(section, {}).get(key) is not None:
                notes.append(f"{section}.{key} is accepted but not modelled yet")

    physical, interior = spec["physical"], spec.get("interior", {})
    mass = float(physical["mass_earth"])
    # Rock and iron squeeze under their own weight: R ~ M^0.27 (Valencia et al. 2006).
    expected = max(mass, 0.0) ** 0.27
    radius = float(physical.get("radius_earth") or expected)
    if mass <= 0 or radius <= 0:
        raise PlanetError("mass and radius must be positive")
    gravity = mass / radius**2
    claimed = physical.get("surface_gravity")
    if claimed is not None and abs(claimed / gravity - 1) > 0.05:
        raise PlanetError(f"surface_gravity {claimed} does not fit: mass {mass} and radius {radius} "
                          f"give {gravity:.2f} times Earth's")
    relief = float(physical.get("relief", 1.0))
    if not 0.05 <= relief <= 3:
        raise PlanetError("physical.relief must lie between 0.05 and 3 times Earth's")
    if not 0.85 < radius / expected < 1.15:
        raise PlanetError(f"a rock-and-iron planet of {mass} Earth masses has a radius near "
                          f"{expected:.2f} Earth radii, not {radius}")
    if interior.get("composition", "rocky_iron") != "rocky_iron":
        raise PlanetError("only composition 'rocky_iron' is supported so far")

    orbit = spec.get("orbit", {})
    kind = orbit.get("type", "rogue")
    if kind not in ("rogue", "prescribed", "star"):
        raise PlanetError(f"orbit type must be 'rogue', 'star', or 'prescribed' with a surface_temperature, not '{kind}'")
    if kind == "prescribed" and not orbit.get("surface_temperature"):
        raise PlanetError("orbit type 'prescribed' needs a surface_temperature in K")

    founders = _founders(spec.get("biology", {}).get("founders"))
    past = float(spec.get("simulation", {}).get("begins_at_age_years", GROWN if founders else 0.0))
    if not 0 <= past <= 2e10:
        raise PlanetError("simulation.begins_at_age_years must lie between 0 and 20 billion")
    if past and kind == "star" and "star_age" not in orbit:
        orbit = {**orbit, "star_age": past}
    star = _star(orbit, float(spec.get("simulation", {}).get("duration_years", 4.5e9))) if kind == "star" else None

    if star and star["facing"]:
        notes.append("this planet always keeps one face to its star; axial_tilt and day_hours are not used")
    elif star and not orbit.get("moon_of") and orbit.get("one_face") is not False and star["sky"].held():
        notes.append("tides let this planet turn three times in every two years; axial_tilt and day_hours are not used")

    host = None
    if orbit.get("moon_of"):
        if not star:
            raise PlanetError("a moon needs orbit type 'star', so that its giant planet has a place")
        host = _host(orbit["moon_of"], star, mass * M_EARTH, radius * R_EARTH)
        star["day"] = 2 * math.pi / host["rhythm"] / 3600       # one face always towards the giant

    tectonics = interior.get("tectonic_activity", "low")
    if tectonics not in TECTONICS:
        raise PlanetError(f"tectonic_activity must be one of {', '.join(TECTONICS)}")
    if tectonics == "moderate":
        notes.append("tectonic_activity 'moderate' is a blend halfway between moving plates and one "
                     "unbroken shell")

    hydro = spec.get("hydrosphere", {})
    simulation, biology = spec.get("simulation", {}), spec.get("biology", {})
    chosen = simulation.get("random_seed") if seed == "from file" else seed
    draws = draw(chosen)

    air = dict(spec.get("atmosphere", {}))
    total = float(air.pop("pressure_bar", 0.0)) * 1e5
    if air and total and abs(sum(air.values()) - 1) > 0.02:
        raise PlanetError(f"atmosphere fractions add up to {sum(air.values()):.2f}, not 1")
    if air.get("other"):
        notes.append("atmosphere.other is treated as nitrogen")
        air["nitrogen"] = air.get("nitrogen", 0) + air.pop("other")
    # Shares are by pressure, so each gas's column is its share times pressure over gravity.
    g = G * mass * M_EARTH / (radius * R_EARTH) ** 2
    gases = {name: share * total / g for name, share in air.items() if share > 0}
    if air.get("hydrogen", 0) * total >= air_rich * 1e5:          # so light a gas makes a mol of air much lighter
        gases = air_columns({name: share for name, share in air.items() if share > 0}, total, g)
    elif gases.get("hydrogen"):
        gases.pop("hydrogen")
        notes.append("less than 0.01 bar of hydrogen has no effect of its own")

    first_oxygen = air.get("oxygen", 0) * total / 1e5         # life and rock change it, so the ocean module keeps count of it
    gases.pop("oxygen", None)
    if first_oxygen and kind != "star":
        raise PlanetError("oxygen in the air needs orbit type 'star': without light nothing would keep it there")
    impacts = float(orbit.get("impacts", 0.0))
    if not 0 <= impacts <= 1000:
        raise PlanetError("orbit.impacts must lie between 0 and 1000 times what Earth gets")
    try:
        disasters = trouble.read(spec.get("disasters") or {})
    except (trouble.Wrong, TypeError, AttributeError) as problem:
        raise PlanetError(str(problem)) from None
    if disasters and kind != "star":
        raise PlanetError("disasters need orbit type 'star': they work through sunlight, weather and air")
    neighbour, link = _neighbour(spec, seed) if spec.get("neighbour") else (None, None)

    start = interior.get("initial_mantle_temperature")
    if start is None:
        start = 1600 + 400 * float(interior.get("primordial_heat", 0.75))
        start = COOLED + (start - COOLED) * math.exp(-past / 2e9)
    constant = interior.get("constant_heat_flux")
    return Planet(
        name=spec["name"], mass=mass * M_EARTH, radius=radius * R_EARTH,
        orbit=kind, fixed_surface_temperature=orbit.get("surface_temperature"),
        mantle_temperature=start + draws["initial_temperature_shift"] * math.exp(-past / 2e9),    # old planets forget how hot they began
        radiogenic=float(interior.get("radiogenic_heat", 1.0)) * draws["radiogenic_factor"],
        plates=TECTONICS[tectonics], tidal_flux=float(interior.get("tidal_flux", 0.0)),
        constant_heat_flux=constant, gases=gases,
        water=float(hydro.get("ocean_depth_km", 0.0)) * 1e3 * 1000.0,
        salinity=float(hydro.get("salinity", 35.0)),
        duration_years=float(simulation.get("duration_years", 4.5e9)),
        seed=chosen, luck=simulation.get("evolution_seed", chosen), draws=draws, star=star, host=host,
        relief=relief, impacts=impacts, disasters=disasters, past=past, first_oxygen=first_oxygen, neighbour=neighbour, link=link,
        life={"origin": bool(biology.get("abiogenesis_enabled")), "present": bool(biology.get("initial_life")),
              "evolves": bool(biology.get("evolution_enabled")), "several": bool(biology.get("several_origins")), "founders": founders,
              "viruses": bool(biology.get("viruses"))}, notes=notes, spec=spec)
