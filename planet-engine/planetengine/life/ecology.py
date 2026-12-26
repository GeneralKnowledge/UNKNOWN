"""Who lives where, and how many: the energy budget of every lineage in every habitat.

Growth is energy taken in, less the cost of staying alive, less deaths. Nothing here scores fitness.
Living things settle within thousands of years, far below the step length, so by the end of most steps every
surviving lineage just replaces itself and every chemical's supply meets its use.

Biomass is counted in mol of carbon, energy in kJ, time in years.
"""

import math

import numpy as np
from numba import njit

from .chemicals import (ACCEPTORS, CARBON_DIOXIDE, CARBON_PER_PHOSPHORUS, COUNT, DONORS, HYDROGEN, IRON, METHANE, ORGANIC,
                        OXYGEN, PHOSPHATE, SULPHATE, SULPHIDE)
from .genome import MAX_LIGHT, MAX_REACTIONS, body

FARADAY = 96.485                # kJ per volt per mol of electrons
GAS = 8.314e-3                  # kJ/mol/K
CARBON_DENSITY = 1.2e4          # mol of carbon per m3 of cell
DIFFUSION = 1e-9 * 3.156e7      # m2/yr
TOP_SPEED_OF_REACTIONS = 2e4    # mol electrons per mol carbon per year for each unit of amount, 298 K
SLOWER = 0.11                   # how the pace of life falls with the number of cells. At rest protozoa use 7.5 W/kg, insects 2.9,
                                # sea animals without a spine 1.3, fish and reptiles 0.36 (Makarieva et al. 2008, 25 C)
EATS_SLOWER = 0.07              # the same for the most it can eat: a tenth of its own carbon a day in sheep, a twentieth in elephants, about
                                # a third in insects. What burns the food does not slow down: a millilitre of mitochondria uses
                                # 3 to 5 mL of oxygen a minute in mice and cattle alike (Hoppeler and Weibel)
TISSUE = 100.0 * 2630.0         # kJ per mol of carbon per year that each unit of gut and nerve costs, used or not. The first number
                                # is W/kg before the slowing; a body with 0.15 of both then rests at 2 W/kg if insect-sized and at
                                # 0.7 if fish-sized, within the measured rates
ORGANS = 1000.0                 # cells it takes to have such organs; single cells swallow without them. Order of magnitude
TOP_SPEED_OF_EATING = 1e4      # mol eaten per mol of eater per year for each unit of mouth. A single cell with 0.1 of mouth eats
                                # twice its weight a day; flagellates that grow 0.7 to 2 a day need 2 to 5 (PMC9303649, table 2)
SAVED = 0.4                     # share of reaction energy a cell can keep
LEAST_USEFUL = 1.5              # kJ per mol of electrons, below this nothing can be stored
BUILD_FROM_CO2 = 300.0          # kJ per mol of carbon
BUILD_FROM_FOOD = 40.0
FEWER_DEATHS = 0.6              # deaths fall with the radius of a body, counted in cells, to this power: from 12 a year for cells in the
                                # sun to one or two in a hundred for trees and large animals
CARRIED_OFF = 0.08              # of the deaths among cells in water, the share that spares no size: carried out of the light, sunk or
                                # washed ashore. About one a year in lit water, as for floating seaweed. Order of magnitude
AGAINST = 0.05                  # m/s of swimming that halves this, the pace of slow currents. Assumed
OUTSIDE = 1e-3                  # m/s at which half of a body's folds must lie inside it, where light does not reach. Assumed
DEATH = 0.05                    # per year, the pace at which populations are taken to settle
DRAG = 4.5 * 1.8e-3 / 0.01      # Stokes drag at 1% efficiency; W per molC = DRAG v^2 / (R^2 density)
SECONDS = 3.156e7
TOUGH = 40.0                    # how much a stiff frame spoils a plant as food, for each unit. Assumed, like armour
GAPE = 3.0                      # food this many times narrower than the eater goes down half the time
FLEES = 20.0                    # as fast as its hunter and with keen senses, food gets away 20 times for each time it is caught. Assumed
SLIPS = 500.0                   # food this many times narrower than the eater slips through it half the time. Assumed
SIEVE = 10.0                    # times finer the food that folded gills hold back in water, at most, as in whale sharks. Assumed
PIECES = 6                      # sizes of food that each species offers: the young and the grown, or leaves and stems
YOUNG = 30.0                    # times narrower than the grown body that the young of an animal set out. Assumed
DRIFT = 5e-7                    # m/s, stirring of the water that brings cells together without swimming
HIDDEN = 0.2                    # share of new growth out of reach of eaters, in cracks too narrow for them
DIVIDES = 0.005                 # amount of roles at which half of the work in a body is divided. Assumed
ROGUE = 0.3                     # share by which cells that turn against a large, divided body raise its deaths when nothing
                                # finds them. Assumed; in people cancers cause about one death in six
POLICED = 0.02                  # amount of guard that halves this
CATCHING = 0.1                  # how sharply an infection takes hold, in new infections for each old one
GONE = 1.0                      # mol of carbon on the whole planet; fewer counts as extinct
# Populations are let change this many times slower than they could. They end in the same balance, without the boom and
# bust on the way that no step of a million years could follow.
PATIENCE = 0.003
MOST_STEPS = 40                 # within one call of `solve`
TRACE = 1e-7                     # of all matter that life turns over in a step: a chemical with less than this going through it may be a little off.
                                 # Without this a few mol of sulphur, back and forth, could hold up a whole sea
DOOMED = -6.0                   # logarithm of an amount that counts as nothing
ELECTRONS = np.array([2.0, 0.0, 8.0, 0.0, 8.0, 4.0, -4.0, 0.0, 1.0])     # each chemical can give (or, below zero, take)
NOTHING = -46.0                 # the same for mol/m3 of a chemical
FROM_THE_DEAD = next(i for i, row in enumerate(DONORS) if row[0] == ORGANIC)      # feeding on dead matter
OPEN = 0                        # index of the open water among the habitats
LIFT = 0.9                      # volts one stage of pigments can raise an electron and still hold on to it
NEEDED = 0.45                   # volts below zero where an electron can turn CO2 into living matter
PHOTON_KEPT = LIFT * FARADAY * SAVED    # kJ kept per mol of light when it is used for energy only
BUILD_WITH_LIGHT = 150.0        # kJ per mol of carbon once the electrons have been lifted, 3 ATP
HALF_BRIGHT = 20.0              # W/m2 at which pigments run at half speed
PHOTON = 220.0                  # kJ per mol of visible light
METHANE_BURNS = 1.8368, -1.2448, 100.0  # Claire et al. (2006), Catling et al. (2007): 1/(1e12 mol)/yr against 1e12 mol
SULPHIDE_BURNS, IRON_BURNS = 1e3, 1e4   # m3/mol/yr in water with oxygen; both fast, so the numbers hardly matter

