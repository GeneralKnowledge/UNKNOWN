"""Writes a universe for the web page: python tools/export_universe.py universes/first [viewer/data/universe]

index.json   all worlds in brief, every history's profile, and the finds
NN.json      the full histories of one world, read when somebody opens it
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from laboratory import discovery, scenarios  # noqa: E402
from laboratory.universe import Universe  # noqa: E402
from planetengine import planet, record  # noqa: E402

TURNS = ["life", "light", "light 5", "oxygen", "hunters", "visible", "metre", "settles land", "land bodies", "settles high ground", "settles clouds", "settles cold sea", "settles far land", "roles", "plague", "plague fatal", "disaster eruption", "recovered", "flight", "legs", "arms", "back to sea", "life ends",
         "life again", "snowball", "snowball ends", "openings", "sealed", "frozen", "steam", "impact deadly", "strangers", "seeded", "takeover"]      # shown on the strips


def looks(run):
    """How the planet looks from afar at the end, and through time in 60 steps: temperature, ice, water."""
    names = {name: track for name, track in zip(run["fields"], run["tracks"])}
    picks = [round(i * (len(run["years"]) - 1) / 59) for i in range(60)]
    ice = names.get("ice_cover") or [1.0 if thick > 0 else 0.0 for thick in names["ice_thickness"]]
    return {"years": [run["years"][i] for i in picks], "warm": [round(names["surface_temperature"][i]) for i in picks],
            "ice": [round(ice[i], 2) for i in picks], "sea": [round(names["ocean_depth"][i]) for i in picks]}


def main():
    universe = Universe(sys.argv[1])
    out = Path(sys.argv[2] if len(sys.argv) > 2 else "viewer/data/universe")
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.json"):
        old.unlink()
    about, told = universe.about(), discovery.report(universe)
    profiles = {(h["world"], h["number"]): h["profile"] for h in told["histories"]}
    digests = {(d["world"], d["number"]): d for d in universe.digests()}
    rows, worlds = universe.histories(), []
    for one in universe.worlds():
        world, mine = planet.build(one["spec"]), [r for r in rows if r["world"] == one["id"]]
        entry = {"id": one["id"], "scenario": one["scenario"], "spec": one["spec"], "chosen": one["provenance"]["chosen"], "candidate": one["provenance"].get("candidate"),
                 "gravity": round(world.gravity / 9.82, 2), "radius": round(world.radius / 6.371e6, 2),
                 "sunlight": record.short(world.star["mass"] ** 3.5 / world.star["distance"] ** 2) if world.star else 0, "histories": []}
        full = []
        for row in mine:
            brief = {"number": row["number"], "seed": row["seed"], "status": row["status"], "share": round(row["share"], 2)}
            if row["status"] == "done":
                d, run = digests[row["world"], row["number"]], universe.full(row["world"], row["number"])
                full.append(run)
                brief |= {"source": row["source"], "life": d["facts"]["life"], "alive_years": record.short(d["alive_years"]), "count": d["count"] if d["facts"]["life"] else 0,
                          "ends_alive": d["living"][-1] > 0, "largest": max((s["size"] for s in d["species"].values()), default=0),
                          "events": {k: [record.short(t, 4) for t in d["events"][k]][:12] for k in TURNS if k in d["events"]},
                          "profile": {k: [v["rank"], v["text"], v["years"] and record.short(v["years"], 5)] for k, v in profiles[row["world"], row["number"]].items()}}
                entry.setdefault("looks", looks({**run, "fields": record.fields(world)}))
            entry["histories"].append(brief)
        worlds.append(entry)
        if full:
            (out / f"{one['id']}.json").write_text(json.dumps({"about": record.about(world), "runs": full}, separators=(",", ":")))
    listed = [{k: s.get(k) for k in ("id", "name", "question", "waits_for")} for s in scenarios.load_all().values() if not s.get("apart")]
    index = {"about": {k: about[k] for k in ("experiment_seed", "candidates", "refused", "engine", "made")}, "signals": told["signals"], "scenarios": listed, "finds": told["finds"]}
    head = json.dumps(index, separators=(",", ":"))[:-1]
    lines = ",\n".join(json.dumps(w, separators=(",", ":")) for w in worlds)
    (out / "index.json").write_text(f'{head},"worlds":[\n{lines}\n]}}\n')
    print(f"{len(worlds)} worlds, {len(digests)} finished histories, {sum(p.stat().st_size for p in out.glob('*.json')) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
