"""Viruses and parasites: they need crowds and the right key, and nobody tells them how harmful to be."""

import random

import numpy as np
import pytest

from planetengine.engine import Simulation
from planetengine.life import ecology, founders, strains
from planetengine.life.habitat import Habitat
from test_founders import garden

SEA = dict(name="sunlit water", temperature=298.0, volume=3e16, exchange=0.0, stock=[1e-9, 2.0, 1e-9, 28.0, 1e-9, 0.1, 0.2, 1e-3, 1e-9],
           inflow=[0.0] * 9, loss=[0.0] * 9, light=100.0, lit_area=3e14, death=12.0)
GERM = founders.genome({"name": "x", "size": 1e-6, "light": 0.1, "intake": 0.05}, 298.0)


def strain(**given):
    return {"id": 1, "kind": "virus", "key": list(GERM["lock"]), "suits": 0.0, "breadth": 0.2, "harm": 1.0} | given


def test_crowds_fall_ill_and_the_few_do_not():
    sea = Habitat(**SEA)
    enough = strains.crowd(GERM, sea)
    germs = enough / 100 / (4 / 3 * np.pi * GERM["radius"] ** 3 * ecology.CARBON_DENSITY) / sea.volume / 1e6
    assert 1e2 < germs < 1e5                                       # of one variety in a millilitre
    ill = strains.grips([GERM], [sea], [strain()])
    for mass, change in ((0.1 * enough, 0.0), (100 * enough, -strains.KILLS)):
        with_, without = (ecology.look([GERM], [[mass]], [sea], 40.0, x)[0, 0] for x in (ill, None))
        assert with_ - without == pytest.approx(change, abs=0.2 * strains.KILLS)


def test_a_key_must_fit():
    other = GERM | {"lock": [x + 1.0 for x in GERM["lock"]]}
    assert strains.fit(strain(), other) < 1e-3 * strains.fit(strain(), GERM)
    loose = strain(breadth=1.0)
    assert strains.fit(loose, other) > 0.1 * strains.fit(loose, GERM) and strains.fit(loose, GERM) < strains.fit(strain(), GERM)


def test_defences_help_and_make_strains_hurry():
    guarded = GERM | {"parts": GERM["parts"] + [{"kind": "guard", "amount": 0.04}]}
    sea, harms = Habitat(**SEA), np.geomspace(0.05, 20, 200)
    best = [harms[int(np.argmax([strains.spreads(strain(harm=x), one) for x in harms]))] for one in (GERM, guarded)]
    assert best[0] == pytest.approx(1.0, rel=0.1) and best[1] > 2 * best[0]
    kills = strains.grips([GERM, guarded], [sea], [strain()])[1][:, 0]
    assert kills[1] < 0.5 * kills[0]


def test_strains_live_and_die_with_their_hosts():
    end = Simulation(garden(4e6, viruses=True)).run(samples=4).final
    alive = {one["id"] for one in end.lineages}
    assert {"virus", "parasite"} <= {one["kind"] for one in end.strains}
    assert all(one["host"] in alive and one["spread"] >= 0.9 for one in end.strains)
    assert strains.evolve(end.strains, [], [], 0.0, 1, random.Random(1), 1e6)[0] == []
    assert not Simulation(garden(1e6, viruses=False)).run(samples=2).final.strains
