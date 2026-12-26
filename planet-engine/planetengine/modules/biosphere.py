"""Life through deep time: first cells, new variants, spread, extinction.

A lineage here is a species: all cells sharing one plan of parts and nearly the same numbers. Small changes
that beat their parent where it lives replace it, so a species drifts. A change of plan, or a variant that
does best somewhere the parent does not live, founds a new species. No new life starts while old life is there
to eat it.
"""

import random

import numpy as np

from ..constants import MYR
from ..life import ecology, genome as genomes
from ..life.chemicals import COUNT, HYDROGEN
from ..life.habitat import Habitat

STEP = 1.0 * MYR
MOST_SPECIES = 16
MOST_NEW = 6           # variants that may take hold in one step, the fastest growing ones
REMEMBERED = 5e6        # years a species must last to enter the fossil record
SETTLER = 10 * ecology.GONE
REST = 100.0           # million years that sleeping cells last in mud: some woke after 101.5 (Morono et al. 2020)
MOST_ASLEEP = 24
MOST_WAKING = 2         # in one step, the fastest growing ones
BETTER = 0.01           # growth a variant needs to count as an improvement, as a share of the usual deaths there


class Biosphere:
    writes = ("settled", "rain", "lineages", "sleeping", "fossils", "next_species", "ancestry", "failed_origins")

    def __init__(self, planet):
        self.planet = planet
        self.upkeep = planet.draws["upkeep"]

    def start(self, state):
        pass

    def step(self, state, dt):
        years = dt / (MYR / 1e6)
        if years == 0:
            return
        # Life that is given to a planet arrives as soon as the vents have something to live on.
        if self.planet.life["present"] and state.next_species == 1 and self._open(state, 1) and state.stocks["vents"][HYDROGEN] > 0:
            self._first(state, random.Random(f"{self.planet.luck}:first"), tries=1000)
        rng = random.Random(f"{self.planet.luck}:{state.time:.9e}")
        self._wake(state)
        if not state.lineages:
            state.settled, state.rain = {}, {}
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
        self._spread(living, habitats)
        self._settle(state, living, habitats, years)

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
                out.append(Habitat(**{**h, "stock": stock}))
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

    @staticmethod
    def _fossil(one, died, home):
        return {k: one[k] for k in ("id", "parent", "born", "peak", "genome", "energy", "hunting")} | {"died": died, "home": home}

    def _growth(self, plans, biomass, habitats):
        """Growth of each genome in each habitat as things stand, nothing moved."""
        return ecology.look(plans, biomass, habitats, self.upkeep)

    def _first(self, state, rng, tries):
        """Try random first cells at the vents."""
        habitats = self._habitats(state)
        for _ in range(tries):
            made = genomes.random_first(rng, habitats[1].temperature)
            growth = self._growth([made], np.full((len(habitats), 1), 1e-3), habitats)
            if growth[1, 0] > 0:
                state.lineages = [{"id": state.next_species, "parent": 0, "born": state.time, "genome": made, "peak": 0.0,
                                   "biomass": [SETTLER if h == 1 else 0.0 for h in range(len(habitats))], "energy": [], "hunting": 0.0, "thrives": False}]
                state.next_species += 1
                state.ancestry = state.ancestry + [0]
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
            living.append({"id": state.next_species, "parent": old["id"], "born": state.time, "genome": child,
                           "peak": 0.0, "biomass": start, "energy": [], "hunting": 0.0, "thrives": False})
            state.next_species += 1
        state.ancestry = state.ancestry + [one["parent"] for one in living[len(plans) - len(tests):]]
        return living

    def _spread(self, living, habitats):
        """Currents carry a few of everything everywhere; they take hold where they can grow."""
        biomass = np.array([one["biomass"] for one in living]).T
        growth = self._growth([one["genome"] for one in living], biomass, habitats)
        for i, one in enumerate(living):
            one["biomass"] = [b if b > 0 or growth[h, i] <= 0 or not self._linked(habitats, h, one) else SETTLER
                              for h, b in enumerate(one["biomass"])]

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
            [one["genome"] for one in living], biomass, habitats, self.upkeep, years)
        for h, place in enumerate(state.habitats):
            if place["volume"] <= 0:
                biomass[h] = 0.0
        totals = biomass.sum(axis=0)
        ranked = sorted(range(len(living)), key=lambda i: -totals[i])[:MOST_SPECIES]
        keep = {i for i in ranked if totals[i] >= ecology.GONE}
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

    def limit(self, state):
        life = self.planet.life
        waiting = life["origin"] and self._open(state, 1)
        return STEP if state.lineages and life["evolves"] or waiting else float("inf")
