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
SAVED = 0.4                     # share of reaction energy a cell can keep
LEAST_USEFUL = 1.5              # kJ per mol of electrons, below this nothing can be stored
BUILD_FROM_CO2 = 300.0          # kJ per mol of carbon
BUILD_FROM_FOOD = 40.0
DEATH = 0.05                    # per year, the pace at which populations are taken to settle
DRAG = 4.5 * 1.8e-3 / 0.01      # Stokes drag at 1% efficiency; W per molC = DRAG v^2 / (R^2 density)
SECONDS = 3.156e7
GAPE = 3.0                      # food this many times narrower than the eater goes down half the time
DRIFT = 5e-7                    # m/s, stirring of the water that brings cells together without swimming
HIDDEN = 0.2                    # share of new growth out of reach of eaters, in cracks too narrow for them
GONE = 1.0                      # mol of carbon on the whole planet; fewer counts as extinct
# Populations are let change this many times slower than they could. They end in the same balance, without the boom and
# bust on the way that no step of a million years could follow.
PATIENCE = 0.003
MOST_STEPS = 40                 # within one call of `solve`
DOOMED = -6.0                   # logarithm of an amount that counts as nothing
NOTHING = -46.0                 # the same for mol/m3 of a chemical
OPEN = 0                        # index of the open water among the habitats
LIFT = 0.9                      # volts one stage of pigments can raise an electron and still hold on to it
NEEDED = 0.45                   # volts below zero where an electron can turn CO2 into living matter
PHOTON_KEPT = LIFT * FARADAY * SAVED    # kJ kept per mol of light when it is used for energy only
BUILD_WITH_LIGHT = 150.0        # kJ per mol of carbon once the electrons have been lifted, 3 ATP
HALF_BRIGHT = 20.0              # W/m2 at which pigments run at half speed
PHOTON = 220.0                  # kJ per mol of visible light
METHANE_BURNS = 1.8368, -1.2448, 100.0  # Claire et al. (2006), Catling et al. (2007): 1/(1e12 mol)/yr against 1e12 mol
SULPHIDE_BURNS, IRON_BURNS = 1e3, 1e4   # m3/mol/yr in water with oxygen; both fast, so the numbers hardly matter

_DONOR = np.array(DONORS, dtype=np.float64)
_ACCEPTOR = np.array(ACCEPTORS, dtype=np.float64)


def arrays(genomes):
    """Pack genomes into the arrays the solver works on."""
    count = len(genomes)
    pairs = np.full((count, MAX_REACTIONS, 2), -1, dtype=np.int64)
    amounts = np.zeros((count, MAX_REACTIONS))
    traits = np.zeros((count, 10))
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
                     amounts[i].sum() + lights[i, :, 2].sum())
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
    """The smaller of two, with the corner rounded off a little where they are close."""
    if a <= 0 or b <= 0:
        return min(a, b)
    low, high = min(a, b), max(a, b)
    return low / (1 + (low / high) ** 6) ** (1 / 6)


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
def upkeep(traits, i, thrift):
    """kJ per mol of carbon per year to stay alive, and the share of the cell taken by extra machinery."""
    r, _, big, intake, mouth, speed, sensor, armour, glue, engines = traits[i]
    machinery = engines + intake + mouth + sensor + armour + 0.01 * glue
    fixed = (1.0e-7 / r) ** 3   # the genome and its readers take the same room in any cell
    swim = DRAG * speed * speed / (big * big * CARBON_DENSITY) * SECONDS / 1e3
    return thrift * (1 + 3 * machinery + fixed) + swim, machinery + fixed


@njit(cache=True)
def _bite(traits, j, big):
    """How easily j is swallowed once met: it must fit; armour resists; senses and speed help it flee."""
    fits = 1.0 / (1 + (GAPE * traits[j, 2] / big) ** 4)
    return fits / ((1 + 40 * traits[j, 7]) * (1 + 10 * traits[j, 6] * traits[j, 5] / 1e-5))


