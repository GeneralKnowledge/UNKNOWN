# The base

What every game here shares: drawing, ground, sky, weather, walking, touch and keyboard, menus,
saving and sound. A fix or a speed-up made here reaches every game built on it. A game folder holds only what is
its own. UNKNOWN, the cave game, is made in Godot and does not use this.

Start a game: `node base/tools/new-game.mjs my-game "My game"`. It copies `starter/`, a ground, one
thing standing on it and a walk, in about 50 lines. Serve the repository's root folder and open `/my-game/`.

| File | What it gives a game |
| --- | --- |
| `stage.js` | The renderer, light and shadow, the frame, and sharpness that drops to hold the frame rate |
| `ground.js` | Endless ground from one function, `sample(x, z)` |
| `sky.js` | Sky light, sun, moon, stars |
| `glsl.js`, `surfaces.js` | Every shader, and the sand, stone, cliff and gravel textures painted at the start |
| `roomlight.js` | Light in rooms made of blocks, worked out once as the room opens: soft shadows, dark corners, colour off the walls |
| `blocks.js` | `Mason` builds things from six-sided blocks; the walker bumps into them |
| `storms.js` | Blown sand, plumes, twisters, lightning |
| `prints.js`, `scatter.js` | Footprints; stones and tufts around the walker |
| `walker.js`, `hands.js` | Walking; keys, mouse and thumbs |
| `shell.js`, `shell.css` | Title, pause menu, hints, saving |
| `sound.js`, `steps.js` | Wind, notes, thunder; footsteps on sand, gravel and stone |
| `bench.js` | The speed test: a game lists scenes, the test plays and times them |
| `random.js` | Seeded noise |

Tools (the first needs Playwright): `tools/shot.mjs` takes stills of any game; `tools/pack.mjs game out-folder` puts a game and the base
in one folder that can be shared. A change here should be looked at in every game.

Before and after any change to how things are drawn: `tools/look.mjs game out` pictures every scene, `tools/ab.mjs game old-root new-root` compares
the cost of a frame old against new, turn by turn, and `tools/bench.mjs game` times every scene. The cloud has no graphics card, so only
old against new means anything there. For real frame rates open the game with `?bench` on the device.

## Rooms away from the world

`stage.enter({ objects, ambient, lamps, fog, thick, sky })` draws only those objects, lit by up to three lamps, until `stage.enter(null)`. Use `stage.deepStone` for what is built there. `Mason.terrain()` lays ground in miniature. `desert/js/insides.js` is the example.

Give `enter` the `things` the walker bumps into as well, `[{ d: { x, y, z, yaw }, solids }]`, and the room's light is worked out in a
worker and comes up over half a second. It needs no change to how a room is built. Leave `things` out and rooms look as before.

## Wear

`new Stage(canvas, { ..., wear: [damp, rust, cracks, dust] })`, each 0 to 1, ages everything made of `PALE`, `DARK` or `IRON` blocks:
damp from the foot and leaks from the head of a wall, wet floors that catch the light, mould, rust, lost patches of surface, dust.
`[0.3, 0.25, 0.2, 0.4]` is old, `[0.8, 0.8, 0.8, 0.7]` is abandoned. `stage.wear.set(...)` changes it while playing. Left out, it is not even compiled.
