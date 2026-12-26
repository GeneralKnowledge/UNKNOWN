"""Command line.

  python -m planetengine run worlds/nereid.yaml [--seed 7 | --middle] [--out run.db]
  python -m planetengine many worlds/nereid.yaml --count 200
"""

import argparse

import yaml

from . import ensemble, planet
from .engine import Simulation, save


def show_years(years):
    return f"{years / 1e9:.2f} billion" if years >= 1e9 else (
        f"{years / 1e6:.1f} million" if years >= 1e6 else f"{years:,.0f}")


def main():
    parser = argparse.ArgumentParser(prog="planetengine")
    commands = parser.add_subparsers(dest="command", required=True)
    run = commands.add_parser("run", help="simulate one planet and print its history")
    run.add_argument("world")
    run.add_argument("--seed", type=int, help="instead of the seed in the file")
    run.add_argument("--middle", action="store_true", help="use the middle of every uncertain range")
    run.add_argument("--out", help="save everything to this SQLite file")
    many = commands.add_parser("many", help="simulate one planet with many seeds")
    many.add_argument("world")
    many.add_argument("--count", type=int, default=200)
    args = parser.parse_args()

    if args.command == "run":
        seed = None if args.middle else args.seed if args.seed is not None else "from file"
        result = Simulation(planet.load(args.world, seed)).run()
        for note in result.planet.notes:
            print("note:", note)
        for years, _, text in result.events:
            print(f"{show_years(years):>16} years  {text}")
        if args.out:
            save(result, args.out)
        return
    with open(args.world, encoding="utf-8") as handle:
        spec = yaml.safe_load(handle)
    results = ensemble.many(spec, args.count)
    duration = planet.build(spec, None).duration_years
    for key, text in (("ocean_ends", "still has an ocean"), ("contact_ends", "ocean still touches rock")):
        for share in (0.2, 0.4, 0.6, 0.8, 1.0):
            years = duration * share
            print(f"{show_years(years):>16} years  {text}: {ensemble.share_alive(results, key, years):.0%}")
    for share in (0.1, 0.2, 0.4, 0.6, 0.8, 1.0):
        print(f"{show_years(duration * share):>16} years  something alive: "
              f"{ensemble.share_living(results, duration * share):.0%}")
    for name, value in ensemble.influence(results, "ocean_ends", duration).items():
        print(f"{name:>28}  pull on how long the ocean lasts: {value:+.2f}")


if __name__ == "__main__":
    main()
