# Erg (working title)

A first-person walk through an endless desert, in the browser. It is separate from
UNKNOWN: nothing here uses Godot or any of that game's files, so the folder can be
moved to its own repository as it is.

Run it with any static file server started in this folder, then open `index.html`.
There is no build step. three.js 0.180 is in `vendor/`.

| File | What it does |
| --- | --- |
| `js/world.js` | Ground height for any place and time, where structures stand, how they shape the sand |
| `js/clip.js` | Keeps ten nested squares of ground heights around the walker, 0.25 m to 128 m spacing |
| `js/build.js` | The structures, made of six-sided blocks, and bumping into them |
| `js/sky.js` | Scattered light, sun, moon, stars |
| `js/shaders.js` | Sand, stone, shadows, haze, footprints, blown sand |
| `js/sound.js` | Wind, steps, sliding sand, sparse plucked notes |
| `js/main.js` | Walking, weather, saving, the slow unease, the frame |

Facts worth knowing:

- A day is 40 real minutes, of which about 26 are light. Resting runs time 75 times faster.
- Small dunes move about 20 m a day. The sand on the temple's side drains between days 0.5 and 3.2 and uncovers a door.
- Hand-placed structures are listed in `PLACED`; everything else comes from the seed, without end.
- `odd()` in `main.js` is how far things have turned strange. It stays 0 for the first 15 minutes of play whatever happens, and grows with time played and distance reached.
- The walk is saved in the browser's local storage under `erg-1`.

Checks (need Playwright): `node tools/walk.mjs` walks real routes; `node tools/shot.mjs` takes stills anywhere at any hour.
