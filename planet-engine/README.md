# Worlds: a universal evolution laboratory

Starts from a planet's physical properties and works out what happens to it over billions of years. This version covers dark planets and planets with a sun: heat, volcanoes, ice, oceans, climate, air, land, and life that evolves on chemical energy, light and each other, from single cells to bodies. The design is in [SPEC.md](SPEC.md). Separate from the games in this repository.

    pip install -e ".[test]"
    python -m planetengine run worlds/nereid.yaml            # one history; --seed 7, --middle, --out run.db
    python -m planetengine many worlds/nereid.yaml --count 200
    python -m laboratory make universes/first --worlds 50    # many worlds: roll them, look at each, choose
    python -m laboratory run universes/first                 # all histories; stop it any time, run it again to carry on
    python -m laboratory report universes/first              # what was unusual; also status, pause, resume, more, add, ask
    python tools/export_universe.py universes/first          # for the web page
    python -m pytest -q
    python tools/export_viewer.py                            # refresh the viewer's data, about an hour
    python browser/build.py                                  # lets the page run planets itself; needs clang and wasm-ld
    python -m http.server -d viewer                          # then open http://localhost:8000

| Path | What it holds |
| --- | --- |
| `worlds/` | One YAML file per planet. `nereid`, `thalassa`, `skerra` (islands), `isfell` (ice) and `ondra` (moon) are the experiments, the others are checks against Earth, Mars and Europa |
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
