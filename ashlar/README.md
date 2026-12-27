# Ashlar (working title)

An endless desert with people in it. Every 3.2 km square has its own peoples, towns, roads and ruins, made up from its place on the map,
and each lives by the rules of `base/world.js` whether or not anyone is there. Serve the repository's root folder and open `/ashlar/`.

| File | What it does |
| --- | --- |
| `js/realm.js` | One square: who lives there (humans, machines, zealots, the old ones), their names, towns, roads and ruins |
| `js/land.js` | The sand, the roads across it and the old battlefields, as one function of place |
| `js/towns.js` | Mud-brick houses, iron sheds, white cones, the old ones' tower, wells, stalls, outer walls whole and fallen |
| `js/things.js` | 45 kinds of small things: camps, graves, carts, broken machines, swords and helmets that can be picked up |
| `js/visit.js` | Places to go to, the views of the speed test, and the automatic test |
| `js/main.js` | Puts it together. Squares open as you come near and are kept as they were when you leave |
| `tools/realms.mjs [squares] [years]` | Runs squares with nobody in them and looks for faults |

Facts worth knowing:

- A year is 96 days, a day is 35 minutes. "Go away, and come back here after" in the pause menu moves time on.
- Kill a leader and another rises. Kill three of one people and it falls apart. The town remembers who did it.
- Nobody dies for good who is playing: knocked out, you wake later, perhaps without your sword.
- The last seven squares visited are kept as they were (about 70 KB each), and five of them in the save. Older ones start again from their beginnings.
- The ruins are `base/ruins.js`. Bands of outlaws, pilgrims, traders and others walk the open land and fight when they meet (`parties` in `base/world.js`).
