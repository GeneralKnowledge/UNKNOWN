# Making it your own

From the easiest to the hardest. The first three need no programming.

## 1. A planet of your own

A planet is one text file. Copy one from `worlds/`, change it, run it.

```yaml
planet:
  name: "Low and blue"
  physical: {mass_earth: 0.4}
  orbit: {type: star, stellar_distance: 1.05, star_mass: 0.95}
  interior: {tectonic_activity: high}
  atmosphere: {pressure_bar: 3.0, nitrogen: 0.8, carbon_dioxide: 0.2}
  hydrosphere: {ocean_depth_km: 3.5}
  biology: {abiogenesis_enabled: true, evolution_enabled: true, viruses: true}
  simulation: {duration_years: 4500000000, random_seed: 1}
```

    python -m planetengine run my-planet.yaml
    python -m planetengine run my-planet.yaml --seed 2      # the same planet, other luck

A setting the engine does not know, or a planet that cannot exist, is refused with the reason. Everything that can be set is listed in `KNOWN` in `planetengine/planet.py`. A setting that is accepted but has no effect yet is named in the run's notes.

## 2. A planet that is already alive, with creatures you made

`founders: true` gives a planet our own list. `ours` in a list means all of those, and you can add your own beside them, or name only the ones you want:

```yaml
planet:
  name: "My zoo"
  physical: {mass_earth: 1.0}
  orbit: {type: star, stellar_distance: 1.0}
  interior: {tectonic_activity: high}
  atmosphere: {pressure_bar: 1.0, nitrogen: 0.7895, oxygen: 0.21, carbon_dioxide: 0.0005}
  hydrosphere: {ocean_depth_km: 2.7}
  biology:
    evolution_enabled: true
    viruses: true
    founders:
      - ours                          # or one by one: germ that eats remains, ground cushion, six-legged grazer
      - name: eight-legged hunter
        lives: land
        size: 0.6                     # m across
        long: 2.0                     # times longer than wide
        breathes: {dead matter + oxygen: 0.13}
        mouth: 0.1                    # shares of the body, and what each costs is paid for in food
        swimmer: 0.04                 # muscle; legs turn it into walking
        sensor: 0.015
        intake: 0.005
        folds: 0.06                   # lungs or gills, and channels
        skin: 0.015
        frame: 0.03
        limbs:
          - {count: 8, long: 2.0, flat: 0.0, stiff: 0.9, amount: 0.1}
  simulation: {duration_years: 100000000, random_seed: 1}
```

You decide who is there on the first day and nothing after it. If a creature finds no living it vanishes, and the history says so. A small zoo collapses easily: hunters need prey, and prey needs plants. In our three trial runs this hunter died out every time within 40 million years, once much sooner than the other two. The parts are explained at the top of `planetengine/life/genome.py`; our own creatures are in `planetengine/life/founders.py`.

## 3. Trouble

Works on any planet with a sun.

```yaml
planet:
  name: "Trouble"
  physical: {mass_earth: 1.0}
  orbit: {type: star, stellar_distance: 1.0, impacts: 3}
  interior: {tectonic_activity: high}
  atmosphere: {pressure_bar: 1.0, nitrogen: 0.7895, oxygen: 0.21, carbon_dioxide: 0.0005}
  hydrosphere: {ocean_depth_km: 2.7}
  biology: {founders: true, evolution_enabled: true, viruses: true}
  disasters:
    eruptions: 2                      # times as many great lava floods as on Earth
    weather: 5                        # times the usual number of years of extreme weather
    swing: {watts: 10, period_years: 2.0e+7}
    planned:
      - {kind: rock, at_years: 3.0e+7, km: 12}
      - {kind: drought, at_years: 5.0e+7, strength: 8, where: land}
      - {kind: cooling, at_years: 7.0e+7, watts: 15, years: 1.0e+7}
  simulation: {duration_years: 100000000, random_seed: 1}
```

Kinds: `rock`, `eruption`, `winter`, `drought`, `heat`, `cold`, `storms`, `cooling`, `warming`.

## 4. Circumstances for many worlds

A file in `scenarios/` is a planet with room to vary. Any number may be `{from: 1, to: 5}`, with `log: true` for an even draw over sizes, or `{one_of: [a, b]}`.

    python -m laboratory make universes/mine --worlds 20 --only troubled-world mountain-world
    python -m laboratory run universes/mine
    python -m laboratory report universes/mine

A scenario describes circumstances and never a wished-for kind of life. Mark it `apart: true` if it runs for another length of time than the rest, so that its worlds are only compared with each other.

## 5. New physics

A module in `planetengine/modules/` reads and changes the shared state in `planetengine/state.py`. It has `writes` (the fields it may change), `start(state)`, `limit(state)` (the longest step it can take, in seconds) and `step(state, dt)`. `standard()` in `modules/__init__.py` decides which modules a planet gets. `modules/disasters.py` is a good one to copy.

Every field of the state says how far to trust it: calculated, modelled or speculative. Give yours the lowest one that is honest, and name your source at the top of the file.

## 6. A new part for bodies

Add its name to `KINDS`, `START_AMOUNT` and `MEASURED` in `planetengine/life/genome.py`, then let it do something, and cost something, in `planetengine/life/ecology.py`. Evolution finds it by itself if it pays. Two rules hold there:

- Life must not know what planet it is on. The life package imports nothing from outside itself, and a test checks that.
- A part is never good in itself. If it has no cost, everything will have it.

Functions marked `@njit` are also translated to C++ for the web page by `browser/translate.py`, which knows only part of Python: plain loops and numbers, no whole-array shortcuts. `python browser/build.py` stops with the line it cannot translate.

## 7. A new line in the history

`planetengine/history.py` compares the state before and after each step and writes down what changed. One rule for each kind of event. Never write anything that did not happen in the state: no invented stories, however good they sound.

## Before you share a change

    python -m pytest -q

The tests check physics against measured values, that no matter is made or lost, and that the same seed gives the same history. If your change alters the results of the worlds in `SPEC.md`, say so there. A result that got worse is worth writing down too.
