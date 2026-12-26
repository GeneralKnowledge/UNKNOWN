"""Viruses and parasites: what lives on one kind of host, spreads from body to body and may kill.

They are followed as strains, not as bodies with a chemistry of their own, and they hold no matter worth counting. A strain is:
  key        two numbers that must fit the host's `lock`, the surface it has to recognise. Locks drift with every mutation and
             pass from parent to child, so relatives share their diseases
  breadth    how loosely the key fits. A strain that takes many hosts takes each less well
  suits      how complex a host it is made for, as the number of cells (logarithm to the base 10). What lives in a germ is lost in an animal
  harm       how fast it uses its host up. More harm sends out more offspring, for a shorter time
A body can carry `guard`, an immune system. It costs upkeep like nerve, blocks part of the infections and ends the rest sooner.

A strain lasts only where hosts live close enough together: on average each infected body must infect another. Above that density
the share that is ill rises, which holds down whatever is most common. Nothing here decides how harmful a strain becomes:
the variants that spread best replace the others.

Contact in water is that of a drifting particle meeting a body: 1e3 to 1e4 cells in a millilitre for a germ, near the 1e3 at which viruses of a
common sea bacterium take off (Suttle 2007). Kills are set so that a heavily hit germ loses what viruses are measured to take of all
of them, about a fifth a day at most. All about large bodies is order of magnitude: contact, days ill, share that dies.
"""

import math

import numpy as np

from . import ecology
from .genome import body, total

DRIFTS = 4e-12                   # m2/s, how fast a virus of 60 nm wanders in water
FADES = 365.0                    # per year: a virus lasts about a day in sunlit water
ARRIVE = 50.0                    # offspring of one infected cell; counted in infecting doses for a larger body
KILLS = 50.0                     # per year for single cells when nearly all are infected with a strain of harm 1
SLOWER = 0.25                    # how that falls with the number of cells in a body
ILL = 0.05                       # years that a large body passes it on
CATCHES = 0.1                    # chance that a meeting does. Assumed
WINDS = 0.01                     # m/s, how fast it moves between bodies that stand still. Assumed
ABOUT = 0.1                      # share of the time that animals move about. Assumed
VARIETIES, FEW = 100.0, 1e3      # a species of germs stands for many varieties, each with its own virus; bodies of many cells do not
GUARD = 0.02                     # amount of guard that halves infections. Assumed
STRANGE = 3.0                    # powers of ten between the cells of one host and another that make it e times harder. Assumed
LOOSE = 0.5                      # breadth at which a strain takes each host half as well. Assumed
STAYS, SPARES, ENTERS = 20.0, 0.05, 1e3     # a parasite against a virus: longer in its host, share of the harm; cells of a body that has room for one
MOST = 20                        # strains followed
APPEARS = 0.3                    # new strains in a million years on a host that has none. Unknown, assumed
TRIES, LEAPS = 4, 3              # variants tried in one step, and attempts at another host


def fit(strain, genome):
    """How well the key fits this host's lock, from 0 to 1."""
    lock = genome.get("lock", (0.0, 0.0))
    apart = sum((a - b) ** 2 for a, b in zip(strain["key"], lock))
    strange = (strain["suits"] - math.log10(body(genome)["cells"])) / STRANGE
    return math.exp(-apart / (2 * strain["breadth"] ** 2) - strange**2) / (1 + (strain["breadth"] / LOOSE) ** 2)


def spreads(strain, genome):
    """New infections against the best a strain could do in an unguarded host. A guard ends an illness early, so that a strain
    must hurry: harm and offspring come faster."""
    guard = total(genome, "guard") / GUARD
    ends = 1 + guard
    return fit(strain, genome) / (1 + guard) * 4 * strain["harm"] / (strain["harm"] + ends) ** 2


def crowd(genome, place):
    """mol of carbon of this host, in this place, at which one infection leads to just one more."""
    shape = body(genome)
    big, cells = shape["body_radius"], shape["cells"]
    each = cells * 4 / 3 * math.pi * genome["radius"] ** 3 * ecology.CARBON_DENSITY
    speed = shape["speed"] * ABOUT
    if place.dry and cells > FEW and place.lit_area:                 # over the ground
        meets = 4 * big * max(speed, WINDS) * ecology.SECONDS
        bodies = place.lit_area / (meets * ILL * CATCHES)
    else:                                                            # through the water
        meets = (4 * math.pi * big * DRIFTS + math.pi * big**2 * (speed + ecology.DRIFT)) * ecology.SECONDS
        bodies = place.volume * FADES / (meets * ARRIVE)
    return bodies * each * (1 + (VARIETIES - 1) / (1 + cells / FEW))


