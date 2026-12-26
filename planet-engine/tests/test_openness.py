"""Checks on the four measures of whether evolution keeps inventing."""

import copy
import math
from types import SimpleNamespace

import pytest
from test_founders import garden

from laboratory import openness
from planetengine.engine import Simulation


@pytest.fixture(scope="module")
def world():
    return garden(1.2e7, seed=2)


@pytest.fixture(scope="module")
def run(world):
    return Simulation(world).run(samples=16)


def test_the_measures_hang_together(world, run):
    found = openness.measure(world, run)
    assert len(found["years"]) >= 4 and found["designs"] == sum(found["novelty"])
    assert all(new <= changed for new, changed in zip(found["novelty"], found["change"]))
    assert found["novelty"][0] == found["change"][0]
    assert 3 <= max(found["complexity"]) <= 20 and max(found["ecology"]) <= math.log2(200)


def test_a_world_that_stands_still_invents_nothing(world, run):
    still = []
    for k in range(8):
        sample = copy.copy(run.samples[-1])
        sample["time"] = run.samples[0]["time"] + k * 4e6 * openness.YEAR
        still.append(sample)
    found = openness.measure(world, SimpleNamespace(samples=still))
    assert found["novelty"][0] > 0 and sum(found["novelty"][1:]) == sum(found["change"][1:]) == 0
    assert found["pace"] == "stopped"


def test_a_part_that_does_nothing_is_not_counted(world, run):
    sample = copy.deepcopy(run.samples[-1])
    one = max(sample["lineages"], key=lambda x: sum(x["biomass"]))
    before = openness.designs(world, sample, {one["id"]})[one["id"]]
    one["genome"]["parts"].append({"kind": "armour", "amount": 1e-9})
    assert openness.designs(world, sample, {one["id"]})[one["id"]] == before
    assert before[0]                                               # what feeds it does count


def test_too_short_a_history_gives_no_answer(world, run):
    assert openness.measure(world, SimpleNamespace(samples=run.samples[:3])) is None