SHEAR = 0.1                     # per second, how fast turbulent water slides past itself in the sea
SPREAD_IN_WATER = 1e-9          # m2/s, the same diffusion in seconds
THINNEST = 0.05                 # amount of folds that brings a body's exchange halfway to that of its single cells
IN_AIR = 100.0                  # gases reach a body in air at least this much faster than one in water
WALL = 8e-9                     # m, thickness of a membrane with a thin wall
JELLY, STIFF = 100.0, 2e6       # Pa, weight per area that soft tissue bears, and tissue full of frame squared
DRYING, BURNING = 50.0, 100.0   # per year, deaths of bare cells in dry air and in raw ultraviolet. Assumed
SEAL = 0.003                    # amount of skin that halves both
FUEL = 20.0                     # kJ per mol of carbon that a body can lay by in the light, a fifth of its weight in sugar or fat
FALLING_ASLEEP = 0.03           # years it takes to shut down and start again; shorter nights cannot be slept through this way
RESTFUL = 0.02                  # amount of `rest` that shuts down half of a body
OTHER_HAND = 0.2                # share of a stranger's body that an eater can use when its molecules are mirror images. Assumed
OTHER_BLOCKS = 0.6              # the same when only some building blocks differ. Assumed
WALKS = 1.09, -0.316            # J to carry 1 kg over 1 m, as a share of its weight, and how that falls with mass (Taylor et al. 1982)
FLIES = 0.37, -0.31             # the same on wings (Tucker 1973, Schmidt-Nielsen 1972: about a third of walking)
LIGHTEST = 1e-6                 # kg; below this the two laws are not measured, and held where they are
CREEPS = 19.0                   # times the cost of walking for its mass is what a slug pays to crawl, 904 J/kg/m (Denny 1980)
CREEPING = 0.1                  # body lengths a second, about the best for a body without legs. Assumed
STRIDE = 90.0, -0.77            # J/kg/m on legs 1 cm long, and how that falls with their length: ants to elephants (Pontzer 2007)
ENOUGH = 0.02                   # share of the body in limbs that does half of what limbs can do. Assumed
STRUT = 2e5                     # Pa, averaged over the leg, that it bears when a tenth of the load bends it. An elephant comes to 1e5
STEADY = 6                      # feet that stand safely at every moment; fewer need balance, so senses
BARE, FINNED = 0.5, 1.0         # share of muscle's work that pushes water without and with fins or an eel's shape. Assumed
HOLDS = 2.0                     # arms let an eater take food this much larger, besides what its mouth allows. Assumed
MUSCLE = 0.06                   # what limbs cost to keep, against gut and nerve (about 0.6 against 10 W/kg in people)
WIDTH = 27                      # numbers kept for each species
GLUE = 0.003                    # share of the body that holds it together, for each doubling of cells: a seventh of a large animal. Assumed
FILM = 2e-4                     # m; smaller bodies move in the water that clings to the ground
HEAVIEST_BIRD = 15.0            # kg, about the most that still flies by beating its wings on Earth
BIRD_AIR, BIRD_GRAVITY = 1.2, 9.82      # what those birds fly in
SPAN = 0.02                     # amount of wings that gives a bird's area for its mass, 0.2 m2 for 1 kg
AIR_DRAG = 1.8e-5               # Pa s
SMALLEST_FLIER = 7e-5          # m, half as wide as fairy wasps, the smallest insects
MUSCLE_AND_WING = 1000.0        # cells it takes to have both. Order of magnitude
PRACTICE = 1e-3                 # share of its time in the air below which a body keeps no strength for it. Assumed
TAKES_OFF = 0.1                 # share of its hunters without wings that a flier still falls prey to. Assumed
GASES = np.array([HYDROGEN, METHANE, OXYGEN, CARBON_DIOXIDE])

_DONOR = np.array(DONORS, dtype=np.float64)
_ACCEPTOR = np.array(ACCEPTORS, dtype=np.float64)


def arrays(genomes):
    """Pack genomes into the arrays the solver works on."""
    count = len(genomes)
    pairs = np.full((count, MAX_REACTIONS, 2), -1, dtype=np.int64)
    amounts = np.zeros((count, MAX_REACTIONS))
    traits = np.zeros((count, WIDTH))
    lights = np.zeros((count, MAX_LIGHT, 3))     # donor, stages, amount
    for i, genome in enumerate(genomes):
        slot = lit = 0
        for part in genome["parts"]:
            if part["kind"] == "reaction":
                pairs[i, slot] = part["donor"], part["acceptor"]
                amounts[i, slot] = part["amount"]
                slot += 1
            elif part["kind"] == "light":
                lights[i, lit] = part["donor"], part["stages"], part["amount"]
                lit += 1
        b = body(genome)
        traits[i] = (genome["radius"], genome["suits"], b["body_radius"], b["intake"], b["mouth"],
                     b["speed"], b["sensor"], b["armour"], b["glue"],
                     amounts[i].sum() + lights[i, :, 2].sum(), b["folds"], b["frame"], b["skin"], b["long"],
                     b["cells"] ** -SLOWER, b["rest"], genome.get("make", 0.0), b["wings"],
                     b["legs"], b["leg"] * b["body_radius"], b["feet"], b["blades"], b["grip"], b["arm"], b["limbs"], b["guard"], b["roles"])
    return pairs, amounts, traits, lights


@njit(cache=True)
def warmth(temperature, suits):
    """Speed of chemistry: warmer is faster, but proteins fail away from the temperature they suit."""
    fit = math.exp(-((temperature - suits) / 15.0) ** 2)
    return fit * math.exp(50.0 / GAS * (1 / 298.0 - 1 / max(suits, 200.0)))


@njit(cache=True)
def volts(row, oxidised_is_left, stock, temperature):
    """Potential of one row of the tables at these concentrations (mol/m3)."""
    used, left = int(row[0]), int(row[1])
    a = max(stock[used], 1e-12) * 1e-3 if used >= 0 else 1.0
    b = max(stock[left], 1e-12) * 1e-3 if left >= 0 else 1.0
    if used == 0:
        a /= 7.8e-4    # dissolved hydrogen to pressure in bar
    if used == OXYGEN:
        a /= 1.3e-3    # the same for oxygen
    if left == OXYGEN:
        b /= 1.3e-3
    ratio = b / a if oxidised_is_left else a / b
    return row[3] + GAS * temperature / (row[2] * FARADAY) * math.log(ratio)


@njit(cache=True)
def energy(donor, acceptor, stock, temperature, _DONOR, _ACCEPTOR):
    """kJ released per mol of electrons moved, at these concentrations (mol/m3)."""
    return FARADAY * (volts(_ACCEPTOR[acceptor], False, stock, temperature)
                      - volts(_DONOR[donor], True, stock, temperature))


@njit(cache=True)
def least(a, b):
    """The smaller of two, with the corner rounded off: a cell short of two things grows slower than on either alone."""
    if a <= 0 or b <= 0:
        return min(a, b)
    low, high = min(a, b), max(a, b)
    return low / (1 + (low / high) ** 4) ** 0.25


@njit(cache=True)
def rust(stock, volume, room, air_scale, net):
    """What oxygen destroys without help from life."""
    oxygen = stock[OXYGEN]
    for c in (HYDROGEN, METHANE, SULPHIDE, IRON):
        if c == SULPHIDE:
            speed, need = SULPHIDE_BURNS * oxygen * volume, 2.0
        elif c == IRON:
            speed, need = IRON_BURNS * oxygen * volume, 0.25
        elif air_scale > 0:
            amount = oxygen * air_scale
            speed = METHANE_BURNS[0] * max(amount, METHANE_BURNS[2]) ** METHANE_BURNS[1] * amount * room[c]
            need = 2.0 if c == METHANE else 0.5
        else:
            continue
        gone = speed * stock[c]
        net[c] -= gone
        net[OXYGEN] -= need * gone
        if c == METHANE:
            net[CARBON_DIOXIDE] += gone
        elif c == SULPHIDE:
            net[SULPHATE] += gone


@njit(cache=True)
def divided(traits, i):
    """How far the cells of a body share out the work, from 0 for a single cell or a colony of equals to 1."""
    return 1 / (1 + (DIVIDES / max(1e-9, traits[i, 26])) ** 2) if traits[i, 2] > traits[i, 0] else 0.0


@njit(cache=True)
def aloft(traits, i, weight, thick):
    """How well a body flies, from 0 to 1, and how fast it must go to stay up (m/s).

    The power that flight needs for each kg grows with gravity^1.5 and falls with the root of air density and wing area;
    with size it grows as mass^1/6, while what muscle gives falls as mass^-1/6. Tied to the heaviest birds. A flier also
    needs room for muscles and wings, and must move enough to spend some of its time in the air."""
    wings = traits[i, 17]
    if wings <= 0 or thick <= 0:
        return 0.0, 0.0
    mass = 4189.0 * traits[i, 2] ** 3
    strain = (mass / HEAVIEST_BIRD) ** (1 / 3) * (weight / BIRD_GRAVITY) ** 1.5 * math.sqrt(BIRD_AIR / thick * SPAN / wings)
    pace = math.sqrt(2 * weight * mass ** (1 / 3) / (thick * 0.6 * 0.2 * wings / SPAN))
    able = 1 / (1 + strain**8) / (1 + (SMALLEST_FLIER / traits[i, 2]) ** 8) / (1 + (MUSCLE_AND_WING * (traits[i, 0] / traits[i, 2]) ** 3) ** 2)
    able *= divided(traits, i)
    often = traits[i, 5] / pace
    return able * often / (often + PRACTICE), pace


