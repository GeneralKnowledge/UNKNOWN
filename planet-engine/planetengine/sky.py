"""The stars of a planet: which there are, whether the orbits last, and how much light arrives and when.

A second and a third star each circle the main one or the pair, given by `separation` in astronomical units. A star closer
in than the planet forms a pair with the main star, and the planet circles both. A star further out circles from afar.

Light is averaged over the orbits. How it swings is kept as a list of rhythms, because living things must last through
the dark part of each.
"""

import math

import numpy as np

from .constants import AU, G, M_SUN, YEAR

SUNLIGHT = 1361.0            # W/m2 from our sun at 1 astronomical unit
DIM = 0.1                    # share of a planet's mean light below which a place counts as dark. Assumed
APART = 3.0                  # at its nearest, the outermost star stays this many times further off than the inner two ever part
PHASES = 720
HELD = 0.32                  # nearer than this many astronomical units, times the cube root of the star's mass, tides stop a planet's
                             # own spin within a few billion years. Kasting (1993) found it for habitable planets of stars up to 0.42 Suns
UNEVEN = 0.12                # on an orbit less round than this, a held planet turns three times in two years (Barnes 2017)
SOLAR = 5772.0               # K


class Impossible(ValueError):
    pass


def luminosity(mass, years):
    """Brightness of a star over its life, in Suns now. The brightening is Gough (1981), run faster for
    heavier stars."""
    now = mass**3.9 if mass > 0.43 else 0.23 * mass**2.3 * (0.43**1.6 / 0.23)
    return now / (1 + 0.4 * (1 - years / (4.57e9 * mass**-2.5)))


def steady(mass):
    """Years that a star burns quietly."""
    return 1e10 * mass**-2.5


def warmth(mass):
    """Temperature of a star's surface, K, for ordinary stars that burn steadily."""
    return float(np.interp(mass, [0.1, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.5], [2800, 3200, 3450, 4000, 5150, SOLAR, 6200, 6900]))


def _seen(temperature):
    """Share of a glowing body's light between 0.4 and 0.7 micrometres, the colours that life on Earth feeds on."""
    wave = np.linspace(0.1, 20.0, 40000)
    glow = wave**-5 / np.expm1(14388.0 / (wave * temperature))
    return float(glow[(wave >= 0.4) & (wave <= 0.7)].sum() / glow.sum())


def nearest_around_pair(share, e):
    """Smallest lasting orbit around both stars, in units of their separation (Holman & Wiegert 1999, eq. 3)."""
    m = share
    return 1.60 + 5.10 * e - 2.22 * e**2 + 4.12 * m - 4.27 * e * m - 5.09 * m**2 + 4.61 * e**2 * m**2


def furthest_around_one(share, e):
    """Largest lasting orbit around one star, in units of the distance to the other (their eq. 1). `share` is the
    other star's part of the mass."""
    m = share
    return 0.464 - 0.380 * m - 0.631 * e + 0.586 * m * e + 0.150 * e**2 - 0.198 * m * e**2


def _round_trip(e, count=PHASES):
    """Distance (in semi-major axes) and direction at evenly spaced times along an orbit."""
    mean = np.linspace(0, 2 * math.pi, count, endpoint=False)
    angle = mean.copy()
    for _ in range(60):
        angle = mean + e * np.sin(angle)
    return 1 - e * np.cos(angle), 2 * np.arctan2(np.sqrt(1 + e) * np.sin(angle / 2), np.sqrt(1 - e) * np.cos(angle / 2))


def _spell(dark):
    """Share of a repeating series that is True, and the longest unbroken stretch as a share of the whole."""
    if dark.all():
        return 1.0, 1.0
    if not dark.any():
        return 0.0, 0.0
    rolled = np.roll(dark, -int(np.argmin(dark)))       # starts in the light
    longest = run = 0
    for one in rolled:
        run = run + 1 if one else 0
        longest = max(longest, run)
    return float(dark.mean()), longest / len(dark)


