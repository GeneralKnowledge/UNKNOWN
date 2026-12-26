"""Life through deep time: first cells, new variants, spread, extinction.

A lineage here is a species: all cells sharing one plan of parts and nearly the same numbers. Small changes
that beat their parent where it lives replace it, so a species drifts. A change of plan, or a variant that
does best somewhere the parent does not live, founds a new species. No new life starts while old life is there
to eat it, unless the settings allow several origins; then newcomers must make do with what the old ones leave.

Every species belongs to a tree of life, named after the planet and the number of its origin. Stones from a neighbour can
bring species of another tree. Rocks from space kill by heat, by darkness, and by leaving too few bodies to go on.
"""

import math
import random
from dataclasses import replace

import numpy as np

from ..constants import MYR, YEAR
from ..life import ecology, founders, genome as genomes, strains
from ..life.chemicals import COUNT, HYDROGEN
from ..life.habitat import Habitat

STEP = 1.0 * MYR
MOST_SPECIES = 20
MANY_SPECIES = 36      # on a planet that begins with many
HANDFUL = 1e12         # mol of carbon that a founding species starts with, a fifth of what is in all people
PATIENCE = 1e6         # years that a given creature is tried out until what it eats has settled in
AT_ONCE = 3            # given eaters that join in one step, the smallest first
MOST_NEW = 6           # variants that may take hold in one step, the fastest growing ones
REMEMBERED = 5e6        # years a species must last to enter the fossil record
SETTLER = 10 * ecology.GONE
REST = 100.0           # million years that sleeping cells last in mud: some woke after 101.5 (Morono et al. 2020)
MOST_ASLEEP = 24
MOST_WAKING = 2         # in one step, the fastest growing ones
CROSSES = 0.02          # chance in a million years that a land creature drifts to a far shore. Order of magnitude
CARRIED = 1e-3          # m; what is smaller goes wherever wind and dust go
FEWEST = 1000.0         # bodies on a whole planet below which a species is lost. Matters for large ones only
COOKED_DEPTH = 30.0     # m of sea boiled off that kill half of what lives near the surface. Assumed
SCORCHED = 0.3          # m of sea boiled off that go with a sky hot enough to kill half the life on land. Assumed
SHELTER = 0.5           # share of life in deep rock that outlasts a boiled ocean (Maher & Stevenson 1988 argue for some)
SPARED = 1e-3           # share of a species that sits out a disaster of weather somewhere, to the power of its strength. Assumed
SPELLS = 5              # parts in which such a disaster is followed
SAME_AGAIN = 0.9        # life has recovered when there are this many times as many species as before
WATCHED = 1e6           # years for which a disaster may still be claiming species
HEAVY = 0.25            # share of all species that has to go at once for a random disaster to be counted among the great ones
BETTER = 0.01           # growth a variant needs to count as an improvement, as a share of the usual deaths there


def fewest(genome):
    """mol of carbon below which a species is lost: a mole, or a thousand bodies."""
    shape = genomes.body(genome)
    return max(ecology.GONE, FEWEST * shape["cells"] * 4 / 3 * math.pi * genome["radius"] ** 3 * ecology.CARBON_DENSITY)