@njit(cache=True)
def drop(traits, i, weight, thick):
    """m/s at which a body falls through air: slowed by stickiness if small, by the air it pushes aside if large."""
    big = traits[i, 2]
    slow = 0.222 * big * big * weight * 1000.0 / AIR_DRAG
    fast = math.sqrt(5.3 * big * weight * 1000.0 / thick)
    return slow * fast / (slow + fast)


@njit(cache=True)
def stride(traits, i, weight):
    """How a body gets about on land: its speed (m/s), and J to carry 1 kg over 1 m.

    Without legs it creeps. Legs must be stiff and thick enough for what they carry; long ones are cheaper and faster."""
    big, speed = traits[i, 2], traits[i, 5]
    legs, leg, feet = traits[i, 18], traits[i, 19], traits[i, 20]
    mass = max(LIGHTEST, 4189.0 * big**3)
    creep = CREEPS * weight * WALKS[0] * mass ** WALKS[1]
    top = CREEPING * 2 * big
    if legs <= 0 or leg <= 0:
        return speed * top / (speed + top + 1e-30), creep
    # The more legs share a given amount of tissue, and the longer they are, the thinner they get and the easier they bend.
    bends = 100.0 * weight * math.sqrt(max(1.0, feet) / (4.189 * big**3)) * leg**2.5 / legs**1.5
    able = legs / (legs + ENOUGH) / (1 + (bends / STRUT) ** 4) / (1 + ORGANS * (traits[i, 0] / big) ** 3) * divided(traits, i)
    able /= 1 + 0.25 * max(0.0, STEADY - feet) / (1 + traits[i, 6] / 0.01)
    walk = STRIDE[0] * (100 * leg) ** STRIDE[1] * weight / 9.82
    top += 2 * able * math.sqrt(weight * leg)           # twice the speed at which walking turns to running
    return speed * top / (speed + top + 1e-30), creep ** (1 - able) * walk**able


@njit(cache=True)
def upkeep(traits, i, thrift, weight, thick=0.0, falls=0.0):
    """kJ per mol of carbon per year to stay alive, and the share of the cell taken by extra machinery."""
    r, _, big, intake, mouth, speed, sensor, armour, glue, engines, folds, frame, skin, long, slow, rest, _, wings, _, _, _, blades, _, _, limbs, guard, roles = traits[i]
    machinery = engines + intake + mouth + sensor + armour + GLUE * glue + folds + frame + skin + rest + wings + limbs + guard + roles
    # The genome and its readers take the same room in any cell. Membrane and wall take room with the surface, which a long
    # shape has more of; in a body only the outer cells feel that shape.
    fixed = (1.0e-7 / r) ** 3 + 3 * WALL / r * (1 + (long ** (1 / 3) - 1) * r / big)
    if weight > 2.0:            # out of water: W per kg is a share of the weight times the speed
        mass = max(LIGHTEST, 4189.0 * big**3)
        flies, pace = aloft(traits, i, weight, thick)
        film = 1 / (1 + (big / FILM) ** 4)
        walks, ground = stride(traits, i, weight)
        air = weight * FLIES[0] * mass ** FLIES[1]
        move = ((1 - flies) * walks * ground + flies * speed * air) * 1000.0 / CARBON_DENSITY * (1 - film)
        move += film * DRAG * speed * speed / (big * big * CARBON_DENSITY) * long ** (1 / 3)
        if falls > 0:           # nothing to rest on: what flies does so all the time
            move += flies * max(0.0, pace - speed) * air * 1000.0 / CARBON_DENSITY
    else:                       # sticky water for the small, heavy water for the large
        move = DRAG * speed * speed / (big * big * CARBON_DENSITY) * long ** (1 / 3)
        eel, fins = 1 - 1 / long, blades / (blades + ENOUGH)
        pushes = 0.25 * (BARE + (FINNED - BARE) * max(eel, fins))
        clumsy = 1 + 5 * (limbs - blades)               # what trails in the water slows it
        move += 0.5 * 1000.0 * 0.4 * speed**3 * 0.75 / (big * CARBON_DENSITY) / pushes * clumsy * long ** (-2 / 3)
    height = big * long ** (2 / 3) * 1000.0 * weight / (JELLY + STIFF * frame * frame)      # against what it can bear
    # What it takes just not to die falls with the fourth root of the number of cells (Kleiber).
    idle = thrift * (r / big) ** 0.75 * (1 + 3 * machinery + fixed + height**4)
    return idle + slow * (TISSUE * (mouth + sensor + guard + MUSCLE * (limbs + wings)) / (1 + ORGANS * (r / big) ** 3)) + move * SECONDS / 1e3, machinery + fixed


@njit(cache=True)
def in_the_dark(rest, cost, spells):
    """Share of the time that a species sleeps, and share that it goes hungry for want of light.

    A body lives on what it has laid by for as long as that lasts, and after that on its own substance. Cells of a
    kind that can shut down do so when the dark lasts longer than shutting down takes."""
    asleep, hungry, depth = 0.0, 0.0, rest / (rest + RESTFUL)
    lasts = FUEL / max(cost, 1e-9)
    for q in range(len(spells)):
        share, length = spells[q]
        asleep += depth * share * length / (length + FALLING_ASLEEP)
        hungry += share * length / (length + lasts)
    asleep = min(asleep, 0.99)
    return asleep, min(1.0, hungry) * (1 - depth)


@njit(cache=True)
def harm(traits, i, dry, glare):
    """Deaths per year from air and raw sunlight."""
    big, skin = traits[i, 2], traits[i, 12]
    return (dry * DRYING / (1 + big / 0.01) + glare * BURNING / (1 + big / 1e-4)) / (1 + skin / SEAL)


@njit(cache=True)
def stretch(long):
    """How much faster diffusion reaches a body `long` times longer than wide than a ball of the same size (a spheroid)."""
    if long < 1.01:
        return 1.0
    root = math.sqrt(long * long - 1)
    return root / (long ** (1 / 3) * math.log(long + root))


@njit(cache=True)
def exchange_of(traits, i):
    """m3 of water a year that each mol of carbon can empty: diffusion, helped by motion, shape and folds."""
    r, big, intake, speed, folds, long = traits[i, 0], traits[i, 2], traits[i, 3], traits[i, 5], traits[i, 10] * divided(traits, i), traits[i, 13]
    branched = 0.9 * folds / (folds + THINNEST)         # between the whole body (0) and every cell on its own (1)
    scale = big ** (1 - branched) * r**branched
    swept = 0.4 * ((speed + SHEAR * big) * big / SPREAD_IN_WATER) ** (1 / 3)
    return 3 * DIFFUSION * (1 + swept) / (scale * scale * CARBON_DENSITY) * intake / (intake + 0.02) * stretch(long)


@njit(cache=True)
def shade_of(traits, i):
    """m2 of light that each mol of carbon can catch: the shadow of the body, or of its finest branches if it holds them out.

    What moves about has to fold its gills and lungs inside, where light does not reach."""
    r, big, folds, speed = traits[i, 0], traits[i, 2], traits[i, 10], traits[i, 5]
    branched = 0.9 * folds / (folds + THINNEST) / (1 + speed / OUTSIDE)
    return 0.75 / (big ** (1 - branched) * r**branched * CARBON_DENSITY) * traits[i, 13] ** (1 / 3)


@njit(cache=True)
def _piece(traits, j, k):
    """Radius of the k-th size of food that a species offers. Its growth is shared evenly among them.

    An animal has to grow up, so it passes through every size from its young to the full body. A plant or a mat is
    grazed bit by bit, from its finest branches to the whole; the finer it branches, the smaller the bits."""
    big, cell = traits[j, 2], traits[j, 0]
    if traits[j, 4] <= 0:
        branched = 0.9 * traits[j, 10] / (traits[j, 10] + THINNEST)
        least_ = big ** (1 - branched) * cell**branched
    else:
        least_ = min(big, max(cell, big / YOUNG))
    return least_ * (big / least_) ** (k / (PIECES - 1))


