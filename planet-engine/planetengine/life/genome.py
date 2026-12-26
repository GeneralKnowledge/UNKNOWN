"""Genomes: lists of parts, each with numbers. What a body can do is worked out from its parts.

Parts:
  reaction  moves electrons from a donor to an acceptor; amount
  light     pigments that lift electrons from a donor with light, in one stage or two in a row; amount
  intake    pulls chemicals in from thin water; amount
  mouth     swallows other organisms; amount
  swimmer   moves; speed in m/s
  sensor    finds food and danger further away; amount
  armour    resists being swallowed; amount
  glue      keeps cells together after division; doublings of cell number
  roles     cells of one body do different work: some feed it, some move it, some breed; amount. Without it cells that stay together are a
            colony of equals: safer from small mouths and harder to wash away, but with no gut, no channels and no use for limbs
  folds     branching surfaces and the channels behind them, so that a body can feed all its cells; amount
  frame     stiff tissue that carries weight; amount
  skin      a seal against drying out and harsh light; amount
  rest      shuts the body down when the light stays away, and starts it again; amount
  wings     broad surfaces that carry a body on air; amount
  guard     finds and fights what gets inside: an immune system; amount
  limb      a set of equal limbs. amount is their share of the body, count how many, long their length in body radii, flat how
            blade-like and stiff how rigid they are, both from 0 to 1. Nothing says what they are for: stiff struts carry a
            body over land, flat blades push water, soft ones reach and hold
Its `lock` is what viruses have to recognise, see strains.py.
Three numbers belong to the whole creature: the radius of its cells, the temperature its proteins suit, and how many
times longer than wide it is. And every tree of life has its own `make`, fixed at its origin: the handedness of its molecules and
which building blocks it uses. Those who are made differently digest each other badly.
"""

import math

from .chemicals import ACCEPTORS, DONORS, NAMES, WATER

KINDS = ("reaction", "intake", "mouth", "swimmer", "sensor", "armour", "glue", "light", "folds", "frame", "skin", "rest", "wings", "guard", "roles", "limb")
START_AMOUNT = {"reaction": 0.05, "intake": 0.02, "mouth": 0.05, "swimmer": 3e-6,
                "sensor": 0.02, "armour": 0.05, "glue": 1.0, "light": 0.05, "folds": 0.02, "frame": 0.02, "skin": 0.01, "rest": 0.01, "wings": 0.01, "guard": 0.01, "roles": 0.003, "limb": 0.01}
MAX_REACTIONS = 3
MAX_LIGHT = 2
SMALLEST_CELL = 1.5e-7  # m, room for the machinery of life
MAX_PARTS = 20
MOST_LIMBS = 40         # in one set
LONGEST_LIMB = 12.0     # body radii
FASTEST = 50.0          # body lengths a second; small plankton manage 10 to 100 (PMC3565800)
MOST_DOUBLINGS = 57.0   # of cells in one body: 1e17, as many as a blue whale has
LONGEST = 30.0          # times longer than wide


def random_first(rng, temperature):
    """A first cell: one random reaction and a crude way of taking things in. Most cannot live."""
    made = {"radius": 10 ** rng.uniform(-6.6, -5.8), "suits": temperature + rng.uniform(-15, 15), "long": 1.0,
            "parts": [{"kind": "reaction", "donor": rng.randrange(len(DONORS)),
                       "acceptor": rng.randrange(len(ACCEPTORS)), "amount": 0.05},
                      {"kind": "intake", "amount": 0.02}]}
    return made | {"make": rng.randrange(2) + 0.9 * rng.random(), "lock": [rng.gauss(0, 1.5), rng.gauss(0, 1.5)]}


def mutate(genome, rng):
    """A changed copy, and whether its plan of parts changed; None if it could not live at all.

    Populations are so large that cells with two or three changes at once always exist somewhere.
    """
    child = genome
    for _ in range(rng.choice((1, 1, 1, 2, 2, 3))):
        child = _change(child, rng)
    if sum(part["kind"] == "reaction" for part in child["parts"]) > MAX_REACTIONS:
        return child, None
    if sum(part["kind"] == "light" for part in child["parts"]) > MAX_LIGHT:
        return child, None
    return child, plan(child) != plan(genome)