class Sky:
    def __init__(self, orbit, duration):
        self.distance = float(orbit["stellar_distance"])
        self.eccentricity = float(orbit.get("eccentricity", 0.0))
        self.age = float(orbit.get("star_age", 0.0))
        self.leaves = orbit.get("star_leaves_after_years")
        self.leaves = float(self.leaves) if self.leaves else math.inf
        self.masses = [float(orbit.get("star_mass", 1.0))]
        self.pair, self.far = None, []
        for name in ("second_star", "third_star"):
            if orbit.get(name):
                self._add(dict(orbit[name]))
        if not 0 <= self.eccentricity < 0.7:
            raise Impossible("orbit.eccentricity must lie between 0 and 0.7")
        lit = min(duration, self.leaves)
        for mass in self.masses:
            if not 0.1 <= mass <= 1.5:
                raise Impossible("the mass of a star must lie between 0.1 and 1.5 Suns")
            if self.age + lit > steady(mass):
                raise Impossible(f"a star of {mass} Suns burns steadily for {steady(mass) / 1e9:.1f} billion years only; "
                                 "shorten duration_years")
        self._last()
        # For distances and years, the planet feels the pair as one star.
        self.held_by = self.masses[0] + (self.pair["mass"] if self.pair else 0.0)
        self.year = math.sqrt(self.distance**3 / self.held_by)
        self._parts = self._light_of_each()
        heats = [warmth(mass) for mass, _ in self._parts]
        # Red light: ice swallows more of it (Joshi & Haberle 2012: snow and ice together send back 0.53 times as much
        # under a red dwarf), air scatters less of it (the fourth power of wavelength), and less of it is visible.
        self._tints = np.array([[min(1.0, max(0.53, 1 - 0.47 * (SOLAR - h) / (SOLAR - 3450))), (h / SOLAR) ** 4, _seen(h) / _seen(SOLAR)]
                                for h in heats])

    def _add(self, star):
        unknown = set(star) - {"mass", "separation", "eccentricity"}
        if unknown:
            raise Impossible(f"unknown setting of a star '{unknown.pop()}'")
        star = {"mass": float(star["mass"]), "separation": float(star["separation"]), "eccentricity": float(star.get("eccentricity", 0.0))}
        if star["separation"] <= 0 or not 0 <= star["eccentricity"] < 0.95:
            raise Impossible("a star needs a separation above 0 and an eccentricity from 0 to 0.95")
        self.masses.append(star["mass"])
        if star["separation"] > self.distance:
            self.far = sorted([*self.far, star], key=lambda s: s["separation"])
        elif self.pair:
            raise Impossible("only two stars can sit inside the planet's orbit; put the third further out")
        else:
            self.pair = star

    def _last(self):
        """Refuse orbits that would not last."""
        inner = self.masses[0]
        near, distant = self.distance * (1 - self.eccentricity), self.distance * (1 + self.eccentricity)
        if self.pair:
            both = self.masses[0] + self.pair["mass"]
            need = self.pair["separation"] * nearest_around_pair(self.pair["mass"] / both, self.pair["eccentricity"])
            if near < need:
                raise Impossible(f"the two stars would throw this planet out; around both of them it must stay beyond {need:.2f} "
                                 "astronomical units")
            if self.pair["separation"] * (1 - self.pair["eccentricity"]) < 0.02:
                raise Impossible("these two stars would touch")
            inner = both
        for star in self.far:
            most = star["separation"] * furthest_around_one(star["mass"] / (star["mass"] + inner), star["eccentricity"])
            if distant > most:
                raise Impossible(f"the other star would pull this planet away; it must stay within {max(0.0, most):.2f} astronomical units")
        if len(self.far) == 2:
            a, b = self.far
            if b["separation"] * (1 - b["eccentricity"]) < APART * a["separation"] * (1 + a["eccentricity"]):
                raise Impossible("three stars so close together would not stay; the outermost must keep at least "
                                 f"{APART:.0f} times further away than the others ever part")

    def _light_of_each(self):
        """For every star: its mass and the mean of 1/distance squared from the planet, over all orbits."""
        around = 1 / (self.distance**2 * math.sqrt(1 - self.eccentricity**2))       # mean over the planet's own orbit
        if not self.pair:
            parts = [(self.masses[0], around)]
        else:
            both, a, e = self.held_by, self.pair["separation"], self.pair["eccentricity"]
            parts = []
            for mass, other in ((self.masses[0], self.pair["mass"]), (self.pair["mass"], self.masses[0])):
                away = (a * other / both) ** 2 * (1 + 1.5 * e**2) / self.distance**2       # its own small circle around the middle
                parts.append((mass, around / (1 - away)))
        for star in self.far:
            r, _ = _round_trip(star["eccentricity"])
            s = r * star["separation"]
            parts.append((star["mass"], float(np.mean(1 / (s**2 - self.distance**2)))))    # mean over the planet's circle
        return parts

    def light(self, years):
        """W/m2 arriving, averaged over all orbits; 0 once the star is gone."""
        if years >= self.leaves:
            return 0.0
        return SUNLIGHT * sum(luminosity(mass, self.age + years) * near for mass, near in self._parts)

    def held(self):
        """Whether tides have ended the planet's own spin: 'one face' always lit, 'slow' for three turns in two years, or None."""
        if self.distance > HELD * self.held_by ** (1 / 3):
            return None
        return "one face" if self.eccentricity <= UNEVEN else "slow"

    def tint(self, years):
        """What the stars' colour changes, next to our sun: (light sent back by ice, light scattered by air, visible light)."""
        glow = np.array([luminosity(mass, self.age + years) * near for mass, near in self._parts])
        return (glow[:, None] * self._tints).sum(axis=0) / glow.sum()

    def swings(self, years):
        """How the light changes besides the seasons: (period in years, light at evenly spaced times over its mean).
        The planet's own oval orbit first, then the slow approach and retreat of far stars. The dance of a close pair
        takes days to weeks, which air and sea even out; only its size is reported, by `flicker`."""
        out = []
        if self.eccentricity > 0.02:
            r, _ = _round_trip(self.eccentricity)
            out.append((self.year, r**-2 / np.mean(r**-2)))
        whole = self.light(years) / SUNLIGHT
        for star, (mass, mean) in zip(self.far, self._parts[-len(self.far):] if self.far else []):
            r, _ = _round_trip(star["eccentricity"])
            s = r * star["separation"]
            glow = luminosity(mass, self.age + years)
            series = 1 + glow / whole * (1 / (s**2 - self.distance**2) - mean)
            if series.max() - series.min() > 0.02:
                out.append((math.sqrt(star["separation"] ** 3 / (self.held_by + mass)), series))
        return out

    def flicker(self, years):
        """The least and the most light while a close pair turns, over the mean. Eclipses, which last hours, are left out."""
        if not self.pair:
            return 1.0, 1.0
        turn = np.linspace(0, 2 * math.pi, 180)
        a, e, both = self.pair["separation"] * (1 + self.pair["eccentricity"]), 0.0, self.held_by
        total = sum(luminosity(mass, self.age + years) / ((self.distance - side * a * other / both * np.cos(turn)) ** 2
                                                          + (a * other / both * np.sin(turn)) ** 2)
                    for mass, other, side in ((self.masses[0], self.pair["mass"], 1), (self.pair["mass"], self.masses[0], -1)))
        return float(total.min() / total.mean()), float(total.max() / total.mean())

    def describe(self):
        """What a viewer needs to draw the sky."""
        stars = [{"mass": self.masses[0]}]
        if self.pair:
            stars.append({**self.pair, "days": 365.25 * math.sqrt(self.pair["separation"] ** 3 / self.held_by), "near": True})
        for star in self.far:
            stars.append({**star, "years": math.sqrt(star["separation"] ** 3 / (self.held_by + star["mass"])), "near": False})
        return {"stars": stars, "distance": self.distance, "eccentricity": self.eccentricity, "year": self.year,
                "leaves": None if math.isinf(self.leaves) else self.leaves}