@njit(cache=True)
def _bite(traits, j, big, piece, faster, slips):
    """How easily a piece of j is swallowed once met: it must fit; armour resists; and what sees the eater coming flees, the better
    the `faster` it is than the eater."""
    fits = 1.0 / (1 + (GAPE * piece / big) ** 8) / (1 + (big / (slips * piece)) ** 4)
    return fits / ((1 + 40 * traits[j, 7] + TOUGH * traits[j, 11] * (traits[j, 4] <= 0)) * (1 + FLEES * traits[j, 6] / (traits[j, 6] + ENOUGH) * faster))


@njit(cache=True)
def facts_of(pairs, traits, temperature, volume, death, dry, glare, weight, thrift, spells, _DONOR, thick=0.0, falls=0.0):
    """All that depends on the genomes and the place but not on how much there is of anything, worked out once.

    Per species: cost of living, room left in the cell, exchange with the water, speed of its chemistry, share lost each
    year, most that it can swallow (carbon per carbon per year), share of the time awake, share hungry in the dark, height (m),
    and the area it can hold up to the light (m2 per mol of carbon). And for each pair and size of food, the share of it that an eater meets for each mol of eater.
    """
    L = len(traits)
    facts, bites, flight = np.zeros((L, 10)), np.zeros((L, L, PIECES)), np.zeros(L)
    moves = traits[:, 5].copy()
    if thick > 0:
        for i in range(L):
            flies, _ = aloft(traits, i, weight, thick)
            flight[i] = flies
    for i in range(L):
        big, mouth, speed, sensor, slow = traits[i, 2], traits[i, 4], traits[i, 5], traits[i, 6], traits[i, 14]
        cost, taken = upkeep(traits, i, thrift, weight, thick, falls)
        lost = death * (traits[i, 0] / big) ** FEWER_DEATHS + harm(traits, i, dry, glare)
        lost *= 1 + ROGUE * divided(traits, i) * traits[i, 8] / 57.0 / (1 + traits[i, 25] / POLICED)
        if weight <= 2.0:
            lost += CARRIED_OFF * death / (1 + speed / AGAINST)
        if falls > 0:
            lost += (1 - flight[i]) * drop(traits, i, weight, thick) * SECONDS / falls
            _, pace = aloft(traits, i, weight, thick)
            speed = max(speed, flight[i] * pace)
        elif weight > 2.0 and big > FILM:
            walks, _ = stride(traits, i, weight)
            speed = flight[i] * speed + (1 - flight[i]) * walks
        moves[i] = speed
        free = max(0.0, 1.0 - taken)
        speedup = warmth(temperature, traits[i, 1])
        asleep, hungry = in_the_dark(traits[i, 15], cost, spells)
        awake = 1 - asleep
        facts[i] = np.array([cost * awake, free, exchange_of(traits, i) * awake, speedup, lost * awake,
                             TOP_SPEED_OF_EATING * mouth * speedup * slow ** (EATS_SLOWER / SLOWER) * free * awake, awake, hungry, big * traits[i, 13] ** (2 / 3), shade_of(traits, i)])
        burns = False
        for k in range(pairs.shape[1]):
            if pairs[i, k, 0] >= 0 and int(_DONOR[pairs[i, k, 0], 0]) == ORGANIC:
                burns = True
        if mouth <= 0 or not burns:
            continue
        shares = divided(traits, i)
        grip = shares * traits[i, 22] / (traits[i, 22] + ENOUGH) / (1 + ORGANS * (traits[i, 0] / big) ** 3)
        sweep = 0.75 * ((speed + DRIFT) * SECONDS) / (big * CARBON_DENSITY) * (1 + 20 * sensor) * (1 + grip * traits[i, 23])
        for j in range(i):              # those that cannot swallow come first, then the smaller ones
            use = 1.0
            if traits[j, 16] != traits[i, 16]:
                use = OTHER_BLOCKS if int(traits[j, 16]) == int(traits[i, 16]) else OTHER_HAND
            use *= 1 - (1 - TAKES_OFF) * flight[j] * (1 - flight[i])
            slips = SLIPS * (1 + SIEVE * traits[i, 10] / (traits[i, 10] + THINNEST) * (weight <= 2.0))
            gape = (traits[i, 0] + shares * (big - traits[i, 0])) * traits[i, 13] ** (-1 / 3) * (1 + HOLDS * grip)         # a mouth is as wide as its body, but in a colony every cell eats for itself
            for k in range(PIECES):
                bites[i, j, k] = use * _bite(traits, j, gape, _piece(traits, j, k), moves[j] / (speed + DRIFT), slips) * sweep / volume / PIECES
    return facts, bites


@njit(cache=True)
def _hunger(biomass, facts, bites):
    """How much of each lineage is wanted in all, and by whom (mol of carbon per year, eater by food).

    Food met = water swept; food that is big, armoured or good at fleeing spoils the catch.
    """
    L = len(biomass)
    appetite, wanted = np.zeros((L, L, PIECES)), np.zeros((L, PIECES))
    for i in range(L):
        if facts[i, 5] <= 0 or biomass[i] <= 0:
            continue
        met = 0.0
        for j in range(i):
            if biomass[j] > 0:
                for k in range(PIECES):
                    met += bites[i, j, k] * biomass[j]
        if met > 0:
            each = facts[i, 5] / (facts[i, 5] + met) * biomass[i]
            for j in range(i):
                for k in range(PIECES):
                    if bites[i, j, k] > 0:
                        appetite[i, j, k] = bites[i, j, k] * biomass[j] * each
                        wanted[j, k] += appetite[i, j, k]
    return wanted, appetite


