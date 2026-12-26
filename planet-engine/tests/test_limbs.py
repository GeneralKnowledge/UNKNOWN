"""Checks on limbs: their genes hold only number, length, flatness and stiffness; what they are good for has to follow."""

import random

import pytest
from test_heights import beast

from planetengine.life import ecology, genome


def with_limbs(size, count, long, flat, stiff, amount=0.08, **more):
    animal = beast(size, **more)
    return {**animal, "parts": animal["parts"] + [{"kind": "limb", "amount": amount, "count": count, "long": long, "flat": flat, "stiff": stiff}]}


def on_land(animal, weight=9.82):
    speed, cost = ecology.stride(ecology.arrays([animal])[2], 0, weight)
    return speed, cost


def test_stiff_legs_carry_and_soft_ones_do_not():
    bare, legged, soft = (on_land(x) for x in (beast(0.1, speed=0.3), with_limbs(0.1, 6, 2, 0, 1, speed=0.3), with_limbs(0.1, 6, 2, 0, 0, speed=0.3)))
    assert legged[1] < bare[1] / 4 and legged[0] > 5 * bare[0]
    assert soft == pytest.approx(bare)


def test_legs_too_long_or_too_loaded_give_way():
    assert on_land(with_limbs(3.0, 4, 1, 0, 1, 0.2))[1] < on_land(with_limbs(3.0, 4, 10, 0, 1, 0.2))[1]
    heavy = with_limbs(6.0, 4, 2, 0, 1, 0.1)
    assert on_land(heavy, 30.0)[0] < on_land(heavy, 2.0)[0]


def test_few_feet_need_senses():
    def blind(count):
        animal = with_limbs(0.1, count, 2, 0, 1)
        return {**animal, "parts": [p for p in animal["parts"] if p["kind"] != "sensor"]}
    assert on_land(blind(2))[1] > on_land(blind(6))[1]
    assert on_land(with_limbs(0.1, 2, 2, 0, 1))[1] < on_land(blind(2))[1]


def test_blades_push_water_and_arms_hold():
    def cost(animal):
        return ecology.upkeep(ecology.arrays([animal])[2], 0, 40.0, 0.3)[0]
    stubby = {"long": 1.0}
    assert cost(with_limbs(0.3, 4, 1, 1, 0.5, speed=2.0) | stubby) < cost(beast(0.3, speed=2.0) | stubby) < cost(with_limbs(0.3, 4, 1, 0, 1, speed=2.0) | stubby)
    prey = beast(0.06)
    def bite(eater):
        pairs, _, traits, _ = ecology.arrays([prey, eater])
        return ecology.facts_of(pairs, traits, 298.0, 1.0, 1.0, 0.0, 0.0, 0.3, 40.0, ecology.np.zeros((3, 2)), ecology._DONOR)[1][1, 0].sum()
    assert bite(with_limbs(0.1, 8, 3, 0, 0)) > 3 * bite(beast(0.1))


def test_limbs_mutate_within_bounds():
    rng, one = random.Random(3), with_limbs(0.1, 4, 1, 0.5, 0.5)
    seen = set()
    for _ in range(3000):
        one = genome.mutate(one, rng)[0] if len(one["parts"]) > 4 else with_limbs(0.1, 4, 1, 0.5, 0.5)
        for p in one["parts"]:
            if p["kind"] == "limb":
                assert 1 <= p["count"] <= genome.MOST_LIMBS and 0 <= p["flat"] <= 1 and 0 <= p["stiff"] <= 1 and p["long"] <= genome.LONGEST_LIMB
                seen.add(p["count"])
        one["parts"] = one["parts"][:15]
    assert len(seen) > 5