def grips(genomes, habitats, strains):
    """For the solver: how much each mol of each host does for each strain, by habitat, and what the strain does to it, per year."""
    grip, kills = np.zeros((len(habitats), len(genomes), len(strains))), np.zeros((len(genomes), len(strains)))
    for i, genome in enumerate(genomes if strains else []):
        cells, crowds = body(genome)["cells"], None
        for s, strain in enumerate(strains):
            fits = spreads(strain, genome)
            parasite = strain["kind"] == "parasite"
            if fits < 1e-6 or parasite and cells < ENTERS:
                continue
            crowds = crowds or [crowd(genome, h) if h.volume > 1 else 0.0 for h in habitats]
            for h, enough in enumerate(crowds):
                grip[h, i, s] = fits * (STAYS if parasite else 1.0) / enough if enough else 0.0
            blocked = 1 + total(genome, "guard") / GUARD
            kills[i, s] = KILLS * cells**-SLOWER * strain["harm"] * fit(strain, genome) / blocked * (SPARES if parasite else 1.0)
    return grip, kills


def carry(strain, genomes, biomass, habitats):
    """(new infections for each old one where it does best, share of that owed to each host)."""
    grip = grips(genomes, habitats, [strain])[0][:, :, 0]
    each = grip * biomass
    best = int(np.argmax(each.sum(axis=1)))
    whole = float(each[best].sum())
    return whole, each[best] / whole if whole > 0 else each[best]


def evolve(strains, living, habitats, now, number, rng, years):
    """One step in the life of the strains: they adapt, leap to other hosts, appear and die out. Returns (strains, next number, news)."""
    genomes, biomass = [one["genome"] for one in living], np.array([one["biomass"] for one in living]).T
    out, news = [], []
    if not living:
        return [], number, [{"what": "gone", "strain": one} for one in strains]
    for strain in strains:
        strain = dict(strain)
        whole, shares = carry(strain, genomes, biomass, habitats)
        for _ in range(TRIES):
            other = _varied(strain, rng, 0.15)
            more, theirs = carry(other, genomes, biomass, habitats)
            if more > 1.01 * whole:
                strain, whole, shares = other, more, theirs
        if whole < 1 - ecology.CATCHING:
            news.append({"what": "gone", "strain": strain})
            continue
        strain.update(spread=whole, host=living[int(np.argmax(shares))]["id"], hosts=int((shares > 0.05).sum()))
        out.append(strain)
        for _ in range(LEAPS):
            other = _varied(strain, rng, 1.0)
            more, theirs = carry(other, genomes, biomass, habitats)
            host = living[int(np.argmax(theirs))]["id"]
            if more >= 1 and host != strain["host"] and not any(x["host"] == host and x["kind"] == strain["kind"] for x in strains + out):
                other.update(id=number, parent=strain["id"], born=now, spread=more, host=host, hosts=int((theirs > 0.05).sum()))
                news.append({"what": "leap", "strain": other, "from": strain["host"]})
                out.append(other)
                number += 1
                break
    for one in living:
        for kind in ("virus", "parasite"):
            if rng.random() < -math.expm1(-APPEARS * years / 1e6) and not any(x["host"] == one["id"] and x["kind"] == kind for x in out):
                made = {"id": number, "parent": 0, "kind": kind, "key": [x + rng.gauss(0, 0.1) for x in one["genome"].get("lock", (0.0, 0.0))],
                        "suits": math.log10(body(one["genome"])["cells"]), "breadth": 0.2 * math.exp(rng.gauss(0, 0.5)), "harm": math.exp(rng.gauss(0, 1.0)), "born": now}
                whole, shares = carry(made, genomes, biomass, habitats)
                if whole >= 1:
                    made.update(spread=whole, host=living[int(np.argmax(shares))]["id"], hosts=int((shares > 0.05).sum()))
                    out.append(made)
                    news.append({"what": "new", "strain": made})
                    number += 1
    # Two strains of a kind cannot share their main host for long: the one that spreads better takes all.
    kept = {}
    for one in sorted(out, key=lambda x: -x["spread"]):
        kept.setdefault((one["host"], one["kind"]), one)
    kept = sorted(kept.values(), key=lambda x: -x["spread"])[:MOST]
    ids = {one["id"] for one in kept}
    return sorted(kept, key=lambda x: x["id"]), number, [one for one in news if one["what"] == "gone" or one["strain"]["id"] in ids]


def _varied(strain, rng, far):
    return strain | {"key": [x + rng.gauss(0, far) for x in strain["key"]], "suits": max(0.0, strain["suits"] + rng.gauss(0, 2 * far)),
                     "breadth": min(3.0, max(0.05, strain["breadth"] * math.exp(rng.gauss(0, 0.2)))),
                     "harm": min(20.0, max(0.01, strain["harm"] * math.exp(rng.gauss(0, 0.3))))}