@njit(cache=True)
def rates(biomass, stock, pairs, amounts, lights, facts, bites, temperature, volume, room, light, lit_area, sinking,
          air_scale, dry, growth, net, fed, hunted, _DONOR, _ACCEPTOR, grip, kills):
    """How fast everything in one habitat changes, as things stand. Species must come smallest first.

    Fills growth (per year), net (mol/yr that life and rust add to each chemical), and the energy each species gets
    from each reaction, from light and from swallowing others. Returns the dead matter that sinks out, mol/yr.
    `grip` and `kills` are what viruses and parasites do, see strains.py.
    """
    L, K, t = len(biomass), pairs.shape[1], temperature
    net[:] = 0.0
    rain = 0.0
    eaten, share = np.zeros(L), np.ones((L, PIECES))
    wanted, appetite = _hunger(biomass, facts, bites)
    shines = np.zeros(L)
    if light > 0:
        # Pigments shade each other: with more of them than light, each gets its share. On land the tallest come first.
        bright = light / (light + HALF_BRIGHT)
        arriving = light * lit_area * SECONDS / 1e3 / PHOTON
        asked, shaded = np.zeros(L), np.ones(L)
        for i in range(L):
            pigment = (lights[i, 0, 2] + lights[i, 1, 2]) * facts[i, 1] * TOP_SPEED_OF_REACTIONS * facts[i, 3] * bright
            caught = facts[i, 9] * light * SECONDS / 1e3 / PHOTON       # no more than falls on it
            shaded[i] = caught / (caught + pigment)
            asked[i] = biomass[i] * pigment * shaded[i]
        if dry > 0:
            done = np.zeros(L)
            for _ in range(L):
                i, tall = 0, -1.0
                for j in range(L):
                    if done[j] == 0.0 and facts[j, 8] > tall:
                        i, tall = j, facts[j, 8]
                done[i] = 1.0
                part = arriving / (arriving + asked[i] + 1e-30)
                shines[i] = bright * shaded[i] * part
                arriving -= asked[i] * part
        else:
            shines[:] = bright * shaded * (arriving / (arriving + asked.sum()))
    near = stock.copy()             # what is there to be taken in: in air, gases come faster
    if dry > 0:
        near[GASES] *= IN_AIR
    # What each pair of donor and acceptor releases now, and how fast it runs so close to balance.
    D, A = len(_DONOR), len(_ACCEPTOR)
    gives, takes = np.zeros(D), np.zeros(A)
    for d in range(D):
        gives[d] = volts(_DONOR[d], True, stock, t)
    for a in range(A):
        takes[a] = volts(_ACCEPTOR[a], False, stock, t)
    gain_of, drive_of = np.zeros((D, A)), np.full((D, A), -1.0)
    # Smallest first: by the time an eater's turn comes, what its food has grown is known, and nobody can be eaten
    # faster than it grows.
    for i in range(L):
        b = biomass[i]
        cost, free, reach, speedup, lost, _, awake, hungry, _, spread = facts[i]
        shine = shines[i]
        power, food, best, burn = 0.0, 0.0, 0.0, 0.0
        drawn, breathed = np.zeros(K), np.zeros(K)     # how much each reaction counts for building, for burning prey
        for k in range(K):
            d, a = pairs[i, k, 0], pairs[i, k, 1]
            fed[i, k] = 0.0
            if d < 0:
                continue
            if int(_DONOR[d, 0]) < 0:       # nothing takes electrons from water without light
                continue
            if drive_of[d, a] < 0:
                release = FARADAY * (takes[a] - gives[d]) - LEAST_USEFUL
                if release < -30.0:             # so far below break-even that nothing measurable runs
                    drive_of[d, a] = 0.0
                else:                           # no sharp corner at zero
                    release = 0.4 * math.log1p(math.exp(min(release, 50.0) / 0.4)) + max(0.0, release - 50.0)
                    gain_of[d, a] = release * SAVED
                    drive_of[d, a] = -math.expm1(-release)   # reactions slow down as they near balance
            gained, drive = gain_of[d, a], drive_of[d, a]
            if drive == 0.0:
                continue
            top = amounts[i, k] * free * TOP_SPEED_OF_REACTIONS * speedup * drive * awake
            cd, ca = int(_DONOR[d, 0]), int(_ACCEPTOR[a, 0])
            supply = drive * reach * least(near[cd] * _DONOR[d, 2], near[ca] * _ACCEPTOR[a, 2])
            rate = top * supply / (top + supply + 1e-30)  # electrons per molC per year
            if cd == ORGANIC:           # the same reaction can burn swallowed food, if the acceptor lasts
                breath = reach * near[ca] * _ACCEPTOR[a, 2]
                breathed[k] = drive * top * breath / (top + breath + 1e-30)
                best += gained * breathed[k]
                burn += breathed[k]
            n = rate * b
            net[cd] -= n / _DONOR[d, 2]
            net[ca] -= n / _ACCEPTOR[a, 2]
            if _DONOR[d, 1] >= 0:
                net[int(_DONOR[d, 1])] += n / _DONOR[d, 2]
            if _ACCEPTOR[a, 1] >= 0:
                net[int(_ACCEPTOR[a, 1])] += n / _ACCEPTOR[a, 2]
            power += rate * gained
            fed[i, k] = rate * gained
            if cd != ORGANIC:
                drawn[k] = (gained * rate) ** 2
            else:
                food += rate / _DONOR[d, 2]
                net[PHOSPHATE] += n / _DONOR[d, 2] / CARBON_PER_PHOSPHORUS

        if hungry > 0 and lights[i, 0, 2] > 0:         # in long darkness, what lives on light burns itself to stay alive
            lost += hungry * max(0.0, cost - power) / BUILD_FROM_FOOD

        best = best / burn if burn > 0 else 0.0
        photons = 0.0
        for k in range(lights.shape[1]):
            fed[i, K + k] = 0.0
            if shine > 0:
                photons += lights[i, k, 2] * free * TOP_SPEED_OF_REACTIONS * speedup * shine

        catch = 0.0
        if best > 0 and b > 0:
            for j in range(i):
                for k in range(PIECES):
                    if appetite[i, j, k] > 0:
                        piece = appetite[i, j, k] * share[j, k]
                        catch += piece / b
                        eaten[j] += piece

        # What is swallowed is partly burned, with this lineage's own reactions, partly built in.
        gain = 0.0
        # Light first pays for staying alive, as far as the chemistry does not.
        spent_light = min(photons, max(0.0, cost - power) / PHOTON_KEPT)
        left = max(0.0, power - cost) if photons * PHOTON_KEPT >= cost - power else power - cost + photons * PHOTON_KEPT
        if catch > 0:
            worth = 4 * best
            burned = min(catch, burn / 4, max(0.0, (catch * BUILD_FROM_FOOD - left) / (worth + BUILD_FROM_FOOD)))
            gain = max(0.0, min(catch - burned, (left + burned * worth) / BUILD_FROM_FOOD))
            left += burned * worth - gain * BUILD_FROM_FOOD
            left = 0.0 if abs(left) < 1e-9 * cost else left     # nothing left is nothing, not a rounding error
            hunted[i] = burned * worth
            n = 4 * burned * b
            for k in range(K):
                if breathed[k] > 0:
                    a = pairs[i, k, 1]
                    net[int(_ACCEPTOR[a, 0])] -= n * breathed[k] / burn / _ACCEPTOR[a, 2]
                    if _ACCEPTOR[a, 1] >= 0:
                        net[int(_ACCEPTOR[a, 1])] += n * breathed[k] / burn / _ACCEPTOR[a, 2]
            net[CARBON_DIOXIDE] += burned * b
            net[PHOSPHATE] += burned * b / CARBON_PER_PHOSPHORUS
            net[ORGANIC] += (catch - burned - gain) * b
        else:
            hunted[i] = 0.0
        phosphate = reach * near[PHOSPHATE] * CARBON_PER_PHOSPHORUS    # carbon it can build with what it finds
        fresh = 0.0
        for k in range(lights.shape[1]):
            if photons <= spent_light or lights[i, k, 2] <= 0:
                break
            d, stages = int(lights[i, k, 0]), lights[i, k, 1]
            short = gives[d] + NEEDED - stages * LIFT
            if short > 0.2:
                continue                       # the light cannot lift electrons that far
            each = 4 * stages + BUILD_WITH_LIGHT / PHOTON_KEPT
            mine = (photons - spent_light) * lights[i, k, 2] / lights[i, k:, 2].sum() / (1 + math.exp(short / 0.01))
            cd = int(_DONOR[d, 0])
            made = least(least(mine / each, max(0.0, phosphate - fresh)), reach * near[CARBON_DIOXIDE])
            if cd >= 0:
                limit = reach * near[cd] * _DONOR[d, 2] / 4
                made = made * limit / (made + limit + 1e-30)
                net[cd] -= made * 4 / _DONOR[d, 2] * b
                if cd == ORGANIC:           # its phosphate is set free
                    net[PHOSPHATE] += made * 4 / _DONOR[d, 2] * b / CARBON_PER_PHOSPHORUS
            if _DONOR[d, 1] >= 0:
                net[int(_DONOR[d, 1])] += made * 4 / _DONOR[d, 2] * b
            net[CARBON_DIOXIDE] -= made * b
            fresh += made
            spent_light += made * each
            fed[i, K + k] = made * each * PHOTON_KEPT
        if spent_light > 0 and lights[i, 0, 2] > 0:
            fed[i, K] += min(photons, max(0.0, cost - power) / PHOTON_KEPT) * PHOTON_KEPT
        gain += fresh
        if left > 0 or food > 0 and photons > spent_light:
            if food > 0:                       # builds from dead matter it takes in, with any light left over
                extra = max(0.0, photons - spent_light) * PHOTON_KEPT
                made = least((left + extra) / BUILD_FROM_FOOD, food)
                helped = max(0.0, made * BUILD_FROM_FOOD - left)
                fed[i, K] += helped
                left += helped
                net[ORGANIC] -= made * b
                gain += made
                left -= made * BUILD_FROM_FOOD
            if left > 0 and drawn.sum() > 0:    # builds from CO2, spending electrons from what it lives on
                room_left, total = max(0.0, phosphate - fresh), drawn.sum()
                for k in range(K):
                    if drawn[k] <= 0:
                        continue
                    d = pairs[i, k, 0]
                    cd, part, per_carbon = int(_DONOR[d, 0]), drawn[k] / total, 4 / _DONOR[d, 2]
                    # Building cannot outrun the intake of the electron donor or of phosphate, nor take electrons from
                    # where they no longer flow.
                    made = drive_of[d, pairs[i, k, 1]] * least(least(left / BUILD_FROM_CO2 * part, reach * near[cd] / per_carbon), room_left * part)
                    fresh += made
                    net[cd] -= made * per_carbon * b
                    if _DONOR[d, 1] >= 0:
                        net[int(_DONOR[d, 1])] += made * per_carbon * b
                    net[CARBON_DIOXIDE] -= made * b
                    gain += made
            left = 0.0
        net[PHOSPHATE] -= fresh * b / CARBON_PER_PHOSPHORUS
        shrink = left / BUILD_FROM_FOOD         # starving cells burn themselves
        growth[i] = gain + shrink - lost
        for k in range(PIECES):
            if wanted[i, k] > 0:
                share[i, k] = least(1.0, (1 - HIDDEN) * gain * b / PIECES / wanted[i, k])
        net[ORGANIC] += gain * b       # in balance, as much dies as is built; the eaten part comes off below
        rain += sinking * gain * b
    for i in range(L):
        if biomass[i] > 0:
            growth[i] -= eaten[i] / biomass[i]
            net[ORGANIC] -= eaten[i]
            rain -= sinking * eaten[i]
    for strain in range(kills.shape[1]):
        spread = 0.0                # new infections for each old one, if nobody had it yet
        for i in range(L):
            spread += biomass[i] * grip[i, strain]
        over = (spread - 1) / CATCHING
        over = CATCHING * (over if over > 30 else math.log1p(math.exp(over)))
        for i in range(L):
            growth[i] -= kills[i, strain] * over / (1 + over)
    rust(stock, volume, room, air_scale, net)
    return max(0.0, rain)


