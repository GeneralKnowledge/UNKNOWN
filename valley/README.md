# Verdure (working title)

A walk through an enormous green valley among ruins that plants have taken back. It is also the place where the base's plants, water, skies,
birds and quality settings are tried out. Serve the repository's root folder and open `/valley/`.

| File | What it does |
| --- | --- |
| `js/land.js` | The ground, the river and its falls, how thick the forest is, and where things were built, as one function of place |
| `js/grows.js` | What grows where, and the rule for one tree |
| `js/waters.js` | River, falls, pools, brook, spray, clouds against the slopes, mist on the water |
| `js/ruins.js` | The nine places, the smaller stones between them, and the great tree on the temple |
| `js/hollow.js` | The hidden way behind the high fall: the ledge, the hall, the stair and the door above |
| `js/folk.js` | The three settlements and factions, what they want, and how they speak. The rules they live by are `base/world.js` |
| `js/homes.js` | What only this valley's towns have: crossings, the broken bridge, fields |
| `js/scenes.js` | The views that the speed test and the picture tool use |
| `js/main.js` | Puts it together: walking, birds, weather, sound, menu |
| `tools/years.mjs [valleys] [years]` | Runs the world with nobody in it, looks for faults, and says how much changed |
| `tools/walk.mjs` | Walks real routes and checks the camera, the feet, the birds and that nothing is left behind |

Facts worth knowing:

- `out.rock` is above 0 on bare stone and below 0 on wet ground. `out.hue` is how thickly the forest stands. The shaders read both, so a plant's rule is one line of shader in `grows.js`.
- Grass, ferns, flowers and bushes are placed by the graphics card, tile by tile, and cost the processor nothing as you walk.
- Trees are drawn in three ways: whole to 58 m, plain to 165 m, and beyond that as photographs from eight sides, taken when the game starts.
- `cloudAt` in `base/glsl.js` draws both the clouds and their shadows, so a shadow lies under its cloud.
- A day is 30 minutes. The weather changes by itself every 3 to 7 minutes unless the pause menu holds it.
- "How much is drawn" in the pause menu sets plants, shadows, sharpness and clouds one by one. "Ease off when it is slow" gives them up a little at a time when frames come late.
