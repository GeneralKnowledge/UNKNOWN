"""The experiment manager: a universe is a folder that holds many worlds and several histories of each.

universe.db   what was asked, every world with its full specification, and how each history is getting on
paused/       histories that are part way: enough to carry on exactly
histories/    finished histories: what the viewer shows, and what the discovery engine compares

Worlds are run a slice at a time. After each slice the history is saved, so a run can be paused, or its computer
switched off, and it carries on as if nothing had happened.
"""

import gzip
import hashlib
import json
import os
import pickle
import random
import sqlite3
import time
import traceback
from multiprocessing import get_context
from pathlib import Path

from planetengine import __version__, planet, record
from planetengine.constants import YEAR
from planetengine.engine import Simulation

from . import digest, scenarios

SLICE = 20.0                 # seconds between saves
LUCKY_SHARE = 0.3            # of the worlds are taken blindly, so that a cheap first look can never rule out a kind of world
ROOT = Path(__file__).resolve().parent.parent


def fingerprint():
    """A short code for the exact source that makes the histories."""
    code = hashlib.sha256()
    for path in sorted((ROOT / "planetengine").rglob("*.py")):
        code.update(path.read_bytes())
    return code.hexdigest()[:12]


class Universe:
    def __init__(self, folder):
        self.folder = Path(folder)
        if not (self.folder / "universe.db").exists():
            raise FileNotFoundError(f"{folder} is not a universe; make one first")

    def db(self):
        base = sqlite3.connect(self.folder / "universe.db", timeout=60, isolation_level=None)
        base.row_factory = sqlite3.Row
        return base

    def ask(self, sql, values=()):
        base = self.db()
        try:
            return [dict(row) for row in base.execute(sql, values).fetchall()]
        finally:
            base.close()

    # Making one

    @classmethod
    def create(cls, folder, seed, worlds=50, histories=3, candidates=None, only=None, workers=None):
        """Roll candidates, give each a quick look without life, and choose worlds that differ as much as possible."""
        folder = Path(folder)
        if (folder / "universe.db").exists():
            raise FileExistsError(f"{folder} already holds a universe")
        for part in ("paused", "histories"):
            (folder / part).mkdir(parents=True, exist_ok=True)
        # A scenario marked `apart` is followed for another length of time, so its worlds are only compared among themselves.
        runnable = [s for s in scenarios.load_all().values() if "planet" in s and (s["id"] in only if only else not s.get("apart"))]
        rolled = [scenarios.candidate(seed, n, runnable) for n in range(candidates or 4 * worlds)]
        with get_context("spawn").Pool(workers) as pool:
            for one, look in zip(rolled, pool.map(digest.first_look, [c["spec"] for c in rolled], chunksize=4)):
                one["look"] = look
        chosen = choose(rolled, worlds, random.Random(f"{seed}:choice"))
        base = sqlite3.connect(folder / "universe.db")
        with base:
            base.executescript("""
                PRAGMA journal_mode = WAL;
                CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT);
                CREATE TABLE worlds (id INTEGER PRIMARY KEY, scenario TEXT, spec TEXT, provenance TEXT, look TEXT);
                CREATE TABLE histories (world INTEGER, number INTEGER, seed INTEGER, status TEXT, share REAL, seconds REAL,
                                        source TEXT, news TEXT, problem TEXT, owner INTEGER, PRIMARY KEY (world, number));""")
            about = {"experiment_seed": seed, "candidates": len(rolled), "engine": __version__, "made": time.strftime("%Y-%m-%d"),
                     "refused": sum(len(c["refused"]) for c in rolled), "scenarios": runnable}
            base.executemany("INSERT INTO about VALUES (?, ?)", [(k, json.dumps(v)) for k, v in about.items()])
            for number, (one, how) in enumerate(chosen, 1):
                spec = {"name": f"World {number:02d}", **one["spec"]}
                provenance = {"candidate": one["number"], "refused": one["refused"], "chosen": how}
                base.execute("INSERT INTO worlds VALUES (?, ?, ?, ?, ?)",
                             (number, one["scenario"], json.dumps(spec), json.dumps(provenance), json.dumps(one["look"])))
        base.close()
        out = cls(folder)
        out.more_histories(range(1, len(chosen) + 1), histories)
        return out

    def add_world(self, spec, scenario="yours", histories=3):
        """A world set up by hand joins the universe. Raises PlanetError if physics does not allow it."""
        spec = spec.get("planet", spec)
        planet.build(spec)
        spec["simulation"].setdefault("random_seed", 1)
        base = self.db()
        cursor = base.execute("INSERT INTO worlds (scenario, spec, provenance, look) VALUES (?, ?, ?, ?)",
                              (scenario, json.dumps(spec), json.dumps({"chosen": "by hand"}), json.dumps(digest.first_look(spec))))
        number = cursor.lastrowid
        base.close()
        self.more_histories([number], histories)
        return number

    def more_histories(self, worlds, count):
        """Queue further histories of these worlds: the same planet, other luck."""
        base = self.db()
        for world in worlds:
            have = base.execute("SELECT COUNT(*) FROM histories WHERE world = ?", (world,)).fetchone()[0]
            for number in range(have + 1, have + count + 1):
                base.execute("INSERT INTO histories VALUES (?, ?, ?, 'waiting', 0, 0, NULL, NULL, NULL, NULL)",
                             (world, number, 1000 * world + number))
        base.close()

    # Running

    def run(self, workers=None):
        """Work through everything that waits, several worlds at a time. Returns when nothing is left to do."""
        base = self.db()      # whatever a run that was cut off left behind can be picked up again
        for row in base.execute("SELECT DISTINCT owner FROM histories WHERE status IN ('running', 'pausing')").fetchall():
            if not _alive(row["owner"]):
                base.execute("UPDATE histories SET status = 'waiting', owner = NULL WHERE status IN ('running', 'pausing') AND owner = ?", (row["owner"],))
        base.close()
        hands = [get_context("spawn").Process(target=_work, args=(str(self.folder),)) for _ in range(workers or os.cpu_count())]
        for hand in hands:
            hand.start()
        for hand in hands:
            hand.join()

    def pause(self, world=None):
        self._mark("pausing", "status = 'running'", world)
        self._mark("paused", "status = 'waiting'", world)

    def resume(self, world=None):
        self._mark("waiting", "status = 'paused'", world)
        self._mark("running", "status = 'pausing'", world)

    def _mark(self, status, where, world):
        base = self.db()
        base.execute(f"UPDATE histories SET status = ? WHERE {where}" + ("" if world is None else " AND world = ?"),
                     (status,) if world is None else (status, world))
        base.close()

    def _claim(self):
        """The next history to work on. First histories of all worlds go before second ones."""
        base = self.db()
        try:
            base.execute("BEGIN IMMEDIATE")
            row = base.execute("SELECT world, number, seed, seconds, spec FROM histories JOIN worlds ON world = id "
                               "WHERE status = 'waiting' ORDER BY number, world LIMIT 1").fetchone()
            if row:
                base.execute("UPDATE histories SET status = 'running', owner = ?, source = ? WHERE world = ? AND number = ?",
                             (os.getpid(), fingerprint(), row["world"], row["number"]))
            base.execute("COMMIT")
            return dict(row) if row else None
        finally:
            base.close()

    # Reading

    def about(self):
        return {row["key"]: json.loads(row["value"]) for row in self.ask("SELECT * FROM about")}

    def worlds(self):
        return [{**row, **{k: json.loads(row[k]) for k in ("spec", "provenance", "look")}} for row in self.ask("SELECT * FROM worlds ORDER BY id")]

    def histories(self):
        return self.ask("SELECT * FROM histories ORDER BY world, number")

    def path(self, world, number, kind):
        return self.folder / {"paused": "paused", "full": "histories", "digest": "histories", "run": "histories"}[kind] / f"{world:03d}-{number}.{kind}"

    def full(self, world, number):
        return json.loads(gzip.decompress(self.path(world, number, "full").read_bytes()))

    def ask_again(self):
        """Reads every finished run anew, after the digest has learned to look at something else."""
        with get_context("spawn").Pool() as pool:
            pool.starmap(_reread, [(str(self.folder), h["world"], h["number"]) for h in self.histories() if h["status"] == "done"])

    def digests(self):
        """Every finished history in brief, in order."""
        done = self.ask("SELECT world, number, seed FROM histories WHERE status = 'done' ORDER BY world, number")
        return [{**one, **json.loads(self.path(one["world"], one["number"], "digest").read_text())} for one in done]


