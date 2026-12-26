"""Creatures to start a planet with, from germs to animals of several metres.

They are given, not evolved, and the record of a run says so. Each is written as a body and a way of living, never as a
kind of Earth creature, and turned into a genome like any other: from the first step on it lives, changes or dies by the
same rules as life that began here. A planet file may bring its own list in the same form (biology.founders):

  name, lives (a habitat), size (m across, if the body were a ball), cell (m, radius of one cell), long (times longer than wide),
  breathes {donor + acceptor: amount}, light (amount of pigments that split water), limbs [{count, long, flat, stiff, amount}],
  and the amount of any other part: mouth, swimmer (m/s), sensor, armour, intake, folds, frame, skin, rest, wings
"""

import math
import random

from .chemicals import ACCEPTORS, DONORS, NAMES, WATER
from .genome import KINDS, LONGEST, MOST_DOUBLINGS

AIR = "dead matter + oxygen"
PLAIN = ("mouth", "swimmer", "sensor", "armour", "intake", "folds", "frame", "skin", "rest", "wings")


def legs(count, long, amount):
    return {"count": count, "long": long, "flat": 0.05, "stiff": 0.95, "amount": amount}


def arms(count, long, amount):
    return {"count": count, "long": long, "flat": 0.05, "stiff": 0.05, "amount": amount}


def fins(count, long, amount):
    return {"count": count, "long": long, "flat": 0.95, "stiff": 0.5, "amount": amount}


FOUNDERS = [
    # Germs
    {"name": "germ that eats remains", "lives": "sunlit water", "size": 8e-7, "breathes": {AIR: 0.1}, "intake": 0.05},
    {"name": "germ of the deep water", "lives": "open water", "size": 6e-7, "breathes": {AIR: 0.05}, "intake": 0.1},
    {"name": "germ of the vents", "lives": "vents", "size": 1e-6, "breathes": {"hydrogen + oxygen": 0.05, "hydrogen + sulphate": 0.03}, "intake": 0.05},
    {"name": "germ of the rock", "lives": "rock", "size": 8e-7, "breathes": {"hydrogen + sulphate": 0.03}, "intake": 0.05},
    {"name": "germ of the soil", "lives": "land", "size": 1e-6, "breathes": {AIR: 0.1}, "intake": 0.05, "skin": 0.01},
    # What lives on light
    {"name": "drifting green cell", "lives": "sunlit water", "size": 2e-6, "light": 0.12, "intake": 0.05},
    {"name": "sea ribbon", "lives": "sunlit water", "size": 0.1, "cell": 1e-5, "long": 20, "light": 0.15, "intake": 0.08, "folds": 0.25, "frame": 0.01},
    {"name": "ground cushion", "lives": "land", "size": 0.01, "cell": 1e-5, "light": 0.12, "intake": 0.05, "folds": 0.1, "skin": 0.02, "frame": 0.01, "rest": 0.01},
    {"name": "tall branching stem", "lives": "land", "size": 1.5, "cell": 1.5e-5, "long": 15, "light": 0.12, "intake": 0.05, "folds": 0.2, "skin": 0.02, "frame": 0.2, "rest": 0.01},
    {"name": "mountain cushion", "lives": "high ground", "size": 0.03, "cell": 1e-5, "light": 0.12, "intake": 0.05, "folds": 0.1, "skin": 0.03, "frame": 0.01, "rest": 0.02},
    # Swimmers and things with arms
    {"name": "swimming cell", "lives": "sunlit water", "size": 1.2e-5, "breathes": {AIR: 0.15}, "mouth": 0.1, "swimmer": 2e-4, "intake": 0.03},
    {"name": "small rower", "lives": "sunlit water", "size": 1e-3, "cell": 4e-6, "long": 3, "breathes": {AIR: 0.15}, "mouth": 0.1, "swimmer": 0.01, "sensor": 0.01, "intake": 0.005, "folds": 0.02,
     "limbs": [fins(10, 1.5, 0.02)]},
    {"name": "finned swimmer", "lives": "sunlit water", "size": 0.12, "long": 4, "breathes": {AIR: 0.14}, "mouth": 0.09, "swimmer": 0.2, "sensor": 0.02, "intake": 0.01, "folds": 0.03, "frame": 0.02, "limbs": [fins(4, 0.8, 0.03)]},
    {"name": "many-armed hunter", "lives": "sunlit water", "size": 0.25, "long": 1.5, "breathes": {AIR: 0.13}, "mouth": 0.08, "swimmer": 0.12, "sensor": 0.02, "intake": 0.01, "folds": 0.05, "limbs": [arms(8, 4, 0.08)]},
    {"name": "great swimmer", "lives": "sunlit water", "size": 1.8, "long": 5, "breathes": {AIR: 0.12}, "mouth": 0.1, "swimmer": 0.7, "sensor": 0.005, "intake": 0.01, "folds": 0.1, "frame": 0.03, "limbs": [fins(4, 0.7, 0.04)]},
    {"name": "arms of the deep", "lives": "open water", "size": 0.05, "long": 1.5, "breathes": {AIR: 0.1}, "mouth": 0.02, "swimmer": 0.03, "sensor": 0.005, "intake": 0.01, "folds": 0.05, "limbs": [arms(12, 6, 0.03)]},
    # Walkers and fliers
    {"name": "six-legged grazer", "lives": "land", "size": 4e-3, "cell": 4e-6, "long": 3, "breathes": {AIR: 0.15}, "mouth": 0.09, "swimmer": 5e-3, "intake": 0.005, "folds": 0.06, "skin": 0.02, "limbs": [legs(6, 2, 0.06)]},
    {"name": "small flier", "lives": "land", "size": 3e-3, "cell": 4e-6, "long": 3, "breathes": {AIR: 0.15}, "mouth": 0.09, "swimmer": 0.02, "intake": 0.005, "folds": 0.06, "skin": 0.02, "wings": 0.01, "limbs": [legs(6, 1.5, 0.03)]},
    {"name": "many-legged crawler", "lives": "land", "size": 0.02, "long": 12, "breathes": {AIR: 0.14}, "mouth": 0.08, "swimmer": 5e-3, "sensor": 0.01, "intake": 0.005, "folds": 0.06, "skin": 0.02, "limbs": [legs(40, 1, 0.08)]},
    {"name": "four-legged walker", "lives": "land", "size": 0.4, "long": 3, "breathes": {AIR: 0.13}, "mouth": 0.09, "swimmer": 0.03, "sensor": 0.01, "intake": 0.005, "folds": 0.07, "skin": 0.015, "frame": 0.03, "limbs": [legs(4, 2, 0.12)]},
    {"name": "large flier", "lives": "land", "size": 0.12, "long": 2.5, "breathes": {AIR: 0.14}, "mouth": 0.09, "swimmer": 0.2, "sensor": 0.02, "intake": 0.005, "folds": 0.07, "skin": 0.015, "frame": 0.02, "wings": 0.025,
     "limbs": [legs(2, 1.5, 0.03)]},
    {"name": "great walker", "lives": "land", "size": 1.4, "long": 2.5, "breathes": {AIR: 0.12}, "mouth": 0.08, "swimmer": 0.03, "sensor": 0.01, "intake": 0.005, "folds": 0.08, "skin": 0.01, "frame": 0.06, "limbs": [legs(4, 1.5, 0.15)]},
    {"name": "two-legged hunter", "lives": "land", "size": 0.35, "long": 2.5, "breathes": {AIR: 0.13}, "mouth": 0.1, "swimmer": 0.04, "sensor": 0.02, "intake": 0.005, "folds": 0.05, "skin": 0.015, "frame": 0.03,
     "limbs": [legs(2, 2.5, 0.1), arms(2, 1.5, 0.03)]},
]