def _change(genome, rng):
    child = {"radius": genome["radius"], "suits": genome["suits"], "long": genome.get("long", 1.0), "make": genome.get("make", 0.0),
             "lock": genome.get("lock", [0.0, 0.0]),
             "parts": [dict(part) for part in genome["parts"]]}
    parts, roll = child["parts"], rng.random()
    if roll < 0.70 or not parts:
        for _ in range(rng.choice((1, 1, 2, 3))):
            pick = rng.randrange(len(parts) + 4)
            if pick == 0:
                child["radius"] = max(SMALLEST_CELL, genome["radius"] * math.exp(rng.gauss(0, 0.35)))
            elif pick == 1:
                child["suits"] += rng.gauss(0, 5)
            elif pick == 2:
                child["long"] = min(LONGEST, max(1.0, child["long"] * math.exp(rng.gauss(0, 0.35))))
            elif pick == 3:
                child["lock"] = [x + rng.gauss(0, 0.3) for x in child["lock"]]
            elif parts[pick - 4]["kind"] == "limb" and rng.random() < 0.7:
                _reshape(parts[pick - 4], rng)
            else:
                parts[pick - 4]["amount"] *= math.exp(rng.gauss(0, 0.35))
        child["parts"] = [part for part in parts if part["amount"] > (1e-7 if part["kind"] == "swimmer" else 1e-3)]
        return child
    if roll < 0.80 and len(parts) < MAX_PARTS:  # a new part appears, crude at first
        kind = rng.choice(KINDS)
        part = {"kind": kind, "amount": START_AMOUNT[kind] * math.exp(rng.gauss(0, 0.5))}
        if kind == "reaction":
            part.update(donor=rng.randrange(len(DONORS)), acceptor=rng.randrange(len(ACCEPTORS)))
        if kind == "light":
            part.update(donor=rng.randrange(len(DONORS)), stages=1)
        if kind == "limb":
            part.update(count=rng.randint(1, 8), long=rng.uniform(0.3, 1.5), flat=rng.random(), stiff=rng.random())
        parts.append(part)
    elif roll < 0.85 and len(parts) < MAX_PARTS:  # a part is copied and drifts
        part = dict(rng.choice(parts))
        part["amount"] *= math.exp(rng.gauss(0, 0.35))
        parts.append(part)
    elif roll < 0.95:  # a part is lost
        parts.pop(rng.randrange(len(parts)))
    else:  # a reaction is rewired
        reactions = [part for part in parts if part["kind"] in ("reaction", "light")]
        if reactions:
            part = rng.choice(reactions)
            if rng.random() < 0.5:
                part["donor"] = rng.randrange(len(DONORS))
                if part["kind"] == "light" and rng.random() < 0.2:      # both at once is rare, but cells are many
                    part["stages"] = 3 - part["stages"]
            elif part["kind"] == "light":
                part["stages"] = 3 - part["stages"]
            else:
                part["acceptor"] = rng.randrange(len(ACCEPTORS))
    return child


def _reshape(limb, rng):
    """One number of a set of limbs changes. Limbs are often doubled or halved in number, as body segments are."""
    which = rng.randrange(4)
    if which == 0:
        count = limb["count"]
        limb["count"] = min(MOST_LIMBS, max(1, rng.choice((count - 1, count + 1, count - 2, count + 2, count * 2, count // 2))))
    elif which == 1:
        limb["long"] = min(LONGEST_LIMB, max(0.1, limb["long"] * math.exp(rng.gauss(0, 0.35))))
    else:
        name = "flat" if which == 2 else "stiff"
        limb[name] = min(1.0, max(0.0, limb[name] + rng.gauss(0, 0.25)))


def limbs(genome):
    """What the limbs amount to together: struts, blades and arms, each a share of the body, with their lengths in body radii."""
    out = {"legs": 0.0, "leg": 0.0, "feet": 0.0, "blades": 0.0, "grip": 0.0, "arm": 0.0, "limbs": 0.0}
    for part in genome["parts"]:
        if part["kind"] != "limb":
            continue
        amount, strut = part["amount"], part["stiff"] * (1 - part["flat"])
        soft = (1 - part["stiff"]) * (1 - part["flat"]) * part["count"] / (part["count"] + 1) / (1 + part["long"] / 3)     # one arm holds half as well as many, a long thin one weakly
        out["limbs"] += amount
        out["legs"] += amount * strut
        out["leg"] += amount * strut * part["long"]
        out["feet"] += part["count"] * (strut > 0.25)
        out["blades"] += amount * part["flat"]
        out["grip"] += amount * soft
        out["arm"] += amount * soft * part["long"]
    out["leg"] /= out["legs"] or 1.0
    out["arm"] /= out["grip"] or 1.0
    return out


def plan(genome):
    """The kinds of parts present, ignoring numbers. A change here makes a new species."""
    return tuple(sorted({(part["kind"], part.get("donor", -1), part.get("acceptor", part.get("stages", -1)))
                         for part in genome["parts"]}))


def total(genome, kind):
    return sum(part["amount"] for part in genome["parts"] if part["kind"] == kind)


def body(genome):
    """Measurements that follow from the parts."""
    cells, long = 2 ** min(MOST_DOUBLINGS, total(genome, "glue")), genome.get("long", 1.0)
    return {"cells": cells, "body_radius": genome["radius"] * cells ** (1 / 3),
            "intake": total(genome, "intake"), "mouth": total(genome, "mouth"),
            "speed": 1 / (1 / max(1e-12, total(genome, "swimmer")) + 1 / (FASTEST * 2 * genome["radius"] * cells ** (1 / 3) * long)), "sensor": total(genome, "sensor"),
            "armour": total(genome, "armour"), "glue": total(genome, "glue"), "folds": total(genome, "folds"),
            "frame": total(genome, "frame"), "skin": total(genome, "skin"), "rest": total(genome, "rest"), "wings": total(genome, "wings"), "guard": total(genome, "guard"), "roles": total(genome, "roles"), "long": long} | limbs(genome)


def donor_name(donor):
    used = DONORS[donor][0]
    return "water" if used == WATER else NAMES[used]


def light_text(donor):
    return f"sunlight, with electrons from {donor_name(donor)}"


def reaction_text(donor, acceptor):
    return f"{donor_name(donor)} with {NAMES[ACCEPTORS[acceptor][0]]}"
