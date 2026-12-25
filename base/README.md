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
| `blocks.js` | `Mason` builds things from six-sided blocks; the walker bumps into them |
| `storms.js` | Blown sand, plumes, twisters, lightning |
| `prints.js`, `scatter.js` | Footprints; stones and tufts around the walker |
| `walker.js`, `hands.js` | Walking; keys, mouse and thumbs |
| `shell.js`, `shell.css` | Title, pause menu, hints, saving |
| `sound.js` | Wind, steps, notes, thunder |
| `random.js` | Seeded noise |

Tools (the first needs Playwright): `tools/shot.mjs` takes stills of any game; `tools/pack.mjs game out-folder` puts a game and the base
in one folder that can be shared. A change here should be looked at in every game.