@njit(cache=True)
def _factor(a, order):
    """Split a matrix for `_back`, in place (Gauss elimination with row swaps)."""
    n = len(a)
    for k in range(n):
        p = k
        for i in range(k + 1, n):
            if abs(a[i, k]) > abs(a[p, k]):
                p = i
        order[k] = p
        if p != k:
            for j in range(n):
                a[k, j], a[p, j] = a[p, j], a[k, j]
        if a[k, k] == 0.0:
            a[k, k] = 1e-30
        for i in range(k + 1, n):
            if a[i, k] != 0.0:
                a[i, k] /= a[k, k]
                for j in range(k + 1, n):
                    a[i, j] -= a[i, k] * a[k, j]


@njit(cache=True)
def _back(a, order, x):
    """Solve with the split matrix; `x` goes in as the right-hand side and comes out as the answer."""
    n = len(a)
    for k in range(n):
        p = order[k]
        if p != k:
            x[k], x[p] = x[p], x[k]
    for k in range(n):
        for i in range(k + 1, n):
            x[i] -= a[i, k] * x[k]
    for k in range(n - 1, -1, -1):
        for j in range(k + 1, n):
            x[k] -= a[k, j] * x[j]
        x[k] /= a[k, k]


@njit(cache=True)
def _miss(here, old, f, m, tau, P, A, G, F, E, temperature, volume, room, light, lit_area, sinking, air_scale, dry, inflow, loss,
          leaves, growth, net, fed, hunted, _DONOR, _ACCEPTOR, grip, kill):
    """How far one place is from being the end of a step of `tau` years that began at `old`, written to `f`. All amounts are logarithms;
    `leaves` is the m3 of water a year that it trades away. Returns the dead matter that sinks."""
    b, s = np.exp(here[:m]), np.exp(here[m:])
    fall = rates(b, s, P, A, G, F, E, temperature, volume, room, light, lit_area, sinking, air_scale, dry, growth, net, fed, hunted, _DONOR, _ACCEPTOR, grip, kill)
    for q in range(m):
        f[q] = here[q] - old[q] - tau * PATIENCE * growth[q]
    for c in range(COUNT):
        f[m + c] = room[c] * (s[c] - math.exp(old[m + c])) - tau * (inflow[c] + net[c] - loss[c] * room[c] * s[c]) + tau * leaves * s[c]
        if c == ORGANIC:
            f[m + c] += tau * fall
        if c == PHOSPHATE and light > 0:       # in the lit layer living things hold much of it
            f[m + c] += (b.sum() - np.exp(old[:m]).sum()) / CARBON_PER_PHOSPHORUS
    return fall


@njit(cache=True)
def _of_place(mine, first, bites, grips):
    """Who eats whom, and who catches what, among those that live in one place. Rows of `bites` run through every place in turn."""
    m = len(mine)
    E, grip = np.zeros((m, m, PIECES)), np.zeros((m, grips.shape[1]))
    for q in range(m):
        for v in range(m):
            for k in range(PIECES):
                E[q, v, k] = bites[first + mine[q], mine[v], k]
        for strain in range(grips.shape[1]):
            grip[q, strain] = grips[mine[q], strain]
    return E, grip


