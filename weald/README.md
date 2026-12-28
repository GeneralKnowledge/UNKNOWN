# Weald (working title)

A forest with no other side, as most of Europe was a thousand years ago. People live in clearings they have cut, a long walk apart, and
the forest takes back whatever they leave. Serve the repository's root folder and open `/weald/`.

| File | What it does |
| --- | --- |
| `js/shire.js` | One square of 2.56 km: its hills and brooks, who has made clearings in it, their names, the ways between them, the ruins |
| `mereOf()` in `js/shire.js` | A lake a brook runs into, in about seven squares of ten. `where.taken` in `base/where.js` may keep one away |
| `js/land.js` | The ground as one function of place, how thickly the trees stand, glades, and the very old trees |
| `js/grows.js` | Oak, beech, fir and birch, which grows where, and what grows under them |
| `js/brooks.js` | The water in the brooks and how it sounds |
| `js/steads.js` | What a clearing has beyond plain houses: the hall, the chapel, the tree that is given things, charcoal clamps; standing stones and barrows |
| `js/things.js` | 32 kinds of small things: fallen trunks, toadstool rings, snares, milestones, graves, swords and helmets that can be picked up |
| `js/visit.js` | Places to go to, the views of the speed test, and the automatic test |
| `js/main.js` | Puts it together. Shires open as you come near and are kept as they were when you leave |
| `tools/shires.mjs [shires] [years]` | Runs shires with nobody in them and looks for faults |
| `tools/walk.mjs` | Walks and runs through the trees, over a brook, along a road; watches two bands fight; saves and loads |

Facts worth knowing:

- About 85% of it is forest. `out.hue` is how thickly the trees stand; under 0.5 there is grass.
- When a clearing is given up, `lived` in `land.js` lets the trees back in, and they stand there when you return.
- A herd of deer lives in some of the glades (`base/beasts.js`). Wolves keep level with a walker after dark, about 40 m off, and never come closer.
- A day is 35 minutes, a year 96 days. The peoples live by `base/world.js`, as in Ashlar and Verdure.
