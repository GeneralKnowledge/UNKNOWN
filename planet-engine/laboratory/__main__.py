"""python -m laboratory make|run|status|pause|resume|report|more|add FOLDER, or: python -m laboratory ask "words" [--into FOLDER]"""

import argparse
import json
from collections import Counter

import yaml

from . import discovery, request, scenarios
from .universe import Universe


def main():
    parser = argparse.ArgumentParser(prog="laboratory", description="Many worlds at once, and what was unusual about them")
    parser.add_argument("what", choices=("make", "run", "status", "pause", "resume", "report", "more", "add", "scenarios", "ask"))
    parser.add_argument("folder", nargs="?", default="universes/first")
    parser.add_argument("--seed", type=int, default=1, help="of the experiment: which worlds are tried")
    parser.add_argument("--worlds", type=int, default=50)
    parser.add_argument("--histories", type=int, default=3, help="of each world")
    parser.add_argument("--only", nargs="*", help="scenarios to use, all by default")
    parser.add_argument("--world", type=int, help="act on one world")
    parser.add_argument("--file", help="a planet specification to add")
    parser.add_argument("--workers", type=int)
    parser.add_argument("--into", help="with ask: the universe that the planet joins")
    args = parser.parse_args()
    if args.what == "scenarios":
        for one in scenarios.load_all().values():
            print(f"{one['id']:20} {one['question']}" + (f"\n{'':20} waits for: {one['waits_for']}" if "waits_for" in one else ""))
        return
    if args.what == "ask":
        answer = request.understand(args.folder)
        for title, key in (("Assumed", "assumed"), ("Not possible yet", "not_yet")):
            for line in answer[key]:
                print(f"{title}: {line}")
        if answer["refused"]:
            print("No planet:", answer["refused"])
            return
        print(yaml.safe_dump(answer["spec"], sort_keys=False))
        if args.into:
            print("world", Universe(args.into).add_world({"name": args.folder[:40], **answer["spec"]}, histories=args.histories))
        return
    if args.what == "make":
        universe = Universe.create(args.folder, args.seed, args.worlds, args.histories, only=args.only, workers=args.workers)
    else:
        universe = Universe(args.folder)
    if args.what == "run":
        universe.run(args.workers)
    if args.what == "pause":
        universe.pause(args.world)
    if args.what == "resume":
        universe.resume(args.world)
    if args.what == "more":
        universe.more_histories([args.world] if args.world else [w["id"] for w in universe.worlds()], args.histories)
    if args.what == "add":
        with open(args.file, encoding="utf-8") as handle:
            print("world", universe.add_world(yaml.safe_load(handle), histories=args.histories))
    if args.what == "report":
        for find in discovery.report(universe)["finds"]:
            print(f"{find['signal']:18} world {find['world']:02d}, history {find['number']}: {find['text']}")
        return
    rows = universe.histories()
    print(json.dumps(Counter(row["status"] for row in rows)), f"{sum(row['share'] for row in rows) / max(1, len(rows)):.0%} of all simulated time done")
    for row in rows:
        if row["problem"]:
            print(row["world"], row["number"], row["problem"].strip().splitlines()[-1])


if __name__ == "__main__":
    main()