@njit(cache=True)
def solve(biomass, stock, pairs, amounts, traits, lights, temperature, volume, room, exchange, inflow, loss, light, lit_area,
          sinking, buried, death, air_scale, dry, glare, weight, spells, thick, falls, thrift, dt, grips, kills, _DONOR, _ACCEPTOR):
    """Carry life and water chemistry through `dt` years together. Changes biomass (habitat by species) and stock
    (habitat by chemical, mol/m3).

    Days matter in a sunlit sea and a step can last a million years, so this takes implicit steps of growing length:
    each looks for the state at its end that agrees with the rates there (backward Euler, Newton's method, all
    amounts as logarithms). Whatever the rates give off they took from somewhere, so no matter is lost.
    Returns growth, energy from each reaction, energy from prey, sinking dead matter (the mean over `dt`, since a bloom
    may last a thousand years and a step a million), the number of steps, how many years were followed, the mean stock
    over those, what is still to be handed to the open water, and what each place handed to it besides the exchange (mol).
    """
    H, L = biomass.shape
    K = pairs.shape[1] + lights.shape[1]
    done, tau, steps = 0.0, dt, 0
    grown, fed_out, hunted_out = np.zeros((H, L)), np.zeros((H, L, K)), np.zeros((H, L))
    owed, handed = np.zeros(COUNT), np.zeros((H, COUNT))
    rain, rained, usual = np.zeros(H), np.zeros(H), np.zeros((H, COUNT))
    n = L + COUNT
    mark, marked, fallen, held_then, handed_then = stock.copy(), 0.0, np.zeros(H), np.zeros((H, COUNT)), np.zeros((H, COUNT))
    leaves = exchange.copy()
    leaves[OPEN] = exchange.sum() - exchange[OPEN]
    facts, bites = np.zeros((H, L, 10)), np.zeros((H * L, L, PIECES))       # every place in turn
    for h in range(H):
        facts[h], met = facts_of(pairs, traits, temperature[h], volume[h], death[h], dry[h], glare[h], weight[h], thrift, spells[h], _DONOR, thick[h], falls[h])
        for i in range(L):
            for j in range(i):
                for k in range(PIECES):
                    bites[h * L + i, j, k] = met[i, j, k]
    while done < dt and steps < MOST_STEPS:
        steps += 1
        tau = min(tau, dt - done)
        who = np.zeros((H, L), dtype=np.int64)
        count = np.zeros(H, dtype=np.int64)
        for h in range(H):
            for i in range(L):
                if biomass[h, i] > 0:
                    who[h, count[h]] = i
                    count[h] += 1
        old = np.zeros((H, n))
        for h in range(H):
            for m in range(count[h]):
                old[h, m] = math.log(biomass[h, who[h, m]])
            for c in range(COUNT):
                old[h, count[h] + c] = math.log(max(stock[h, c], 1e-20))
        now = old.copy()
        for h in range(H):              # what starts from nothing needs a first guess: what would arrive if nobody took it
            for c in range(COUNT):
                fresh = tau * inflow[h, c] / (1 + tau * (loss[h, c] + exchange[h] / room[h, c])) / room[h, c]
                if stock[h, c] < min(1e-13, 1e-6 * fresh):
                    now[h, count[h] + c] = math.log(0.01 * fresh)
        # Nothing can hold more than there was and what came. (One electron carrier can become up to eight others.)
        plenty = 0.0
        for h in range(H):
            for m in range(count[h]):
                plenty += biomass[h, who[h, m]]
            for c in range(COUNT):
                plenty += room[h, c] * stock[h, c] + tau * inflow[h, c]
        good, rounds, leash, last = False, 0, 3.0, 1e300
        sizes, steep, slope, rain_slope, level = np.ones((H, COUNT)), np.zeros((H, COUNT)), np.zeros((H, n, n)), np.zeros((H, n)), np.zeros((H, n))
        stale, passes = False, np.zeros(H)
        for turn in range(60):
            # How far off this guess is. The slopes cost thirty times as much to find, so they are kept while they still lead there fast.
            wrong = np.zeros((H, n))
            for h in range(H):
                m = count[h]
                mine = who[h, :m]
                P, A, G, F, kill = pairs[mine], amounts[mine], lights[mine], facts[h][mine], kills[mine]
                E, grip = _of_place(mine, h * L, bites, grips[h])
                growth, net, fed, hunted = np.zeros(m), np.zeros(COUNT), np.zeros((m, K)), np.zeros(m)
                f = np.zeros(m + COUNT)
                rain[h] = _miss(now[h, :m + COUNT], old[h, :m + COUNT], f, m, tau, P, A, G, F, E, temperature[h], volume[h], room[h], light[h], lit_area[h], sinking[h],
                                air_scale[h], dry[h], inflow[h], loss[h], leaves[h], growth, net, fed, hunted, _DONOR, _ACCEPTOR, grip, kill)
                wrong[h, :m + COUNT] = f
                level[h, :m + COUNT] = f
                passes[h] = 0.0
                for c in range(COUNT):
                    passes[h] += tau * abs(net[c])
                for q in range(m):
                    grown[h, mine[q]] = growth[q]
                    fed_out[h, mine[q]] = fed[q]
                    hunted_out[h, mine[q]] = hunted[q]
            # What each place sends to the open water.
            mo = count[OPEN]
            for h in range(H):
                if h == OPEN:
                    continue
                for c in range(COUNT):
                    wrong[OPEN, mo + c] -= tau * exchange[h] * math.exp(now[h, count[h] + c])
                    wrong[h, count[h] + c] -= tau * exchange[h] * math.exp(now[OPEN, mo + c])
                wrong[OPEN, mo + ORGANIC] -= tau * rain[h] * (1 - buried[h])
            # First with the slopes of the round before, if there are any; new ones only if those did not bring it much closer.
            for again in range(2):
                if again == 1 or turn == 0:
                    stale = False
                    rounds += 1
                    for h in range(H):
                        m = count[h]
                        mine = who[h, :m]
                        P, A, G, F, kill = pairs[mine], amounts[mine], lights[mine], facts[h][mine], kills[mine]
                        E, grip = _of_place(mine, h * L, bites, grips[h])
                        growth, net, fed, hunted = np.zeros(m), np.zeros(COUNT), np.zeros((m, K)), np.zeros(m)
                        for v in range(m + COUNT):
                            f, here = np.zeros(m + COUNT), now[h, :m + COUNT].copy()
                            here[v] += 1e-5
                            fall = _miss(here, old[h, :m + COUNT], f, m, tau, P, A, G, F, E, temperature[h], volume[h], room[h], light[h], lit_area[h], sinking[h],
                                         air_scale[h], dry[h], inflow[h], loss[h], leaves[h], growth, net, fed, hunted, _DONOR, _ACCEPTOR, grip, kill)
                            for q in range(m + COUNT):
                                slope[h, q, v] = (f[q] - level[h, q]) / 1e-5
                            rain_slope[h, v] = (fall - rain[h]) / 1e-5
                        for c in range(COUNT):
                            steep[h, c] = abs(slope[h, m + c, m + c])
                # How far off, compared with what is there and what passes through.
                off = 0.0
                for h in range(H):
                    m = count[h]
                    for q in range(m):
                        if now[h, q] <= DOOMED and wrong[h, q] > 0:      # dying out, and as good as gone
                            wrong[h, q] = 0.0
                        off = max(off, 1e-3 * abs(wrong[h, q]) / (1 + tau * PATIENCE * death[h]))   # numbers may be a little off, matter not
                    for c in range(COUNT):
                        if now[h, m + c] <= NOTHING and wrong[h, m + c] > 0:
                            wrong[h, m + c] = 0.0
                        size = max(room[h, c] * math.exp(now[h, m + c]), steep[h, c], 1e-8 * room[h, c], TRACE * passes[h])
                        off = max(off, abs(wrong[h, m + c]) / size)
                if off < 1e-5 or turn == 0 or again == 1 or stale and off < 0.1 * last or not stale and off < 0.03 * last:
                    break
            if rounds > 8 and off > 0.3 or rounds > 11 and off > 0.01:          # hopeless, a shorter step will do better
                break
            if off < 1e-5 or rounds >= 13 and off < 1e-4:
                good = True                 # unless the numbers ran away together, and are close only next to their own size
                for h in range(H):
                    for c in range(COUNT):
                        if room[h, c] * math.exp(now[h, count[h] + c]) > 10 * plenty:
                            good = False
                break
            if rounds >= 24:
                break
            for h in range(H):
                m = count[h]
                for c in range(COUNT):
                    if not stale:                          # one scale for all rows keeps the elimination steady
                        sizes[h, c] = max(room[h, c] * math.exp(now[h, m + c]), steep[h, c], 1e-8 * room[h, c], TRACE * passes[h])
                        for v in range(m + COUNT):
                            slope[h, m + c, v] /= sizes[h, c]
                    wrong[h, m + c] /= sizes[h, c]
            stale = True
            leash = min(3.0, 2.0 * leash) if off < 2 * last else max(0.05, 0.3 * leash)
            last = off
            # One Newton step. Places touch only the open water, so solve each on its own, then the open water.
            m, order = count[OPEN], np.zeros(n, dtype=np.int64)
            hub, right = slope[OPEN, :m + COUNT, :m + COUNT].copy(), wrong[OPEN, :m + COUNT].copy()
            answers, links = np.zeros((H, n)), np.zeros((H, COUNT, n))
            for h in range(H):
                if h == OPEN:
                    continue
                q = count[h] + COUNT
                split = slope[h, :q, :q].copy()
                _factor(split, order)
                answers[h, :q] = wrong[h, :q]
                _back(split, order, answers[h, :q])
                sends = np.zeros((COUNT, q))
                for c in range(COUNT):
                    sends[c, count[h] + c] = -tau * exchange[h] * math.exp(now[h, count[h] + c]) / sizes[OPEN, c]
                sends[ORGANIC] -= tau * (1 - buried[h]) * rain_slope[h, :q] / sizes[OPEN, ORGANIC]
                for c in range(COUNT):
                    links[h, c, count[h] + c] = -tau * exchange[h] * math.exp(now[OPEN, m + c]) / sizes[h, c]
                    if exchange[h] > 0:
                        _back(split, order, links[h, c, :q])
                    for k in range(COUNT):
                        hub[m + k, m + c] -= (sends[k] * links[h, c, :q]).sum()
                    right[m + c] -= (sends[c] * answers[h, :q]).sum()
            _factor(hub, order)
            _back(hub, order, right)
            for h in range(H):
                for q in range(count[h] + COUNT):
                    move = right[q] if h == OPEN else answers[h, q]
                    if h != OPEN:
                        for c in range(COUNT):
                            move -= links[h, c, q] * right[m + c]
                    if q < count[h]:                       # the doomed may drop all the way at once
                        step = -max(-leash, min(10 * leash, move))
                    else:                                  # uptake follows what is there: step in amounts, not logarithms
                        step = math.log(max(0.05, 1.0 - move))
                    now[h, q] = min(60.0, max(DOOMED if q < count[h] else NOTHING, now[h, q] + step))
        if not good:
            if tau <= 1e-7:             # never take a step that does not add up
                break
            tau *= 1e-3 if tau == dt else 0.1
            continue
        for h in range(H):
            m = count[h]
            for q in range(m):
                biomass[h, who[h, q]] = math.exp(now[h, q])
                if biomass[h, who[h, q]] < 0.01 * GONE:
                    biomass[h, who[h, q]] = 0.0
            for c in range(COUNT):
                amount = math.exp(now[h, m + c])
                usual[h, c] += amount * tau
                # What the flows really leave behind differs a little. A place that is flushed in days holds so little that
                # this remainder would drown it, so there it goes to the open water, which is where the flush went.
                rest = -wrong[h, m + c]
                if abs(rest) < 0.01 * amount * room[h, c]:
                    stock[h, c] = amount + rest / room[h, c]
                else:
                    stock[h, c] = amount
                    owed[c] += rest
                    handed[h, c] += rest
        if H > 1:
            for c in range(COUNT):
                if stock[OPEN, c] * room[OPEN, c] + owed[c] > 0:
                    stock[OPEN, c] += owed[c] / room[OPEN, c]
                    owed[c] = 0.0
        done += tau
        rained += rain * tau
        if steps <= MOST_STEPS // 2:
            mark, marked, fallen, held_then, handed_then = stock.copy(), done, rained.copy(), usual.copy(), handed.copy()
        tau *= 10.0 if rounds < 5 else 3.0
    if marked < done < dt:
        # Life that keeps swinging never lets the steps grow long. Then the second half of what was followed, when the
        # first upheaval is over, stands for the rest: carry its drift on, as far as nothing changes by more than half.
        span = done - marked
        reach = (dt - done) / span
        for h in range(H):
            for c in range(COUNT):
                drift = abs(stock[h, c] - mark[h, c])
                if drift > 0:
                    reach = min(reach, 0.5 * max(stock[h, c], 1e-7) / drift)
        # Nor may there be more phosphorus or more electrons than flow in: what swung up for a century would otherwise
        # become matter from nothing over a million years.
        for kind in range(2):
            rise, supply = 0.0, 0.0
            for h in range(H):
                for c in range(COUNT):
                    held = (1.0 if c == PHOSPHATE else 0.0) if kind == 0 else ELECTRONS[c]
                    rise += held * room[h, c] * (stock[h, c] - mark[h, c])
                    supply += max(0.0, held) * inflow[h, c]
            if rise > 0:
                reach = min(reach, supply * (dt - done) / rise)
        for h in range(H):
            for c in range(COUNT):
                stock[h, c] = max(0.5 * stock[h, c], stock[h, c] + reach * (stock[h, c] - mark[h, c]))
        done += reach * span
        rained += reach * (rained - fallen)
        handed += reach * (handed - handed_then)
        usual += reach * (usual - held_then)        # the same years stand for the flows as for the drift, or the two would not agree
    usual = usual / done if done > 0 else stock.copy()
    return grown, fed_out, hunted_out, rained / dt, steps, done, usual, owed, handed


