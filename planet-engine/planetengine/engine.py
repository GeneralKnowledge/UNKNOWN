"""The deep-time controller: picks the step length, runs the modules, keeps history and checkpoints."""

import copy
import json

import sqlite3
from dataclasses import dataclass, field

from . import __version__
from .constants import YEAR
from .history import Historian
from .modules import impacts, standard
from .state import WorldState


@dataclass
class Run:
    """What a finished simulation leaves behind."""
    planet: object
    samples: list = field(default_factory=list)      # WorldState as dicts, about evenly spread
    events: list = field(default_factory=list)       # (years, kind, text)
    actors: dict = field(default_factory=dict)       # species behind the turning points of life, by kind of event
    checkpoints: list = field(default_factory=list)  # everything needed to carry on from a moment
    steps: int = 0
    paused: dict = None                              # where a run that was stopped can carry on, exactly
    near: object = None                              # the Run of the neighbouring planet, if there is one

    @property
    def final(self):
        return WorldState.from_dict(self.samples[-1])


class Simulation:
    def __init__(self, planet, modules=None):
        self.planet = planet
        self.modules = modules or standard(planet)
        self._check_writers()
        self.near = Simulation(planet.neighbour) if planet.neighbour else None
        self.until, self.state = float("inf"), None      # how far it may go for now, when it runs beside another

    def _check_writers(self):
        owner = {}
        for module in self.modules:
            for name in module.writes:
                if name in owner:
                    raise ValueError(f"{name} is written by both {owner[name]} and {type(module).__name__}")
                owner[name] = type(module).__name__

    def run(self, samples=400, checkpoints=10, resume=None, longest=float("inf"), watch=None):
        """Run to the end of the planet's duration. `resume` continues from a checkpoint.

        Steps never depend on how many samples are kept: a sample is the first state at or after its mark.
        `longest` caps the step in seconds, to check that results do not hang on step length.
        `watch(state, events)` is called after every step, for those who want to follow along. When it returns True
        the run stops there, and passing the stopped Run as `resume` carries on as if nothing had happened.
        """
        run = resume if isinstance(resume, Run) else Run(self.planet)
        for state, news in self._steps(run, samples, checkpoints, resume, longest):
            if watch and watch(state, news) is True and not self.ended:
                run.paused = self._mark(state)
                if self.near:
                    run.near.paused = self.near._mark(self.near.state)
                break
        return run

    def _mark(self, state):
        return {"index": self.index, "seen": sorted(self.historian.seen), "trees": sorted(self.historian.trees), "leading": self.historian.leading, "told": self.historian.told, "last": [self.historian.last_rock, self.historian.last_turn],
                "state": state.to_dict()}

    def _steps(self, run, samples, checkpoints, resume, longest):
        """Runs the planet, one step at a time, and its neighbour beside it. Yields the state and what is new after each step."""
        historian = self.historian = Historian()
        if resume is run:
            resume, run.paused, historian.actors = run.paused, None, run.actors
        else:
            run.actors = historian.actors
        end = self.planet.duration_years * YEAR
        marks = sample_times(end, samples)
        keep = {round((i + 1) * (len(marks) - 1) / checkpoints) for i in range(checkpoints)} - {0}
        self.ended, self.index = False, 0
        if resume:
            state = WorldState.from_dict(copy.deepcopy(resume["state"]))
            historian.seen, historian.trees = set(resume["seen"]), set(resume["trees"])
            historian.leading, historian.told = resume["leading"], resume["told"]
            historian.last_rock, historian.last_turn = resume["last"]
            self.index = resume["index"]
        else:
            state = WorldState()
            for module in self.modules:
                module.start(state)
            # A second pass lets the modules that ran first see what the later ones set up.
            for module in self.modules:
                module.step(state, 0.0)
            run.samples.append(state.to_dict())
            run.events += [(0.0, *event) for event in historian.look(None, state)]
        self.state = state
        beside = None
        if self.near:
            if run.near is None:
                run.near = Run(self.near.planet)
            past = run.near if run.near.paused else (resume or {}).get("near")
            beside = self.near._steps(run.near, samples, checkpoints, past, longest)
            self.near.until = state.time
        while state.time < end:
            before = copy.copy(state)
            dt = min(longest, end - state.time, self.until - state.time, *(module.limit(state) for module in self.modules))
            for module in self.modules:
                module.step(state, dt)
            state.time = end if dt == end - state.time else self.until if dt == self.until - state.time else state.time + dt
            run.steps += 1
            if beside:
                self._beside(beside, before)
            news = [(state.time / YEAR, *event) for event in historian.look(before, state)]
            run.events += news
            passed = self.index
            while self.index < len(marks) - 1 and state.time >= marks[self.index + 1]:
                self.index += 1
            if self.index > passed:
                run.samples.append(state.to_dict())
                if any(passed < k <= self.index for k in keep):
                    run.checkpoints.append(self._mark(state) | ({"near": self.near._mark(self.near.state)} if self.near else {}))
            self.ended = state.time >= end
            yield state, news
            while state.time >= self.until and not self.ended:      # waits here until its neighbour has caught up
                yield state, []

    def _beside(self, beside, before):
        """Lets the neighbour catch up, and passes on the stones that rocks threw off either planet."""
        near, link, giver = self.near, self.planet.link, self.planet
        near.until = self.state.time
        while near.state is None or near.state.time < near.until:
            next(beside)
            if near.state.time > before.time:
                self.state.arrivals = self.state.arrivals + impacts.carried(link, near.planet, near.state, near.planet.luck)
        near.state.arrivals = near.state.arrivals + impacts.carried(link, giver, self.state, giver.luck)


