# Adjoining (working title)

An endless building whose doors do not lead where they should. This is the first playable version: explore and map. No other
players, factions or building yet. A browser game on the shared `base/`; serve the repository's root and open `/building/`.

Three layers, kept apart. Each can be changed or tested without the others, and they meet only in `main.js`.

| Layer | Files | Knows about |
| --- | --- | --- |
| Topology | `topology.js`, `catalogue.js` | Which door leads to which. No drawing, no saving, no players |
| Architecture | `rooms.js` | What a room looks like, from its record. Not where its doors lead |
| Civilisation | `atlas.js`, `map.js` | What the explorer has seen and walked, and how sure it is |

## The building

2^40 wards of 24 to 32 rooms. Nothing is stored: a ward is worked out from its number and the seed. A room is `ward * 32 + n`,
for good. Inside a ward every room can be reached. Six doors leave it: four to neighbours, one within the same 16 by 16 block, one
to anywhere at all. The long ones pair up by a scramble that can be undone, so both ends agree without a lookup.

Impossible places (`oddity`): `loop`, a corridor that runs into its own start; `turns`, three or five left turns round a square; `falling`,
stairs that go down and come back to the top; `same`, several doors into one hall. Restless doors swap partners every ten minutes
of play (`tide`).

## Parts any game can use, in `base/`

| File | What it gives |
| --- | --- |
| `indoors.js` | Draws rooms through doorways: only what is seen through them, clipped to the opening, to a set depth and number of rooms |
| `hear.js` | Sound through the same doorways: comes from the last one, muffled by shut doors and distance |
| `draft.js` | Draws up a room from rectangles, boxes and tubes: faces, things to bump into, doorways |
| `bake.js` | Lamps, soft shadows and one bounce, into a light map, in the background. Takes flat faces from any source |
| `interior.js` | Painted indoor textures and the shader |

A room for `indoors.js` has doors `{ x, y, z, yaw }`: the middle of the threshold and the way out.

## Checks, from the repository's root

`node building/tools/topology.mjs` (100,000 rooms, about 10 s) every door leads back, every ward connects.
`node building/tools/rooms.mjs 1500` draws up rooms and walks each floor from door to door.
`node building/tools/seams.mjs 24` walks through doorways and compares the picture either side.
`node building/tools/hear.mjs` the way sound takes.