def _columns(genomes, biomass, habitats):
    def column(name):
        return np.array([getattr(h, name) for h in habitats], dtype=np.float64)

    packed = arrays(genomes)
    order = np.lexsort((packed[2][:, 2], packed[2][:, 4] > 0))      # what cannot swallow first, then smallest first
    volume = column("volume")
    return (np.array(biomass, dtype=np.float64).reshape(len(habitats), len(genomes))[:, order],
            np.array([h.stock for h in habitats], dtype=np.float64), tuple(part[order] for part in packed),
            column("temperature"), volume, volume[:, None] + column("air"), column, order)


def _ill(ill, order, places, count):
    """What strains.grips worked out, in the order of the solver. Nothing if there are no strains."""
    if ill is None:
        return np.zeros((places, count, 0)), np.zeros((count, 0))
    return np.ascontiguousarray(ill[0][:, order]), np.ascontiguousarray(ill[1][order])


def settle(genomes, biomass, habitats, thrift, dt, ill=None):
    """Python side of `solve`. Returns (biomass, stock, growth, fed, hunted, rain, steps, share of dt followed)."""
    biomass, stock, packed, temperature, volume, room, column, order = _columns(genomes, biomass, habitats)
    H, L = biomass.shape
    grips, kills = _ill(ill, order, H, L)
    growth, fed, hunted, rain = np.zeros((H, L)), np.zeros((H, L, MAX_REACTIONS + MAX_LIGHT)), np.zeros((H, L)), np.zeros(H)
    # The open water and the lit layer above it are worked out together. Every other place meets the sea only through a
    # slow exchange and may have a quick rhythm of its own, so it goes first, by itself, with the sea as it was.
    alone = [h for h, place in enumerate(habitats) if h != OPEN and (place.joined or not place.light)]
    inflow, loss, exchange, steps, followed = column("inflow"), column("loss"), column("exchange"), 0, 1.0
    for part in [[h] for h in alone] + [[h for h in range(H) if h not in alone]]:
        some, water, sea = biomass[part], stock[part], stock[OPEN].copy()
        swap = exchange[part[0]] if part[0] != OPEN else 0.0
        found = solve(
            some, water, *packed, temperature[part], volume[part], room[part], np.zeros(1) if part[0] != OPEN else exchange[part],
            inflow[part] + swap * sea, loss[part] + swap / room[part],
            *(column(x)[part] for x in ("light", "lit_area", "sinking", "buried", "death", "air_scale", "dry", "glare", "weight", "spells", "thick", "falls")),
            thrift, float(dt), grips[part], kills, _DONOR, _ACCEPTOR)
        biomass[part], stock[part] = some, water
        growth[part], fed[part], hunted[part], rain[part] = found[:4]
        steps, followed = max(steps, found[4]), min(followed, found[5] / dt)
        if part[0] == OPEN:                                         # nothing flowed in the years that were not followed
            habitats[OPEN].followed = float(found[5] / dt)
            for k, h in enumerate(part):
                habitats[h].usual = [float(x) for x in found[6][k] * room[h]]
                if exchange[h] > 0:
                    habitats[h].sent = [float(x) for x in habitats[OPEN].followed * exchange[h] * (found[6][k] - found[6][0]) + found[8][k] / dt]
        if part[0] != OPEN:
            given = swap * (found[6][0] - sea) + found[7] / dt      # what the sea gets, or gives if below zero
            inflow[OPEN] += np.maximum(given, 0.0)
            # A share of what the sea holds, and no more than it can lose this way: if it held next to nothing at first and fills
            # up during the step, an unbounded share would take far more than was asked for.
            loss[OPEN] += np.minimum(np.maximum(-given, 0.0) / np.maximum(sea * room[OPEN], 1e-30), swap / room[OPEN] + 1 / dt)
            inflow[OPEN, ORGANIC] += rain[part[0]] * (1 - habitats[part[0]].buried)
    back = np.argsort(order)
    return biomass[:, back], stock, growth[:, back], fed[:, back], hunted[:, back], rain, steps, followed


def look(genomes, biomass, habitats, thrift, ill=None):
    """Growth of each species in each habitat as things stand, nothing moved."""
    biomass, stock, packed, temperature, volume, room, column, order = _columns(genomes, biomass, habitats)
    light, area, sinking, death, scale = (column(x) for x in ("light", "lit_area", "sinking", "death", "air_scale"))
    dry, glare, weight, spells, thick, falls = (column(x) for x in ("dry", "glare", "weight", "spells", "thick", "falls"))
    count = len(genomes)
    grips, kills = _ill(ill, order, len(habitats), count)
    growth = np.zeros((len(habitats), count))
    pairs, amounts, traits, lights = packed
    for h in range(len(habitats)):
        facts, bites = facts_of(pairs, traits, temperature[h], volume[h], death[h], dry[h], glare[h], weight[h], thrift, spells[h], _DONOR, thick[h], falls[h])
        rates(biomass[h], stock[h], pairs, amounts, lights, facts, bites, temperature[h], volume[h], room[h], light[h], area[h],
              sinking[h], scale[h], dry[h], growth[h], np.zeros(COUNT), np.zeros((count, MAX_REACTIONS + MAX_LIGHT)),
              np.zeros(count), _DONOR, _ACCEPTOR, grips[h], kills)
    return growth[:, np.argsort(order)]