@njit(cache=True)
def _hunger(biomass, volume, temperature, pairs, traits, thrift, _DONOR):
    """How much of each lineage is wanted in all, and by whom (mol of carbon per year, eater by food).

    Food met = water swept; food that is big, armoured or good at fleeing spoils the catch.
    """
    L = len(biomass)
    appetite = np.zeros((L, L))
    wanted = np.zeros(L)
    for i in range(L):
        _, suits, big, _, mouth, speed, sensor, _, _, _ = traits[i]
        if mouth <= 0 or biomass[i] <= 0:
            continue
        burns = False
        for k in range(pairs.shape[1]):
            if pairs[i, k, 0] >= 0 and int(_DONOR[pairs[i, k, 0], 0]) == ORGANIC:
                burns = True
        if not burns:
            continue
        sweep = 0.75 * ((speed + DRIFT) * SECONDS) / (big * CARBON_DENSITY) * (1 + 20 * sensor)
        met = 0.0
        for j in range(L):
            if j != i and traits[j, 2] < big:
                appetite[i, j] = _bite(traits, j, big) * sweep * biomass[j] / volume
                met += appetite[i, j]
        free = max(0.0, 1.0 - upkeep(traits, i, thrift)[1])
        capacity = 50.0 * mouth * warmth(temperature, suits) * free   # swallowed carbon per carbon per year
        if met > 0:
            for j in range(L):
                appetite[i, j] *= capacity / (capacity + met) * biomass[i]
                wanted[j] += appetite[i, j]
    return wanted, appetite