def sample_times(end, count):
    """Half the samples spread evenly in log time from 1000 years, half evenly in plain time."""
    half = count // 2
    first = 1000 * YEAR
    log = [first * (end / first) ** (i / half) for i in range(half)]
    plain = [end * (i + 1) / (count - half) for i in range(count - half)]
    return [0.0] + sorted(set(log + plain))


def save(run, path):
    """Store a run as one SQLite file: what went in, what came out, and the checkpoints."""
    db = sqlite3.connect(path)
    with db:
        db.executescript("""
            DROP TABLE IF EXISTS about; DROP TABLE IF EXISTS samples;
            DROP TABLE IF EXISTS events; DROP TABLE IF EXISTS checkpoints;
            CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT);
            CREATE TABLE samples (years REAL, state TEXT);
            CREATE TABLE events (years REAL, kind TEXT, text TEXT);
            CREATE TABLE checkpoints (years REAL, data TEXT);""")
        about = {"engine": __version__, "spec": run.planet.spec, "seed": run.planet.seed,
                 "draws": run.planet.draws, "notes": run.planet.notes, "steps": run.steps}
        db.executemany("INSERT INTO about VALUES (?, ?)", [(k, json.dumps(v)) for k, v in about.items()])
        db.executemany("INSERT INTO samples VALUES (?, ?)",
                       [(s["time"] / YEAR, json.dumps({**s, "fossils": [], "sleeping": [], "ancestry": []})) for s in run.samples])
        db.executemany("INSERT INTO events VALUES (?, ?, ?)", run.events)
        db.executemany("INSERT INTO checkpoints VALUES (?, ?)",
                       [(c["state"]["time"] / YEAR, json.dumps(c)) for c in run.checkpoints])
    db.close()


def load_checkpoint(path, years):
    """The last checkpoint at or before `years`."""
    db = sqlite3.connect(path)
    row = db.execute("SELECT data FROM checkpoints WHERE years <= ? ORDER BY years DESC LIMIT 1",
                     (years,)).fetchone()
    db.close()
    if row is None:
        raise LookupError(f"no checkpoint at or before {years:g} years")
    return json.loads(row[0])
