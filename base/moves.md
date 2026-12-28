# How people move

`moves-data.js` holds 84 short clips of a human body walking, running, fighting, falling, sitting, sleeping, digging, chopping and so on, for every game.

- **Where they come from:** the human animations of [Mesh2Motion](https://github.com/Mesh2Motion). The animations are dedicated to the public domain under
  CC0 1.0 (`licences/mesh2motion-assets-CC0.txt`), so no credit is owed; this is a thank-you. Mesh2Motion's own program is MIT, and none of its code is here.
- **What was done to them:** `tools/moves.mjs` fits each clip to our bodies (sixteen parts, `PART` in `moves.js`) and packs the frames as small numbers.
  It is only needed for adding clips: `node base/tools/moves.mjs <folder with skeleton.glb and clips/*.glb> <three's meshopt_decoder.module.js>`.
- **Adding from elsewhere:** check the licence at its source first, and put it in `licences/` with a line here.

## Using them

A game asks for them with `stage.moves ??= new Moves()` before it makes its people. Without that line everybody moves by sums, as before.

- `Moves`: the clips. `has(name)`, `long(name)`, `sample(name, t, out)`, `mix`, `write`.
- `Mover`: one body going from clip to clip without a jolt. `once(name, lands)` plays a blow that lands after `lands` seconds, whatever its own length.
- `habit(p, v, t)`: which clip suits what somebody is doing. Give a person `act: 'chop-wood'` (any clip's name) to choose it yourself.
- Crowds read the same frames from a texture, so a thousand people cost no more sums than ten.