@njit(cache=True)
def rates(biomass, stock, pairs, amounts, traits, lights, temperature, volume, room, light, lit_area, sinking, death,
          air_scale, thrift, growth, net, fed, hunted, _DONOR, _ACCEPTOR):
    """How fast everything in one habitat changes, as things stand. Species must come smallest first.

    Fills growth (per year), net (mol/yr that life and rust add to each chemical), and the energy each species gets
    from each reaction, from light and from swallowing others. Returns the dead matter that sinks out, mol/yr.
    """
    L, K, t = len(biomass), pairs.shape[1], temperature
    net[:] = 0.0
    rain = 0.0
    eaten, share = np.zeros(L), np.ones(L)
    wanted, appetite = _hunger(biomass, volume, t, pairs, traits, thrift, _DONOR)
    shine = 0.0
    if light > 0:
        # Pigments shade each other: with more of them than light, each gets its share.
        asked = 0.0
        for i in range(L):
            free = max(0.0, 1.0 - upkeep(traits, i, thrift)[1])
            asked += biomass[i] * lights[i, :, 2].sum() * free * TOP_SPEED_OF_REACTIONS
        shine = light / (light + HALF_BRIGHT)
        arriving = light * lit_area * SECONDS / 1e3 / PHOTON
        shine *= arriving / (arriving + asked * shine)
    # Smallest first: by the time an eater's turn comes, what its food has grown is known, and nobody can be eaten
    # faster than it grows.
    for i in range(L):
        b = biomass[i]
        r, suits, big, intake, mouth, speed, sensor, armour, glue, engines = traits[i]
        speedup = warmth(t, suits)
        cost, taken = upkeep(traits, i, thrift)
        free = max(0.0, 1.0 - taken)
        reach = 3 * DIFFUSION / (big * big * CARBON_DENSITY) * intake / (intake + 0.02)
        power, food, best, burn = 0.0, 0.0, 0.0, 0.0
        drawn, breathed = np.zeros(K), np.zeros(K)     # how much each reaction counts for building, for burning prey
        for k in range(K):
            d, a = pairs[i, k, 0], pairs[i, k, 1]
            fed[i, k] = 0.0
            if d < 0:
                continue
            if int(_DONOR[d, 0]) < 0:       # nothing takes electrons from water without light
                continue
            release = energy(d, a, stock, t, _DONOR, _ACCEPTOR) - LEAST_USEFUL
            if release < -14.0:           # so far below break-even that nothing measurable runs
                continue
            release = 0.4 * math.log(1 + math.exp(min(release, 50.0) / 0.4)) + max(0.0, release - 50.0)   # no sharp corner at zero
            gained = release * SAVED
            drive = 1 - math.exp(-release)   # reactions slow down as they near balance
            top = amounts[i, k] * free * TOP_SPEED_OF_REACTIONS * speedup * drive
            cd, ca = int(_DONOR[d, 0]), int(_ACCEPTOR[a, 0])
            supply = drive * reach * least(stock[cd] * _DONOR[d, 2], stock[ca] * _ACCEPTOR[a, 2])
            rate = top * supply / (top + supply + 1e-30)  # electrons per molC per year
            if cd == ORGANIC:           # the same reaction can burn swallowed food, if the acceptor lasts
                breath = reach * stock[ca] * _ACCEPTOR[a, 2]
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

        best = best / burn if burn > 0 else 0.0
        photons = 0.0
        for k in range(lights.shape[1]):
            fed[i, K + k] = 0.0
            if shine > 0:
                photons += lights[i, k, 2] * free * TOP_SPEED_OF_REACTIONS * speedup * shine

        catch = 0.0
        if best > 0 and b > 0:
            for j in range(L):
                if appetite[i, j] > 0:
                    piece = appetite[i, j] * share[j]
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
        phosphate = reach * stock[PHOSPHATE] * CARBON_PER_PHOSPHORUS    # carbon it can build with what it finds
        fresh = 0.0
        for k in range(lights.shape[1]):
            if photons <= spent_light or lights[i, k, 2] <= 0 or left < 0:
                break
            d, stages = int(lights[i, k, 0]), lights[i, k, 1]
            short = volts(_DONOR[d], True, stock, t) + NEEDED - stages * LIFT
            if short > 0.2:
                continue                       # the light cannot lift electrons that far
            each = 4 * stages + BUILD_WITH_LIGHT / PHOTON_KEPT
            mine = (photons - spent_light) * lights[i, k, 2] / lights[i, k:, 2].sum() / (1 + math.exp(short / 0.01))
            cd = int(_DONOR[d, 0])
            made = least(least(mine / each, max(0.0, phosphate - fresh)), reach * stock[CARBON_DIOXIDE])
            if cd >= 0:
                limit = reach * stock[cd] * _DONOR[d, 2] / 4
                made = made * limit / (made + limit + 1e-30)
                net[cd] -= made * 4 / _DONOR[d, 2] * b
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
                    # Building cannot outrun the intake of the electron donor or of phosphate.
                    made = least(least(left / BUILD_FROM_CO2 * part, reach * stock[cd] / per_carbon), room_left * part)
                    fresh += made
                    net[cd] -= made * per_carbon * b
                    if _DONOR[d, 1] >= 0:
                        net[int(_DONOR[d, 1])] += made * per_carbon * b
                    net[CARBON_DIOXIDE] -= made * b
                    gain += made
            left = 0.0
        net[PHOSPHATE] -= fresh * b / CARBON_PER_PHOSPHORUS
        shrink = left / BUILD_FROM_FOOD         # starving cells burn themselves
        growth[i] = gain + shrink - death
        if wanted[i] > 0:
            share[i] = least(1.0, (1 - HIDDEN) * gain * b / wanted[i])
        net[ORGANIC] += gain * b       # in balance, as much dies as is built; the eaten part comes off below
        rain += sinking * gain * b
    for i in range(L):
        if biomass[i] > 0:
            growth[i] -= eaten[i] / biomass[i]
            net[ORGANIC] -= eaten[i]
            rain -= sinking * eaten[i]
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
def solve(biomass, stock, pairs, amounts, traits, lights, temperature, volume, room, exchange, inflow, loss, light, lit_area,
          sinking, buried, death, air_scale, thrift, dt, _DONOR, _ACCEPTOR):
    """Carry life and water chemistry through `dt` years together. Changes biomass (habitat by species) and stock
    (habitat by chemical, mol/m3).

    Days matter in a sunlit sea and a step can last a million years, so this takes implicit steps of growing length:
    each looks for the state at its end that agrees with the rates there (backward Euler, Newton's method, all
    amounts as logarithms). Whatever the rates give off they took from somewhere, so no matter is lost.
    Returns growth, energy from each reaction, energy from prey, sinking dead matter (the mean over `dt`, since a bloom
    may last a thousand years and a step a million), the number of steps and how many years were followed.
    """
    H, L = biomass.shape
    K = pairs.shape[1] + lights.shape[1]
    done, tau, steps = 0.0, dt, 0
    grown, fed_out, hunted_out = np.zeros((H, L)), np.zeros((H, L, K)), np.zeros((H, L))
    rain, rained = np.zeros(H), np.zeros(H)
    n = L + COUNT
    start = stock.copy()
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
        good, rounds, leash, last = False, 0, 3.0, 1e300
        for rounds in range(24):
            wrong, slope = np.zeros((H, n)), np.zeros((H, n, n))
            rain_slope = np.zeros((H, n))
            for h in range(H):
                m = count[h]
                mine = who[h, :m]
                P, A, T, G = pairs[mine], amounts[mine], traits[mine], lights[mine]
                growth, net, fed, hunted = np.zeros(m), np.zeros(COUNT), np.zeros((m, K)), np.zeros(m)
                first, first_rain = np.zeros(m + COUNT), 0.0
                for v in range(-1, m + COUNT):
                    here = now[h, :m + COUNT].copy()
                    if v >= 0:
                        here[v] += 1e-5
                    b, s = np.exp(here[:m]), np.exp(here[m:])
                    fall = rates(b, s, P, A, T, G, temperature[h], volume[h], room[h], light[h], lit_area[h], sinking[h],
                                 death[h], air_scale[h], thrift, growth, net, fed, hunted, _DONOR, _ACCEPTOR)
                    f = np.zeros(m + COUNT)
                    for q in range(m):
                        f[q] = here[q] - old[h, q] - tau * PATIENCE * growth[q]
                    for c in range(COUNT):
                        f[m + c] = room[h, c] * (s[c] - math.exp(old[h, m + c])) - tau * (
                            inflow[h, c] + net[c] - loss[h, c] * room[h, c] * s[c])
                        if h != OPEN:
                            f[m + c] += tau * exchange[h] * s[c]
                            if c == ORGANIC:
                                f[m + c] += tau * fall
                        if c == PHOSPHATE and light[h] > 0:       # in the lit layer living things hold much of it
                            f[m + c] += (b.sum() - np.exp(old[h, :m]).sum()) / CARBON_PER_PHOSPHORUS
                    if h == OPEN:
                        for k in range(H):
                            if k != OPEN:
                                for c in range(COUNT):
                                    f[m + c] += tau * exchange[k] * s[c]
                    if v < 0:
                        first, first_rain = f, fall
                        rain[h] = fall
                        for q in range(m):
                            grown[h, mine[q]] = growth[q]
                            fed_out[h, mine[q]] = fed[q]
                            hunted_out[h, mine[q]] = hunted[q]
                    else:
                        for q in range(m + COUNT):
                            slope[h, q, v] = (f[q] - first[q]) / 1e-5
                        rain_slope[h, v] = (fall - first_rain) / 1e-5
                wrong[h, :m + COUNT] = first
            # What each place sends to the open water.
            mo = count[OPEN]
            for h in range(H):
                if h == OPEN:
                    continue
                for c in range(COUNT):
                    wrong[OPEN, mo + c] -= tau * exchange[h] * math.exp(now[h, count[h] + c])
                    wrong[h, count[h] + c] -= tau * exchange[h] * math.exp(now[OPEN, mo + c])
                wrong[OPEN, mo + ORGANIC] -= tau * rain[h] * (1 - buried[h])
            # How far off, compared with what is there and what passes through.
            off, sizes = 0.0, np.ones((H, COUNT))
            for h in range(H):
                m = count[h]
                for q in range(m):
                    if now[h, q] <= DOOMED and wrong[h, q] > 0:      # dying out, and as good as gone
                        wrong[h, q] = 0.0
                    off = max(off, 1e-3 * abs(wrong[h, q]) / (1 + tau * PATIENCE * death[h]))   # numbers may be a little off, matter not
                for c in range(COUNT):
                    if now[h, m + c] <= NOTHING and wrong[h, m + c] > 0:
                        wrong[h, m + c] = 0.0
                    amount = room[h, c] * math.exp(now[h, m + c])
                    size = max(amount, abs(slope[h, m + c, m + c]), 1e-8 * room[h, c])
                    off = max(off, abs(wrong[h, m + c]) / size)
                    for v in range(m + COUNT):             # one scale for all rows keeps the elimination steady
                        slope[h, m + c, v] /= size
                    wrong[h, m + c] /= size
                    sizes[h, c] = size
            if rounds > 7 and off > 0.3 or rounds > 10 and off > 0.01:          # hopeless, a shorter step will do better
                break
            if off < 1e-5 or rounds >= 12 and off < 1e-4:
                good = True
                break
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
            if tau <= 1e-4:
                good = True
            else:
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
                exact = amount - wrong[h, m + c] * sizes[h, c] / room[h, c]     # what the flows really leave behind
                stock[h, c] = exact if exact > 0.5 * amount else amount
        done += tau
        rained += rain * tau
        tau *= 10.0 if rounds < 8 else 3.0
    if done < dt:
        # Life that keeps swinging never lets the steps grow long. Then what was followed stands for the rest: carry the
        # slow drift of every chemical on, as far as nothing runs down by more than half.
        reach = dt / done - 1
        for h in range(H):
            for c in range(COUNT):
                fall = start[h, c] - stock[h, c]
                if fall > 0 and stock[h, c] > 1e-7:
                    reach = min(reach, 0.5 * stock[h, c] / fall)
        for h in range(H):
            for c in range(COUNT):
                if stock[h, c] > 1e-7:
                    stock[h, c] += reach * (stock[h, c] - start[h, c])
        done *= 1 + reach
        rained *= 1 + reach
    return grown, fed_out, hunted_out, rained / dt, steps, done