class Unfit(ValueError):
    """A founder that cannot be read."""


def genome(creature, temperature):
    """The genome of a creature written as above, at home at this temperature (K)."""
    unknown = set(creature) - {"name", "lives", "size", "cell", "long", "breathes", "light", "limbs"} - set(PLAIN)
    if unknown:
        raise Unfit(f"{creature.get('name', 'a founder')}: unknown setting '{unknown.pop()}'; the parts are {', '.join(PLAIN)}")
    size = float(creature.get("size", 1e-6))
    radius = float(creature.get("cell", min(size / 2, 5e-6)))
    glue = 3 * math.log2(max(1.0, size / 2 / radius))
    if glue > MOST_DOUBLINGS:
        raise Unfit(f"{creature.get('name', 'a founder')}: {size:g} m needs larger cells than {radius:g} m")
    parts = []
    for way, amount in (creature.get("breathes") or {}).items():
        try:
            gives, takes = (NAMES.index(x.strip()) for x in way.split("+"))
            parts.append({"kind": "reaction", "donor": next(i for i, d in enumerate(DONORS) if d[0] == gives),
                          "acceptor": next(i for i, a in enumerate(ACCEPTORS) if a[0] == takes), "amount": float(amount)})
        except (ValueError, StopIteration):
            raise Unfit(f"'{way}' is not a way to breathe; write donor + acceptor, such as '{AIR}'") from None
    if creature.get("light"):
        parts.append({"kind": "light", "donor": next(i for i, d in enumerate(DONORS) if d[0] == WATER), "stages": 2, "amount": float(creature["light"])})
    parts += [{"kind": kind, "amount": float(creature[kind])} for kind in KINDS if kind in PLAIN and creature.get(kind)]
    if glue:
        parts.append({"kind": "glue", "amount": glue})
    if glue > 9 and not creature.get("roles"):              # bodies as we know them; give a little of it to make a loose colony
        parts.append({"kind": "roles", "amount": 0.03})
    for limb in creature.get("limbs") or []:
        parts.append({"kind": "limb", **{k: (int if k == "count" else float)(limb[k]) for k in ("count", "long", "flat", "stiff", "amount")}})
    luck = random.Random(f"lock of {creature.get('name', '')}")          # strangers to each other, as far as viruses go
    return {"radius": radius, "suits": temperature, "long": min(LONGEST, float(creature.get("long", 1.0))), "make": 0.0,
            "lock": [luck.gauss(0, 1.5), luck.gauss(0, 1.5)], "parts": parts}
