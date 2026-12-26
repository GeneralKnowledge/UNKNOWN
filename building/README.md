# Adjoining (working title)

An endless building whose doors do not lead where they should. Explore it, map it, and change it: take things apart,
build, and take doors in hand. No other players or factions yet. A browser game on the shared `base/`; serve the repository's root and open `/building/`.

Three layers, kept apart. Each can be changed or tested without the others, and they meet only in `main.js`.

| Layer | Files | Knows about |
| --- | --- | --- |
| Topology | `topology.js`, `catalogue.js` | Which door leads to which. No drawing, no saving, no players |
| Architecture | `rooms.js` | What a room looks like, from its record. Not where its doors lead |
| Civilisation | `atlas.js`, `map.js` | What the explorer has seen and walked, and how sure it is |
| | `works.js`, `tend.js` | What people have done to rooms and doors, and the walker's hands that do it |

## The building

2^40 wards of 24 to 32 rooms. Nothing is stored: a ward is worked out from its number and the seed. A room is `ward * 32 + n`,
for good. Inside a ward every room can be reached. Six doors leave it: four to neighbours, one within the same 16 by 16 block, one
to anywhere at all. The long ones pair up by a scramble that can be undone, so both ends agree without a lookup.

Impossible places (`oddity`): `loop`, a corridor that runs into its own start; `turns`, three or five left turns round a square; `falling`,
stairs that go down and come back to the top; `same`, several doors into one hall. Restless doors swap partners every ten minutes
of play (`tide`).

## What people change

`works.js` keeps only the changes, room by room: `gone` (things taken apart, by their place among what the room came with, and their
kind), `put` (things built) and `doors` (what is fitted to this side of each doorway: `wedge`, `lock` 1 shut or 2 open, `bar`). A room is
drawn up from its number as before, and then these are applied, so an untouched room costs nothing to keep. If the way a kind of room is
drawn up changes, a `gone` whose kind no longer fits is passed over.

Braces (`held`) are the one thing that bears on where doors lead. `Works.room()` stands in front of `Topology.room()` and keeps a braced
pair together; the doors they leave without a partner find each other. The topology itself is never told.

A changed room is drawn up and lit again in the background. Until that is done, what was taken away is hidden and what was
built is shown evenly lit (`redo` in `main.js`). To add something to build: `BUILD` in `works.js` and `THINGS` in `rooms.js`.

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
`node building/tools/works.mjs` what people change: kept, given back, nothing else disturbed, braced doors consistent.
`node building/tools/hands.mjs` plays that part with real key presses, and loads the page again.