def _columns(genomes, biomass, habitats):
    def column(name):
        return np.array([getattr(h, name) for h in habitats], dtype=np.float64)

    packed = arrays(genomes)
    order = np.argsort(packed[2][:, 2], kind="stable")          # smallest first
    volume = column("volume")
    return (np.array(biomass, dtype=np.float64).reshape(len(habitats), len(genomes))[:, order],
            np.array([h.stock for h in habitats], dtype=np.float64), tuple(part[order] for part in packed),
            column("temperature"), volume, volume[:, None] + column("air"), column, order)


def settle(genomes, biomass, habitats, thrift, dt):
    """Python side of `solve`. Returns (biomass, stock, growth, fed, hunted, rain, steps, share of dt followed)."""
    biomass, stock, packed, temperature, volume, room, column, order = _columns(genomes, biomass, habitats)
    growth, fed, hunted, rain, steps, done = solve(
        biomass, stock, *packed, temperature, volume, room, column("exchange"), column("inflow"), column("loss"),
        column("light"), column("lit_area"), column("sinking"), column("buried"), column("death"), column("air_scale"),
        thrift, float(dt), _DONOR, _ACCEPTOR)
    back = np.argsort(order)
    return biomass[:, back], stock, growth[:, back], fed[:, back], hunted[:, back], rain, steps, done / dt


def look(genomes, biomass, habitats, thrift):
    """Growth of each species in each habitat as things stand, nothing moved."""
    biomass, stock, packed, temperature, volume, room, column, order = _columns(genomes, biomass, habitats)
    light, area, sinking, death, scale = (column(x) for x in ("light", "lit_area", "sinking", "death", "air_scale"))
    count = len(genomes)
    growth = np.zeros((len(habitats), count))
    for h in range(len(habitats)):
        rates(biomass[h], stock[h], *packed, temperature[h], volume[h], room[h], light[h], area[h], sinking[h], death[h],
              scale[h], thrift, growth[h], np.zeros(COUNT), np.zeros((count, MAX_REACTIONS + MAX_LIGHT)), np.zeros(count),
              _DONOR, _ACCEPTOR)
    return growth[:, np.argsort(order)]
