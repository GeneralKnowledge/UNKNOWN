"""Who lives where, and how many: the energy budget of every lineage in every habitat.

Growth is energy taken in, less the cost of staying alive, less deaths. Nothing here scores fitness.
Living things settle within thousands of years, far below the step length, so each step looks for the
balance: every surviving lineage just replaces itself, and every chemical's supply meets its use.

Biomass is counted in mol of carbon, energy in kJ, time in years.
"""

import math

import numpy as np
from numba import njit

from .chemicals import ACCEPTORS, CARBON_DIOXIDE, COUNT, DONORS, METHANE, ORGANIC
from .genome import MAX_REACTIONS, body

FARADAY = 96.485                # kJ per volt per mol of electrons
GAS = 8.314e-3                  # kJ/mol/K
CARBON_DENSITY = 1.2e4          # mol of carbon per m3 of cell
DIFFUSION = 1e-9 * 3.156e7      # m2/yr
TOP_SPEED_OF_REACTIONS = 2e4    # mol electrons per mol carbon per year for each unit of amount, 298 K
SAVED = 0.4                     # share of reaction energy a cell can keep
LEAST_USEFUL = 1.5              # kJ per mol of electrons, below this nothing can be stored
BUILD_FROM_CO2 = 300.0          # kJ per mol of carbon
BUILD_FROM_FOOD = 40.0
DEATH = 0.05                    # per year, from everything that is not hunger or being eaten
DRAG = 4.5 * 1.8e-3 / 0.01      # Stokes drag at 1% efficiency; W per molC = DRAG v^2 / (R^2 density)
SECONDS = 3.156e7
GAPE = 3.0                      # food this many times narrower than the eater goes down half the time
DRIFT = 5e-7                    # m/s, stirring of the water that brings cells together without swimming
HIDDEN = 0.2                    # share of new growth out of reach of eaters, in cracks too narrow for them
GONE = 1.0                      # mol of carbon on the whole planet; fewer counts as extinct
OPEN = 0                        # index of the open water among the habitats

_DONOR = np.array(DONORS, dtype=np.float64)
_ACCEPTOR = np.array(ACCEPTORS, dtype=np.float64)


def arrays(genomes):
    """Pack genomes into the arrays the solver works on."""
    count = len(genomes)
    pairs = np.full((count, MAX_REACTIONS, 2), -1, dtype=np.int64)
    amounts = np.zeros((count, MAX_REACTIONS))
    traits = np.zeros((count, 10))
    for i, genome in enumerate(genomes):
        slot = 0
        for part in genome["parts"]:
            if part["kind"] == "reaction":
                pairs[i, slot] = part["donor"], part["acceptor"]
                amounts[i, slot] = part["amount"]
                slot += 1
        b = body(genome)
        traits[i] = (genome["radius"], genome["suits"], b["body_radius"], b["intake"], b["mouth"],
                     b["speed"], b["sensor"], b["armour"], b["glue"], amounts[i].sum())
    return pairs, amounts, traits


@njit(cache=True)
def warmth(temperature, suits):
    """Speed of chemistry: warmer is faster, but proteins fail away from the temperature they suit."""
    fit = math.exp(-((temperature - suits) / 15.0) ** 2)
    return fit * math.exp(50.0 / GAS * (1 / 298.0 - 1 / max(suits, 200.0)))