class Biosphere:
    writes = ("settled", "rain", "sent", "followed", "usual", "lineages", "sleeping", "fossils", "next_species", "ancestry", "failed_origins", "arrivals", "landed", "struck_out", "toll", "strains", "next_strain", "outbreaks", "origins", "waiting", "turned_away")

    def __init__(self, planet):
        self.planet = planet
        self.upkeep = planet.draws["upkeep"]
        self.most = MANY_SPECIES if planet.life["founders"] else MOST_SPECIES
        self.strains = []

    def start(self, state):
        pass

    def step(self, state, dt):
        years = dt / (MYR / 1e6)
        if years == 0:
            return
        self.strains = state.strains
        if self.planet.life["founders"] and state.next_species == 1:
            self._begin(state)
        elif state.waiting:
            self._join(state)
        # Life that is given to a planet arrives as soon as the vents have something to live on.
        if self.planet.life["present"] and state.next_species == 1 and self._open(state, 1) and state.stocks["vents"][HYDROGEN] > 0:
            self._first(state, random.Random(f"{self.planet.luck}:first"), tries=1000)
        rng = random.Random(f"{self.planet.luck}:{state.time:.9e}")
        before = len(state.lineages)
        if state.strikes and state.lineages:
            self._strike(state)
        if state.crises and state.lineages:
            self._suffer(state)
        if before:
            self._count(state, before)
        self._wake(state)
        state.landed = self._land(state)
        if not state.lineages or self.planet.life["several"]:
            if not state.lineages:
                state.settled, state.rain, state.sent, state.followed, state.usual = {}, {}, {}, 1.0, []
            if self.planet.life["origin"]:
                chance = -np.expm1(-self.planet.draws["origin_rate"] * years)
                if self._open(state, 1) and rng.random() < chance:
                    self._first(state, rng, tries=1)
            if not state.lineages:
                return
        habitats = self._habitats(state)
        living = [dict(one) for one in state.lineages]
        if self.planet.life["evolves"]:
            living = self._vary(state, living, habitats, rng, years)
        self._spread(living, habitats, rng, years)
        self._settle(state, living, habitats, years)
        if self.planet.life.get("viruses"):
            state.strains, state.next_strain, state.outbreaks = strains.evolve(
                state.strains, state.lineages, habitats, state.time, state.next_strain, rng, years)

    @staticmethod
    def _open(state, index):
        return state.habitats[index]["volume"] > 0

    def _habitats(self, state):
        """The planet's offer, as life sees it. Closed habitats become an empty thimble."""
        out = []
        for h in state.habitats:
            volume = h["volume"]
            if volume > 0:
                stock = [max(1e-15, x / (volume + air)) for x, air in zip(state.stocks[h["name"]], h["air"])]
                out.append(Habitat(**{**{k: v for k, v in h.items() if k not in ("given", "closing")}, "stock": stock}))
            else:
                out.append(Habitat(h["name"], 273.0, 1.0, 0.0, [1e-15] * COUNT, [0.0] * COUNT, h["loss"]))
        if state.habitats[0]["volume"] <= 0:
            for h in out:
                h.exchange = 0.0
        return out

    def _wake(self, state):
        """Species that have died back to sleeping cells return where they could grow again; the oldest sleepers die."""
        if not state.sleeping:
            return
        habitats = self._habitats(state)
        growth = self._growth([one["genome"] for one in state.sleeping], np.full((len(habitats), len(state.sleeping)), 1e-3), habitats)
        soonest = set(sorted(range(len(state.sleeping)), key=lambda i: -growth[:, i].max())[:MOST_WAKING])
        still, back, dead = [], [], []
        for i, one in enumerate(state.sleeping):
            best = int(np.argmax(growth[:, i]))
            if i in soonest and growth[best, i] > BETTER * habitats[best].death and state.habitats[best]["volume"] > 0:
                back.append({k: v for k, v in one.items() if k not in ("died", "home")}
                            | {"biomass": [SETTLER if h == best else 0.0 for h in range(len(habitats))]})
            elif (state.time - one["died"]) / MYR > REST:
                dead.append(self._fossil(one, one["died"], one["home"]))
            else:
                still.append(one)
        state.lineages, state.sleeping, state.fossils = state.lineages + back, still, state.fossils + dead

    def _strike(self, state):
        """What rocks from space leave alive."""
        habitats, deep = self._habitats(state), max(1.0, state.ocean_depth)
        plans = [one["genome"] for one in state.lineages]
        traits = ecology.arrays(plans)[2]
        order = [np.ones((len(habitats), len(plans)))]
        for rock in state.strikes:
            left, boiled = np.ones((len(habitats), len(plans))), rock["boiled"]
            if boiled >= deep:                         # no sea is left, for a thousand years or more
                left[:] = 0.0
                left[2] = SHELTER
            else:
                left[3:4] /= 1 + (boiled / COOKED_DEPTH) ** 2
                left[4:] /= 1 + boiled / SCORCHED
            for h in range(3, len(habitats)):
                for i, one in enumerate(state.lineages):
                    left[h, i] *= self._after_dark(one, traits, i, rock["dark"], habitats[h])
            order.append(left)
        self._reap(state, np.prod(order, axis=0))

    def _suffer(self, state):
        """Years of cold, drought, heat or storms. Each species grows or starves in them as it would if they lasted; what eats it
        feels that too. A few always sit out the worst in some sheltered
        corner, fewer the worse it is, which saves those of which there are many."""
        habitats = self._habitats(state)
        plans, start = [one["genome"] for one in state.lineages], np.array([one["biomass"] for one in state.lineages]).T
        left = start.copy()
        for one in state.crises:
            worse = [replace(h, temperature=h.temperature - one["cooler"], light=h.light * (1 - one["dim"]), dry=min(1.0, h.dry * one["dry"]),
                             death=h.death + one["gales"]) if h.name in one["where"] else h for h in habitats]
            before = left.copy()
            for _ in range(SPELLS):
                fall = np.minimum(0.0, self._growth(plans, left, worse) - self._growth(plans, start, habitats).clip(max=0.0))
                left = left * np.exp(np.maximum(-50.0, fall * one["years"] / SPELLS))
            hit = np.array([h.name in one["where"] for h in habitats])[:, None]
            left = np.where(hit, np.maximum(left, SPARED ** max(1.0, one["strength"]) * before), before)
        self._reap(state, left / np.maximum(start, 1e-300))

    def _count(self, state, before):
        """Keeps count of what great disasters cost and how long life took to make up for it."""
        now, many, toll = state.time / YEAR, len(state.lineages), [dict(one) for one in state.toll]
        for one in toll:
            if one["again"] is None:
                one["least"] = min(one["least"], many)
                fell = one["least"] < SAME_AGAIN * one["before"]
                if many >= SAME_AGAIN * one["before"] and (fell or now - one["at"] > WATCHED):
                    one["again"] = now - one["at"] if fell else 0.0
        for one in state.strikes[:1] + state.crises:
            if one.get("planned") or "carbon" in one or many <= (1 - HEAVY) * before:
                toll.append({"at": now, "kind": one.get("kind", "rock"), "before": before, "least": many, "again": None})
        state.toll = toll

    def _reap(self, state, share):
        """Leaves this share of every species in every habitat, and buries those of which too few are left."""
        alive, dead = [], []
        for i, one in enumerate(state.lineages):
            one = one | {"biomass": [float(b * s) for b, s in zip(one["biomass"], share[:, i])]}
            (alive if sum(one["biomass"]) >= fewest(one["genome"]) else dead).append(one)
        small = [one for one in dead if genomes.body(one["genome"])["cells"] < 8 and sum(one["biomass"]) > 0]      # some cells sleep on in mud
        gone = [one for one in dead if one not in small]
        home = lambda one: next(int(np.argmax(old["biomass"])) for old in state.lineages if old["id"] == one["id"])
        state.sleeping = state.sleeping + [one | {"died": state.time, "home": home(one)} for one in small]
        state.fossils = state.fossils + [self._fossil(one, state.time, home(one)) for one in gone]
        state.struck_out += len(dead)
        state.lineages = alive

    def _after_dark(self, one, traits, i, years, place):
        """Share of a species that lives through years without light, on what it laid by and then on itself."""
        energy = sum(max(0.0, x) for x in one["energy"]) + one["hunting"]
        if not energy:
            return 1.0
        # What feeds on light starves, and so does what feeds on that, or on its remains.
        chemical = sum(max(0.0, x) for part, x in zip((p for p in one["genome"]["parts"] if p["kind"] == "reaction"), one["energy"])
                       if part["donor"] != ecology.FROM_THE_DEAD)
        depends = 1 - chemical / energy
        rest = genomes.total(one["genome"], "rest")
        cost = ecology.upkeep(traits, i, self.upkeep, place.weight, place.thick, place.falls)[0] * ecology.RESTFUL / (rest + ecology.RESTFUL)
        starving = max(0.0, years - ecology.FUEL / max(cost, 1e-9)) * cost / ecology.BUILD_FROM_FOOD
        return 1 - depends + depends * math.exp(-min(starving, 700.0))

    def _land(self, state):
        """Cells that came inside stones try every place that is open to the sky or the sea."""
        if not state.arrivals:
            return []
        habitats, out = self._habitats(state), []
        for one in state.arrivals:
            growth = self._growth([one["genome"]] + [x["genome"] for x in state.lineages], np.array(
                [[1e-3] + [x["biomass"][h] for x in state.lineages] for h in range(len(habitats))]), habitats)[:, 0]
            usable = [h for h in range(len(habitats)) if state.habitats[h]["volume"] > 0 and (h == 0 or habitats[h].exchange > 0 or habitats[h].joined)]
            best = max(usable, key=lambda h: growth[h], default=None)
            holds = best is not None and growth[best] > BETTER * habitats[best].death
            out.append({"from": one["from"], "tree": one["tree"], "species": state.next_species if holds else 0, "home": best if holds else None})
            if holds:
                self._found(state, one["genome"], one["tree"], best)
        state.arrivals = []
        return out

    def _begin(self, state):
        """The creatures this planet is given at the start, each at home in the warmth it finds there."""
        places = {h["name"]: i for i, h in enumerate(state.habitats) if h["volume"] > 0}
        waiting = []
        for one in self.planet.life["founders"]:
            home = places.get(one.get("lives", "sunlit water"))
            if home is None:
                state.turned_away = state.turned_away + [one["name"]]
                continue
            waiting.append({"name": one["name"], "home": home, "genome": founders.genome(one, state.habitats[home]["temperature"])})
        eats = lambda one: genomes.total(one["genome"], "mouth") > 0
        for one in waiting:
            if not eats(one):
                self._give(state, one)
        state.waiting = sorted((one for one in waiting if eats(one)), key=lambda one: genomes.body(one["genome"])["body_radius"])

    def _give(self, state, one):
        self._found(state, one["genome"], self.planet.name, one["home"])
        state.lineages[-1].update(given=one["name"], biomass=[
            max(100 * fewest(one["genome"]), HANDFUL) if h == one["home"] else 0.0 for h in range(len(state.habitats))])

    def _join(self, state):
        """Eaters come once there is a living for them here, small ones first; those that never find one are left out."""
        habitats, old = self._habitats(state), [one["genome"] for one in state.lineages]
        amounts = np.array([[one["biomass"][h] for one in state.lineages] + [1e-3] for h in range(len(habitats))])
        still, came = [], 0
        for one in state.waiting:
            home = one["home"]
            if came < AT_ONCE and self._growth(old + [one["genome"]], amounts, habitats)[home, -1] > BETTER * habitats[home].death:
                self._give(state, one)
                came += 1
            else:
                still.append(one)
        if state.time / (MYR / 1e6) > PATIENCE:
            state.turned_away, still = state.turned_away + [one["name"] for one in still], []
        state.waiting = still

    @staticmethod
    def _found(state, genome, tree, home):
        """A species that has no parent here."""
        state.lineages = state.lineages + [{
            "id": state.next_species, "parent": 0, "tree": tree, "since": state.time, "born": state.time, "genome": genome, "peak": 0.0,
            "biomass": [SETTLER if h == home else 0.0 for h in range(len(state.habitats))], "energy": [], "hunting": 0.0, "thrives": False}]
        state.next_species += 1
        state.ancestry = state.ancestry + [0]

    @staticmethod
    def _fossil(one, died, home):
        return {k: one[k] for k in ("id", "parent", "tree", "since", "born", "peak", "genome", "energy", "hunting", "given") if k in one} | {"died": died, "home": home}

    def _growth(self, plans, biomass, habitats):
        """Growth of each genome in each habitat as things stand, nothing moved."""
        return ecology.look(plans, biomass, habitats, self.upkeep, strains.grips(plans, habitats, self.strains))

    def _first(self, state, rng, tries):
        """Try random first cells at the vents."""
        habitats = self._habitats(state)
        for _ in range(tries):
            made = genomes.random_first(rng, habitats[1].temperature)
            old = [one["genome"] for one in state.lineages]
            amounts = np.array([[1e-3] + [one["biomass"][h] for one in state.lineages] for h in range(len(habitats))])
            if self._growth([made] + old, amounts, habitats)[1, 0] > 0:
                self._found(state, made, f"{self.planet.name} {state.origins + 1}", 1)
                state.origins += 1
                return
            state.failed_origins += 1

    def _vary(self, state, living, habitats, rng, years):
        expected = self.planet.draws["mutation_tempo"] * years / 1e6
        count = int(expected) + (rng.random() < expected % 1)
        if not count:
            return living
        weights = [sum(one["biomass"]) ** 0.25 for one in living]
        parents = rng.choices(range(len(living)), weights, k=count)
        tests = [(p, *genomes.mutate(living[p]["genome"], rng)) for p in parents]
        tests = [t for t in tests if t[2] is not None]
        if not tests:
            return living
        plans = [one["genome"] for one in living] + [t[1] for t in tests]
        biomass = np.zeros((len(habitats), len(plans)))
        for i, one in enumerate(living):
            biomass[:, i] = one["biomass"]
        biomass[:, len(living):] = 1e-3
        growth = self._growth(plans, biomass, habitats)[:, len(living):]
        done = set()
        ranked = sorted(range(len(tests)), key=lambda i: -growth[:, i].max())[:MOST_NEW]
        for (parent, child, new_plan), rates in ((tests[i], growth[:, i]) for i in sorted(ranked)):
            best = int(np.argmax(rates))
            if rates[best] < BETTER * habitats[best].death or parent in done:
                continue
            old = living[parent]
            home = old["biomass"][best]
            if not new_plan and home > 0.9 * sum(old["biomass"]):
                old["genome"] = child
                done.add(parent)
                continue
            start = [0.0] * len(habitats)
            start[best] = max(SETTLER, 1e-3 * home)
            living.append({"id": state.next_species, "parent": old["id"], "tree": old["tree"], "since": old["since"], "born": state.time, "genome": child,
                           "peak": 0.0, "biomass": start, "energy": [], "hunting": 0.0, "thrives": False})
            state.next_species += 1
        state.ancestry = state.ancestry + [one["parent"] for one in living[len(plans) - len(tests):]]
        return living

    def _spread(self, living, habitats, rng, years):
        """Currents carry a few of everything everywhere; they take hold where they can grow. A far shore is out of reach for
        most of what lives on land: unless it swims, flies or is small enough for the wind, it needs luck."""
        biomass = np.array([one["biomass"] for one in living]).T
        growth = self._growth([one["genome"] for one in living], biomass, habitats)
        apart = [h.far for h in habitats]
        for i, one in enumerate(living):
            open_to = [b <= 0 and growth[h, i] > 0 and self._linked(habitats, h, one) for h, b in enumerate(one["biomass"])]
            if any(apart) and any(open_to) and not self._crosses(one, habitats):
                here = {apart[h] for h, b in enumerate(one["biomass"]) if b > 0}
                lucky = rng.random() < -np.expm1(-CROSSES * years / 1e6)
                open_to = [yes and (apart[h] in here or lucky) for h, yes in enumerate(open_to)]
            one["biomass"] = [SETTLER if yes else b for yes, b in zip(open_to, one["biomass"])]

    @staticmethod
    def _crosses(one, habitats):
        """Whether the sea is no barrier: for what lives in it, flies over it or is blown across."""
        shape = genomes.body(one["genome"])
        if 2 * shape["body_radius"] < CARRIED or any(b > 0 and h.dry == 0 for h, b in zip(habitats, one["biomass"])):
            return True
        thick = max(h.thick for h in habitats)
        return shape["wings"] > 0 and ecology.aloft(ecology.arrays([one["genome"]])[2], 0, max(h.weight for h in habitats), thick)[0] > 0.5

    @staticmethod
    def _linked(habitats, target, one):
        """Whether water can carry this species to the target from somewhere it lives."""
        for h, amount in enumerate(one["biomass"]):
            if amount > 0 and all(x == ecology.OPEN or habitats[x].exchange > 0 or habitats[x].joined for x in (h, target)):
                return True
        return False

    def _settle(self, state, living, habitats, years):
        biomass = np.array([one["biomass"] for one in living]).T
        biomass, stock, growth, fed, hunted, rain, self.rounds, self.followed = ecology.settle(
            [one["genome"] for one in living], biomass, habitats, self.upkeep, years,
            strains.grips([one["genome"] for one in living], habitats, self.strains))
        for h, place in enumerate(state.habitats):
            if place["volume"] <= 0:
                biomass[h] = 0.0
        totals = biomass.sum(axis=0)
        ranked = sorted(range(len(living)), key=lambda i: -totals[i])[:self.most]
        keep = {i for i in ranked if totals[i] >= fewest(living[i]["genome"])}
        after, asleep, now = [], [], state.time
        for i, one in enumerate(living):
            if i in keep:
                share = biomass[:, i]
                one["biomass"] = [float(x) for x in share]
                one["peak"] = max(one["peak"], float(totals[i]))
                one["energy"] = [float((fed[:, i, k] * share).sum()) for k in range(fed.shape[2])]
                one["hunting"] = float((hunted[:, i] * share).sum())
                home = int(np.argmax(share))
                one["thrives"] = bool(growth[home, i] > -0.1 * habitats[home].death)
                after.append(one)
            elif (now - one["born"]) / (MYR / 1e6) >= REMEMBERED:
                asleep.append(one | {"died": now, "home": int(np.argmax(one["biomass"]))})
        state.lineages = after
        if asleep:
            asleep = sorted(state.sleeping + asleep, key=lambda one: one["died"])
            state.fossils = state.fossils + [self._fossil(one, one["died"], one["home"]) for one in asleep[:-MOST_ASLEEP]]
            state.sleeping = asleep[-MOST_ASLEEP:]
        state.settled = {h.name: [float(x) for x in stock[i] * (h.volume + np.array(h.air))]
                         for i, h in enumerate(habitats)} if after else {}
        state.rain = {h.name: float(rain[i]) for i, h in enumerate(habitats) if rain[i] > 0} if after else {}
        state.sent = {h.name: h.sent for h in habitats if h.name == "cold sea" and h.volume > 1 and h.sent} if after else {}
        state.followed = habitats[0].followed if after else 1.0
        state.usual = next((h.usual for h in habitats if h.name == "sunlit water" and h.volume > 1), []) if after else []

    def limit(self, state):
        life = self.planet.life
        waiting = life["origin"] and self._open(state, 1) or bool(self.planet.neighbour or self.planet.link)
        return STEP if state.lineages and life["evolves"] or waiting else float("inf")