def daily_light(tilt, x):
    """Light over the year at each sine of latitude: rows are places, columns days; relative to the planet's mean."""
    season = np.linspace(0, 2 * math.pi, 360, endpoint=False)
    sun = np.arcsin(math.sin(math.radians(tilt)) * np.sin(season))
    lat = np.arcsin(x)[:, None]
    half_day = np.arccos(np.clip(-np.tan(lat) * np.tan(sun), -1, 1))
    return 4 * (half_day * np.sin(lat) * np.sin(sun) + np.cos(lat) * np.cos(sun) * np.sin(half_day)) / math.pi


def light_by_place(star, x):
    """Yearly mean light at each place, relative to the planet's mean. Places are sines of latitude, or for a planet with one
    face to its star, the height of the star in the sky (as a sine) with the night side below 0."""
    share = np.maximum(0.0, x) if star["facing"] else daily_light(star["tilt"], x).mean(axis=1)
    return share / share.mean()


def dark_spells(sky, tilt, day_hours, x, years, facing=False):
    """For each place: the rhythms of darkness as (share of time in the dark, length of one dark spell in years).
    Three of them: night, winter, and the coming and going of the stars."""
    out = np.zeros((len(x), 3, 2))
    if not facing:
        out[:, 0] = 0.5, 0.5 * day_hours / 24 / 365.25
    season = np.ones((len(x), 360)) if facing else daily_light(tilt, x)
    swings = sky.swings(years)
    if sky.eccentricity > 0.02:
        season = season * np.interp(np.arange(360) / 360, np.arange(PHASES) / PHASES, swings[0][1])
    for i, row in enumerate(season):
        share, longest = _spell(row < DIM)
        out[i, 1] = share, longest * sky.year
    for period, series in swings[1 if sky.eccentricity > 0.02 else 0:]:
        share, longest = _spell(series < DIM)
        if share * longest * period > out[0, 2].prod():
            out[:, 2] = share, longest * period
    return out
