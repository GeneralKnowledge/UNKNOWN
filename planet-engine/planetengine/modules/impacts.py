"""Rocks from space: how often they fall, what they do to a planet, and what they throw off to a neighbour.

Fall rate: a 10 km rock hits Earth about once in 100 million years; the number of larger ones falls with their size
to the power 2.2, which gives the young Earth about four of more than 500 km and one of 1000 km, as Marchi et al. (2014) estimate. In the past it was higher, following the ages and craters of the Moon (Neukum's curve). `orbit.impacts` multiplies this.

What one does:
  heat    half its energy boils the sea away from the top (all of it would take about 3e27 J on Earth, Siraj & Loeb 2020)
  dark    dust hides the sun: almost two years after the rock that ended the dinosaurs (Senel et al. 2023), and longer, by the
          cube root of the energy, after larger ones, up to ten times. The cube root is assumed
  rubble  of rocks fast enough, 2.3e-4 of their mass flies off as stones of 3 m that never got hot inside (Worth et al. 2013)

Not included: the crater, gases set free, cooling under the dust, iron that takes oxygen from the air, impacts by a moon.
"""

import math
import random

from ..constants import R_EARTH, YEAR

SMALLEST = 10.0              # km; smaller ones leave no mark on a planet's history
LARGEST = 1000.0
SLOPE = 2.2
NOW = 1e-8                   # per year on Earth, of 10 km or more
ROCK = 3000.0                # kg/m3
BOILS = 2.9e6                # J to heat and boil a kg of sea water
HEATS_SEA = 0.5
DARK = 2.0                   # years, after a rock of DUSTY joules
DUSTY = 4e23                 # J, 11 km at 20 km/s
THROWN = 2.3e-4
STONE = 4.2e4                # kg, 3 m across
FAST = 2.7                   # times the escape velocity, needed to throw off stones that stay cool (30 km/s on Earth)
MOST_AT_ONCE = 5             # only the largest of one step count


def past(age):
    """How many times more often rocks fell than now, `age` years after the planet formed (Neukum's lunar curve)."""
    ago = max(0.0, 4.5 - age / 1e9)
    return 1 + 5.44e-14 * 6.93 / 8.38e-4 * math.exp(6.93 * ago)


class Impacts:
    writes = ("strikes",)

    def __init__(self, planet):
        self.planet = planet
        self.planned = [one for one in (planet.disasters or {"planned": []})["planned"] if one["kind"] == "rock"]
        self.rate = NOW * planet.impacts * (planet.radius / R_EARTH) ** 2

    def start(self, state):
        pass

    def step(self, state, dt):
        years = dt / YEAR
        now, state.strikes = state.time / YEAR, []
        if years == 0:
            return
        state.strikes = [self.effect(one["km"], max(20.0, self.planet.escape_velocity / 1e3)) | {"planned": True}
                         for one in self.planned if now <= one["at"] < now + years]
        if self.rate == 0:
            return
        chance = random.Random(f"{self.planet.name}:{self.planet.seed}:{self.planet.luck}:rocks:{state.time:.9e}")
        middle = past(now + self.planet.past + 0.5 * years)
        many = _poisson(self.rate * middle * years, chance)
        sizes = sorted((min(LARGEST, SMALLEST * (1 - chance.random()) ** (-1 / SLOPE)) for _ in range(many)), reverse=True)[:MOST_AT_ONCE]
        state.strikes += [self.effect(size, self._speed(chance)) for size in sizes]

    def _speed(self, chance):
        """km/s: falls in with the escape velocity at least, and with whatever pace it had among the planets."""
        return math.hypot(self.planet.escape_velocity / 1e3, max(3.0, chance.gauss(18.0, 8.0)))

    def effect(self, size, speed):
        p = self.planet
        mass = ROCK * math.pi / 6 * (size * 1e3) ** 3
        energy = 0.5 * mass * (speed * 1e3) ** 2
        fast = speed * 1e3 > FAST * p.escape_velocity
        return {"km": float(f"{size:.3g}"), "speed": float(f"{speed:.3g}"), "boiled": HEATS_SEA * energy / BOILS / p.area / 1000.0,
                "dark": DARK * min(10.0, (energy / DUSTY) ** (1 / 3)), "stones": THROWN * mass / STONE if fast else 0.0}

    def limit(self, state):
        return float("inf")


def _poisson(mean, chance):
    if mean > 50:
        return max(0, round(chance.gauss(mean, math.sqrt(mean))))
    count, left = 0, math.exp(-mean)
    roll = chance.random()
    while roll > left:
        count += 1
        roll *= chance.random()
    return count


def carried(link, giver, state, luck):
    """Species that reach the neighbour with the stones of this step: each a genome and where it lived.

    Only what is small enough to sit in the pores of a stone can travel. How likely one stone is to bring cells that are alive
    and land where they can grow is unknown; it is one of the drawn numbers."""
    stones = sum(s["stones"] for s in state.strikes)
    if not stones or state.time / YEAR < link["from_years"]:
        return []
    chance = random.Random(f"{luck}:stones:{state.time:.9e}")
    many = min(3, _poisson(min(1e3, stones * link["share"] * giver.draws["stowaway"]), chance))
    from ..life.genome import body
    small = [one for one in state.lineages if body(one["genome"])["body_radius"] < 5e-4]
    if not many or not small:
        return []
    weights = [sum(one["biomass"]) ** 0.25 for one in small]
    return [{"genome": one["genome"], "tree": one["tree"], "from": giver.name} for one in chance.choices(small, weights, k=many)]