@njit(cache=True)
def energy(donor, acceptor, stock, temperature, _DONOR, _ACCEPTOR):
    """kJ released per mol of electrons moved, at these concentrations (mol/m3)."""
    def volts(row, oxidised_is_left):
        used, left = int(row[0]), int(row[1])
        a = max(stock[used], 1e-12) * 1e-3
        b = max(stock[left], 1e-12) * 1e-3 if left >= 0 else 1.0
        if used == 0:
            a /= 7.8e-4    # dissolved hydrogen to pressure in bar
        ratio = b / a if oxidised_is_left else a / b
        return row[3] + GAS * temperature / (row[2] * FARADAY) * math.log(ratio)
    return FARADAY * (volts(_ACCEPTOR[acceptor], False) - volts(_DONOR[donor], True))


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
        room = max(0.0, 1.0 - upkeep(traits, i, thrift)[1])
        capacity = 50.0 * mouth * warmth(temperature, suits) * room   # swallowed carbon per carbon per year
        if met > 0:
            for j in range(L):
                appetite[i, j] *= capacity / (capacity + met) * biomass[i]
                wanted[j] += appetite[i, j]
    return wanted, appetite


@njit(cache=True)
def solve(biomass, stock, pairs, amounts, traits, temperature, volume, exchange, inflow, loss, thrift,
          dt, most, _DONOR, _ACCEPTOR):
    """Settle biomass (habitat by lineage) and stock (habitat by chemical) into balance over `dt` years.

    Returns growth rates; what life makes of each chemical (mol/yr) and the share of the stock it takes
    (per year); the energy each lineage gets from each reaction and from swallowing others; rounds needed.
    """
    H, L = biomass.shape
    growth = np.zeros((H, L))
    fed = np.zeros((H, L, pairs.shape[1]))
    hunted = np.zeros((H, L))
    before = stock.copy()
    use = np.zeros((H, COUNT))
    pull = np.zeros((H, COUNT))   # the part of the use that shrinks as the chemical runs out
    # How far each quantity may move per round, in log terms. It halves whenever the direction flips, so
    # sharp thresholds in the chemistry cannot set off a see-saw.
    stock_step, stock_way = np.ones((H, COUNT)), np.zeros((H, COUNT))
    life_step, life_way = np.full((H, L), 0.5), np.zeros((H, L))
    by_size = np.argsort(traits[:, 2])
    waited = 0
    rounds = 0
    for rounds in range(most):
        use[:] = 0.0
        pull[:] = 0.0
        eaten = np.zeros((H, L))
        for h in range(H):
            t = temperature[h]
            wanted, appetite = _hunger(biomass[h], volume[h], t, pairs, traits, thrift, _DONOR)
            # Smallest first: by the time an eater's turn comes, what its food has grown is known, and nobody
            # can be eaten faster than it grows.
            share = np.ones(L)
            for i in by_size:
                b = biomass[h, i]
                r, suits, big, intake, mouth, speed, sensor, armour, glue, engines = traits[i]
                speedup = warmth(t, suits)
                cost, taken = upkeep(traits, i, thrift)
                room = max(0.0, 1.0 - taken)
                reach = 3 * DIFFUSION / (big * big * CARBON_DENSITY) * intake / (intake + 0.02)
                power, food, best, burn = 0.0, 0.0, 0.0, 0.0
                burner = -1
                donor_used = -1
                per_electron = 0.0
                for k in range(pairs.shape[1]):
                    d, a = pairs[i, k, 0], pairs[i, k, 1]
                    fed[h, i, k] = 0.0
                    if d < 0:
                        continue
                    release = energy(d, a, stock[h], t, _DONOR, _ACCEPTOR) - LEAST_USEFUL
                    if release <= 0:
                        continue
                    gained = release * SAVED
                    drive = 1 - math.exp(-release)   # reactions slow down as they near balance
                    top = amounts[i, k] * room * TOP_SPEED_OF_REACTIONS * speedup * drive
                    cd, ca = int(_DONOR[d, 0]), int(_ACCEPTOR[a, 0])
                    supply = drive * reach * min(stock[h, cd] * _DONOR[d, 2], stock[h, ca] * _ACCEPTOR[a, 2])
                    rate = top * supply / (top + supply + 1e-30)  # electrons per molC per year
                    if cd == ORGANIC:           # the same reaction can burn swallowed food, if the acceptor lasts
                        breath = reach * stock[h, ca] * _ACCEPTOR[a, 2]
                        burning = drive * top * breath / (top + breath + 1e-30)
                        if burning * gained > best * burn:
                            best, burn, burner = gained, burning, a
                    n = rate * b
                    use[h, cd] += n / _DONOR[d, 2]
                    pull[h, cd] += n / _DONOR[d, 2]
                    use[h, ca] += n / _ACCEPTOR[a, 2]
                    pull[h, ca] += n / _ACCEPTOR[a, 2]
                    if _DONOR[d, 1] >= 0:
                        use[h, int(_DONOR[d, 1])] -= n / _DONOR[d, 2]
                    if _ACCEPTOR[a, 1] >= 0:
                        use[h, int(_ACCEPTOR[a, 1])] -= n / _ACCEPTOR[a, 2]
                    power += rate * gained
                    fed[h, i, k] = rate * gained
                    if gained * rate > per_electron and cd != ORGANIC:
                        per_electron = gained * rate
                        donor_used = d
                    if cd == ORGANIC:
                        food += rate / _DONOR[d, 2]

                catch = 0.0
                if best > 0 and b > 0:
                    for j in range(L):
                        if appetite[i, j] > 0:
                            piece = appetite[i, j] * share[j]
                            catch += piece / b
                            eaten[h, j] += piece

                # What is swallowed is partly burned, with this lineage's own reactions, partly built in.
                gain = 0.0
                left = power - cost
                if catch > 0:
                    worth = 4 * best
                    burned = min(catch, burn / 4, max(0.0, (catch * BUILD_FROM_FOOD - left) / (worth + BUILD_FROM_FOOD)))
                    gain = max(0.0, min(catch - burned, (left + burned * worth) / BUILD_FROM_FOOD))
                    left += burned * worth - gain * BUILD_FROM_FOOD
                    hunted[h, i] = burned * worth
                    n = 4 * burned * b
                    ca = int(_ACCEPTOR[burner, 0])
                    use[h, ca] += n / _ACCEPTOR[burner, 2]
                    pull[h, ca] += n / _ACCEPTOR[burner, 2]
                    if _ACCEPTOR[burner, 1] >= 0:
                        use[h, int(_ACCEPTOR[burner, 1])] -= n / _ACCEPTOR[burner, 2]
                    use[h, CARBON_DIOXIDE] -= burned * b
                    use[h, ORGANIC] -= (catch - burned - gain) * b
                else:
                    hunted[h, i] = 0.0
                if left > 0:
                    if food > 0:                       # builds from dead matter it takes in
                        made = min(left / BUILD_FROM_FOOD, food)
                        use[h, ORGANIC] += made * b
                        pull[h, ORGANIC] += made * b
                        gain += made
                        left -= made * BUILD_FROM_FOOD
                    if left > 0 and donor_used >= 0:    # builds from CO2, spending donor electrons
                        made = left / BUILD_FROM_CO2
                        cd = int(_DONOR[donor_used, 0])
                        spent = made * 4 / _DONOR[donor_used, 2]
                        # Building cannot outrun the intake of the electron donor.
                        ceiling = reach * stock[h, cd]
                        if spent > ceiling:
                            made *= ceiling / spent
                            spent = ceiling
                        use[h, cd] += spent * b
                        pull[h, cd] += spent * b
                        if _DONOR[donor_used, 1] >= 0:
                            use[h, int(_DONOR[donor_used, 1])] -= spent * b
                        use[h, CARBON_DIOXIDE] += made * b
                        pull[h, CARBON_DIOXIDE] += made * b
                        gain += made
                    left = 0.0
                shrink = left / BUILD_FROM_FOOD         # starving cells burn themselves
                growth[h, i] = gain + shrink - DEATH
                if wanted[i] > 0:
                    share[i] = min(1.0, (1 - HIDDEN) * gain * b / wanted[i])
                use[h, ORGANIC] -= gain * b    # in balance, as much dies as is built; the eaten part comes off below
        for h in range(H):
            for i in range(L):
                if biomass[h, i] > 0:
                    growth[h, i] -= eaten[h, i] / biomass[h, i]
                    use[h, ORGANIC] += eaten[h, i]

        # Chemicals: a step of `dt` with today's use, solved so that nothing goes below zero.
        moved = 0.0
        for c in range(COUNT):
            arriving = 0.0
            leaving = 0.0
            for h in range(H):
                if h != OPEN:
                    arriving += exchange[h] * stock[h, c]
                    leaving += exchange[h]
            for h in range(H):
                made = pull[h, c] - use[h, c]
                incoming = inflow[h, c] + made + (arriving if h == OPEN else exchange[h] * stock[OPEN, c])
                outgoing = loss[h, c] * volume[h] + (leaving if h == OPEN else exchange[h]) \
                    + pull[h, c] / max(stock[h, c], 1e-15)
                new = max(1e-15, (before[h, c] * volume[h] / dt + incoming) / (volume[h] / dt + outgoing))
                want = math.log(new / max(stock[h, c], 1e-15))
                if new > 1e-9 and abs(want) > moved:
                    moved = abs(want)
                way = 1.0 if want > 0 else -1.0
                stock_step[h, c] = max(1e-4, stock_step[h, c] * 0.5) if way * stock_way[h, c] < 0 \
                    else min(4.0, stock_step[h, c] * 1.2)
                stock_way[h, c] = way
                stock[h, c] *= math.exp(max(-stock_step[h, c], min(stock_step[h, c], want)))

        # Water chemistry settles much faster than populations, so let it, before moving them.
        if moved > 0.03 and waited < 30:
            waited += 1
            continue
        waited = 0
        for h in range(H):
            for c in range(COUNT):
                stock_step[h, c] = max(0.2, stock_step[h, c])

        # Living things: step towards zero growth.
        restless = 0.0
        for h in range(H):
            for i in range(L):
                if biomass[h, i] <= 0:
                    continue
                push = growth[h, i] / DEATH
                if biomass[h, i] > 100 * GONE:
                    restless = max(restless, abs(push))
                way = 1.0 if push > 0 else -1.0
                life_step[h, i] = max(1e-3, life_step[h, i] * 0.5) if way * life_way[h, i] < 0 \
                    else min(1.0, life_step[h, i] * 1.2)
                life_way[h, i] = way
                biomass[h, i] *= math.exp(life_step[h, i] * math.tanh(push))
                if biomass[h, i] < 0.01 * GONE:
                    biomass[h, i] = 0.0
        if restless < 0.02 and moved < 0.02:
            # Scattered survivors with nothing to live on are left out of `restless`; they do not last.
            for h in range(H):
                for i in range(L):
                    if biomass[h, i] <= 100 * GONE and growth[h, i] < -0.02 * DEATH:
                        biomass[h, i] = 0.0
            break
    # Shares are of the stock the use was worked out with, a rounding error away from the final one.
    return growth, pull - use, pull / (np.maximum(stock, 1e-15) * volume.reshape(H, 1)), fed, hunted, rounds


def settle(genomes, biomass, habitats, thrift, dt, most=300):
    """Python side of `solve`. Returns (biomass, stock, growth, made, taken, fed, hunted, rounds)."""
    pairs, amounts, traits = arrays(genomes)
    biomass = np.array(biomass, dtype=np.float64).reshape(len(habitats), len(genomes))
    stock = np.array([h.stock for h in habitats], dtype=np.float64)
    out = solve(biomass, stock, pairs, amounts, traits,
                np.array([h.temperature for h in habitats]), np.array([h.volume for h in habitats]),
                np.array([h.exchange for h in habitats]), np.array([h.inflow for h in habitats], dtype=np.float64),
                np.array([h.loss for h in habitats], dtype=np.float64), thrift, dt, most, _DONOR, _ACCEPTOR)
    return (biomass, stock, *out)
