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
from ..life.chemicals import CARBON_DIOXIDE, COUNT, METHANE, ORGANIC, SULPHATE, SULPHIDE
from ..life.habitat import Habitat
from .ocean import advance

STEP = 1.0 * MYR
MOST_SPECIES = 32
REMEMBERED = 5e6        # years a species must last to enter the fossil record
SETTLER = 10 * ecology.GONE
ELEMENTS = ((METHANE, CARBON_DIOXIDE, ORGANIC), (SULPHIDE, SULPHATE))  # carriers of carbon, of sulphur
BETTER = 1e-3           # growth per year a variant needs to count as an improvement


class Biosphere:
    writes = ("made", "taken", "lineages", "fossils", "next_species", "ancestry", "failed_origins")

    def __init__(self, planet):
        self.planet = planet
        self.upkeep = planet.draws["upkeep"]

    def start(self, state):
        if self.planet.life["present"]:
            self._first(state, random.Random(f"{self.planet.seed}:first"), tries=1000)

    def step(self, state, dt):
        years = dt / (MYR / 1e6)
        if years == 0:
            return
        rng = random.Random(f"{self.planet.seed}:{state.time:.9e}")
        if not state.lineages:
            state.made, state.taken = {}, {}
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
                stock = [max(1e-15, x / volume) for x in state.stocks[h["name"]]]
                out.append(Habitat(h["name"], h["temperature"], volume, h["exchange"], stock, h["inflow"], h["loss"]))
            else:
                out.append(Habitat(h["name"], 273.0, 1.0, 0.0, [1e-15] * COUNT, [0.0] * COUNT, h["loss"]))
        if state.habitats[0]["volume"] <= 0:
            for h in out:
                h.exchange = 0.0
        return out

    def _growth(self, plans, biomass, habitats):
        """Growth of each genome in each habitat as things stand, nothing moved."""
        return ecology.settle(plans, biomass, habitats, self.upkeep, 1.0, most=1)[2]

    def _first(self, state, rng, tries):
        """Try random first cells at the vents."""
        habitats = self._habitats(state)
        for _ in range(tries):
            made = genomes.random_first(rng, habitats[1].temperature)
            growth = self._growth([made], np.full((len(habitats), 1), 1e-3), habitats)
            if growth[1, 0] > 0:
                state.lineages = [{"id": state.next_species, "parent": 0, "born": state.time, "genome": made, "peak": 0.0,
                                   "biomass": [0.0, SETTLER, 0.0], "energy": [], "hunting": 0.0, "thrives": False}]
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
        for (parent, child, new_plan), rates in zip(tests, growth.T):
            best = int(np.argmax(rates))
            if rates[best] < BETTER or parent in done:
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
            if amount > 0 and all(x == ecology.OPEN or habitats[x].exchange > 0 for x in (h, target)):
                return True
        return False

    def _settle(self, state, living, habitats, years):
        biomass = np.array([one["biomass"] for one in living]).T
        biomass, _, growth, made, taken, fed, hunted, _ = ecology.settle(
            [one["genome"] for one in living], biomass, habitats, self.upkeep, years)
        for h, place in enumerate(state.habitats):
            if place["volume"] <= 0:
                biomass[h] = 0.0
        totals = biomass.sum(axis=0)
        ranked = sorted(range(len(living)), key=lambda i: -totals[i])[:MOST_SPECIES]
        keep = {i for i in ranked if totals[i] >= ecology.GONE}
        after, fossils, now = [], [], state.time
        for i, one in enumerate(living):
            if i in keep:
                share = biomass[:, i]
                one["biomass"] = [float(x) for x in share]
                one["peak"] = max(one["peak"], float(totals[i]))
                one["energy"] = [float((fed[:, i, k] * share).sum()) for k in range(fed.shape[2])]
                one["hunting"] = float((hunted[:, i] * share).sum())
                home = int(np.argmax(share))
                one["thrives"] = bool(growth[home, i] > -0.1 * ecology.DEATH)
                after.append(one)
            elif (now - one["born"]) / (MYR / 1e6) >= REMEMBERED:
                fossils.append({k: one[k] for k in ("id", "parent", "born", "peak", "genome", "energy", "hunting")}
                               | {"died": now, "home": int(np.argmax(one["biomass"]))})
        state.lineages = after
        if fossils:
            state.fossils = state.fossils + fossils
        state.made = {h.name: [float(x) for x in made[i]] for i, h in enumerate(habitats)} if after else {}
        state.taken = {h.name: [float(x) for x in taken[i]] for i, h in enumerate(habitats)} if after else {}
        if after:
            self._close_books(state, years)

    @staticmethod
    def _close_books(state, years):
        """Life may not create or destroy matter. Populations are only nearly settled, so what it gives off can
        miss what it takes by a few per cent; the difference goes to the lasting gases first."""
        for _ in range(12):
            after = advance(state.stocks, state.habitats, state.made, state.taken, years)
            worst = 0.0
            for i, h in enumerate(state.habitats):
                made, taken = list(state.made[h["name"]]), state.taken[h["name"]]
                if h["volume"] <= 0:
                    continue
                for carriers in ELEMENTS:
                    missing = sum(taken[c] * after[i, c] - made[c] for c in carriers)
                    worst = max(worst, abs(missing) / (sum(made[c] for c in carriers) + 1.0))
                    for c in carriers:
                        change = max(missing, -made[c])
                        made[c] += change
                        missing -= change
                state.made = {**state.made, h["name"]: made}
            if worst < 1e-4:
                break

    def limit(self, state):
        life = self.planet.life
        waiting = life["origin"] and self._open(state, 1)
        return STEP if state.lineages and life["evolves"] or waiting else float("inf")
