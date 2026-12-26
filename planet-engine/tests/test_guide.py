"""The guide for people who extend this must stay true: every planet in it is built, and one is run."""

import re
from pathlib import Path

import pytest
import yaml

from planetengine import planet
from planetengine.engine import Simulation

GUIDE = (Path(__file__).resolve().parent.parent / "EXTENDING.md").read_text(encoding="utf-8")
PLANETS = {spec["planet"]["name"]: spec for spec in map(yaml.safe_load, re.findall(r"```yaml\n(.*?)```", GUIDE, re.S))}


@pytest.mark.parametrize("name", PLANETS)
def test_every_planet_in_the_guide_can_exist(name):
    assert planet.build(PLANETS[name]).name == name


def test_a_creature_from_the_guide_is_there_at_the_start():
    spec = {"planet": {**PLANETS["My zoo"]["planet"], "simulation": {"duration_years": 1e5, "random_seed": 1}}}
    run = Simulation(planet.build(spec)).run(samples=12)
    assert "eight-legged hunter" in {one.get("given") for sample in run.samples for one in sample["lineages"]}


def test_the_guide_names_every_kind_of_disaster():
    from planetengine.modules.disasters import KINDS
    assert all(f"`{kind}`" in GUIDE for kind in KINDS)
