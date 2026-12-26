# Erg (working title)

A walk through an endless desert, in the browser, behind a small traveller or through the traveller's eyes. It is separate from
UNKNOWN. It needs this folder and `base/`, which every browser game here shares (see `base/README.md`).

Serve the repository's root folder with any static file server and open `/desert/`. There is no build step.

| File | What it does |
| --- | --- |
| `js/world.js` | Ground height for any place and time, where structures stand, how they shape the sand |
| `js/places.js` | The structures |
| `js/insides.js` | The rooms under the ruins (village, vault, needle, mountain). A doorway is a `b.gates.push({ x, w, z0, z1 })` in `places.js`; `goIn` and `goOut` in `main.js` do the crossing. The great door has no room: `goRound` turns the walker about and moves the day on |
| `js/visit.js` | The "Go to" list, and where to stand to see each place |
| `js/giant.js` | The Buried One: its pose, the shrine, stair and houses on it, how it stirs. It changes pose when nobody has looked for 90 seconds |
| `js/strider.js` | The thing that walks along the horizon |
| `js/weather.js` | Dust storms, dust devils, tornadoes, lightning and the stranger events, and when they come |
| `js/scenes.js` | The views that the speed test and the picture tool use |
| `js/main.js` | Puts it together: time, saving, the slow unease, the frame |

Facts worth knowing:

- A day is 40 real minutes, of which about 26 are light. Resting runs time 75 times faster.
- Small dunes move about 20 m a day. The sand on the temple's side drains between days 0.5 and 3.2 and uncovers a door.
- Hand-placed structures are listed in `PLACED`; everything else comes from the seed, without end.
- `odd()` in `main.js` is how far things have turned strange. It stays 0 for the first 15 minutes of play whatever happens, and grows with time played and distance reached.
- Night walk (pause menu) holds the sky at night while the dunes' own time goes on. The moon goes from full to new and back in eight days; Night walk picks a night with a good moon.
- The first dust devil comes after 100 seconds, then a dust storm, then something every 150 to 350 seconds. The pause menu calls any of them up.
- The walk is saved in the browser's local storage under `erg-1`.

Checks (need Playwright), from the root: `node desert/tools/walk.mjs` walks real routes; `node base/tools/shot.mjs desert out '[…]'` takes stills anywhere at any hour.
