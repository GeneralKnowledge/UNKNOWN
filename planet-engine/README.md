# Worlds: a universal evolution laboratory

Give it a planet: its size, its sun, its water, its air. It works out what happens over millions or billions of years, and what, if anything, comes to live there. Nothing about the outcome is written in advance. Rock cools, volcanoes breathe, seas freeze and thaw, cells feed on whatever energy there is, and what cannot pay for its own body dies out. Every sentence in a planet's history comes from something that happened in the run.

You can

- start from bare rock and wait to see whether life begins, or from a planet that is already full of it
- choose the sun, or two, or three, or none; make it a moon, an island world, an ice world
- send rocks, floods of lava, droughts, storms, slow warming and cooling, viruses and parasites
- run hundreds of planets at once and let the laboratory point out the odd ones
- add your own planets, creatures, disasters and physics: see [EXTENDING.md](EXTENDING.md)

It is not a model of Earth's past. Earth is only one of the checks, and it matches badly in places. What is calculated, what is modelled and what is guesswork is kept apart everywhere; [SPEC.md](SPEC.md) has the design, the sources, the checks and the known weak points.

## Start

Needs Python 3.10 or newer.

    pip install -e ".[test]"
    python -m planetengine run worlds/garden.yaml            # full of life from the start, about a minute
    python -m planetengine run worlds/nereid.yaml --seed 7   # one planet, one history; also --middle, --out run.db
    python -m planetengine many worlds/nereid.yaml --count 200
    python -m laboratory ask "a dark planet with thick air and strong volcanoes"

Many worlds at once:

    python -m laboratory make universes/first --worlds 50    # roll them, look at each, choose
    python -m laboratory run universes/first                 # all histories; stop it any time, run it again to carry on
    python -m laboratory report universes/first              # what was unusual; also status, pause, resume, more, add

The web page:

    python tools/export_viewer.py                            # record the planets it shows, about two hours on four cores
    python tools/export_universe.py universes/first
    python browser/build.py                                  # lets the page run planets itself; needs clang and wasm-ld
    python -m http.server -d viewer                          # then open http://localhost:8000

Tests: `python -m pytest -q`

## Where things are

| Path | What it holds |
| --- | --- |
| `worlds/` | One YAML file per planet. `garden` starts full of life; `nereid` (no sun), `thalassa` (all water), `skerra` (islands), `isfell` (ice) and `ondra` (moon) are the experiments; the others are checks against Earth, Mars and Europa |
| `scenarios/` | Circumstances with room to vary, one file each |
| `laboratory/` | The layer above the engine: scenarios, experiment manager, discovery |
| `planetengine/state.py` | The shared world state, with unit and trust for every field |
| `planetengine/planet.py` | Reads and checks a specification; the uncertain numbers each seed draws |
| `planetengine/modules/` | The science, one file per subject, sources noted at the top |
| `planetengine/life/` | Genomes, the chemistry cells can use, and how species share food. Knows nothing about planets |
| `planetengine/engine.py` | Step length, checkpoints, saving |
| `planetengine/history.py` | The rules that notice events |
| `viewer/` | The web page. It shows recorded runs from `viewer/data/`, and runs planets that a visitor sets up |
| `browser/` | Turns the engine's fast functions into something a browser can run |

## Licence

[MIT](LICENSE): use it, change it, share it, sell it; keep the notice. The page also contains [three.js](https://threejs.org) (MIT, `viewer/vendor/`). `browser/build.py` downloads [Pyodide](https://pyodide.org) (MPL 2.0) and NumPy (BSD) into `viewer/engine/`, which is not part of this repository; their own licences apply to them.