def _alive(process):
    try:
        os.kill(process, 0)
    except (OSError, TypeError):
        return False
    return True


def _work(folder):
    universe = Universe(folder)
    while job := universe._claim():
        try:
            _history(universe, job)
        except Exception:  # one broken world must not stop the others; the problem is kept with it
            base = universe.db()
            base.execute("UPDATE histories SET status = 'failed', problem = ? WHERE world = ? AND number = ?",
                         (traceback.format_exc()[-2000:], job["world"], job["number"]))
            base.close()


def _reread(folder, world, number):
    universe = Universe(folder)
    run = pickle.loads(gzip.decompress(universe.path(world, number, "run").read_bytes()))
    _written(universe.path(world, number, "digest"), json.dumps(digest.digest(run.planet, run)).encode())


def _written(path, data):
    """Never leaves half a file behind."""
    part = path.with_name(path.name + ".part")
    part.write_bytes(data)
    part.replace(path)


def _history(universe, job):
    world, number, spec = job["world"], job["number"], json.loads(job["spec"])
    spec["simulation"]["evolution_seed"] = job["seed"]
    built, saved = planet.build(spec), universe.path(world, number, "paused")
    run = pickle.loads(saved.read_bytes()) if saved.exists() else None      # only ever a file that this program wrote
    base, end, spent, news = universe.db(), built.duration_years, job["seconds"], None
    while True:
        started = time.monotonic()
        run = Simulation(built).run(samples=record.SAMPLES, resume=run, watch=lambda state, events: time.monotonic() - started > SLICE)
        spent += time.monotonic() - started
        if not run.paused:
            break
        _written(saved, pickle.dumps(run))
        if run.events:
            news = run.events[-1][2]
        base.execute("UPDATE histories SET share = ?, seconds = ?, news = ? WHERE world = ? AND number = ?",
                     (run.paused["state"]["time"] / YEAR / end, spent, news, world, number))
        if base.execute("SELECT status FROM histories WHERE world = ? AND number = ?", (world, number)).fetchone()[0] == "pausing":
            base.execute("UPDATE histories SET status = 'paused', owner = NULL WHERE world = ? AND number = ?", (world, number))
            base.close()
            return
    _written(universe.path(world, number, "run"), gzip.compress(pickle.dumps(run), 3))      # everything, so that new questions need no new run
    _written(universe.path(world, number, "digest"), json.dumps(digest.digest(built, run)).encode())
    _written(universe.path(world, number, "full"), gzip.compress(json.dumps(record.whole(built, run), separators=(",", ":")).encode()))
    base.execute("UPDATE histories SET status = 'done', share = 1, seconds = ?, news = ?, owner = NULL WHERE world = ? AND number = ?",
                 (spent, run.events[-1][2], world, number))
    base.close()
    saved.unlink(missing_ok=True)


def choose(candidates, count, rng):
    """(candidate, how) for the worlds to run in full: some blindly, the rest each as unlike the ones before as can be.

    The quick look only says how the planet itself fares. It never judges whether life would do well there.
    """
    order = list(range(len(candidates)))
    rng.shuffle(order)
    blind = order[:round(LUCKY_SHARE * count)]
    points = digest.scaled([c["look"]["place"] for c in candidates])
    taken, how = list(blind), {i: "blindly" for i in blind}
    kinds = {c["scenario"] for c in candidates}
    most = max(1, -(-3 * count // (2 * len(kinds))))      # no scenario may take more than half again its equal share
    full = False
    while len(taken) < min(count, len(candidates)):
        far = {i: min((sum((a - b) ** 2 for a, b in zip(points[i], points[j])) for j in taken), default=0.0) for i in order
               if i not in how and (sum(candidates[j]["scenario"] == candidates[i]["scenario"] for j in taken) < most or full)}
        if not far:
            full = True
            continue
        best = max(far, key=far.get)
        taken.append(best)
        how[best] = "because it differed most from the others"
    return [(candidates[i], how[i]) for i in sorted(taken)]
