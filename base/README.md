# The base

What every game here shares: drawing, ground, sky, weather, walking, touch and keyboard, menus,
saving and sound. A game folder holds only what is its own. UNKNOWN, the cave game, is made in Godot and does not use this.

## Start a game

`node base/tools/new-game.mjs my-game "My game"` copies `starter/`: ground, one thing standing on it, a walk, a title, a menu,
saving and a speed test, in about 60 lines. Serve the repository's root folder and open `/my-game/`. For rooms and
doorways instead of open ground, start from how `building/js/main.js` uses `indoors.js`.

## How a fix reaches every game

There is one `base/`, on the branch `main`, and no game has a copy of its own in the repository. Only what is published is a copy.

1. Before working, take in what others fixed: `git fetch origin main && git merge origin/main`.
2. A fault in something shared is mended in `base/`, in a commit of its own, never worked around inside one game.
3. `node base/tools/check.mjs` plays every game, the starter and a newly made game. If a change breaks a game, that game is put
   right in the same commit, or the old way of calling is kept.
4. Bring it to `main`. Then `node base/tools/release.mjs` says which published games are behind, and
   `node base/tools/release.mjs /tmp/out` checks them all in full and lays them out to be published. A game that is on `hold`
   gets the new base with its own files as last published, so nobody's half-finished work goes out.

The pause menu says which template a published game has, as in "Template 1a2b3c4, 2026-12-26".

A game has a `game.json` (`tools/games.mjs` says what is in it) and puts these on `window.game`: `st` (where the player is), `shell`,
`stage`, `update(dt)`, `draw()`, `bench` with its `scenes`, and `ready()` if its places take time to appear. The checks use them.
A fault that got past the checks earns a new check in `check.mjs`, so that it cannot come back in any game.

## What is in it

| File | What it gives a game |
| --- | --- |
| `frame.js` | The frame loop, and sharpness that drops to hold the frame rate. Both stages are built on it |
| `stage.js` | Open ground: the renderer, light and shadow |
| `indoors.js` | Rooms and what is seen through their doorways |
| `draft.js`, `bake.js`, `interior.js` | Drawing up a room, its light, and its painted surfaces |
| `hear.js` | Sound that comes through doorways |
| `helper.js` | Heavy sums beside the game, also where a page refuses helpers |
| `traveller.js`, `follow.js`, `gait.js` | A figure seen from behind, the camera that follows, and how fast each view walks and runs |
| `figure.js` | Somebody else who is playing, as a figure like the traveller's own; `hinterland/js/friends.js` shows how |
| `toys.js` | Small bright things built from simple shapes and painted by corner: a car, a bird, a coin, a tree |
| `flat.js` | The 2D stage: a camera, sky, far ridges, glow and tint on a plain canvas |
| `forms.js` | Bodies melted together from simple shapes |
| `ground.js` | Endless ground from one function, `sample(x, z)`. When the land itself changes, call `stage.clip.stale()`: it is made again in the background. `stage.settle()` does it at once and stops the picture for a moment |
| `fly.js` | Flying over the land to see how it lies: `Flight` moves the traveller, `Signs` puts names over places. Call `stage.rise(height)` every frame, `stage.rise(0, true)` after landing. Not switched on unless a game makes one |
| `chart.js` | A map to drag, zoom and tap, painted from the same rule as the ground, however far it goes. Open it with `shell.aside(chart)` |
| `sky.js` | Sky light, sun, moon, stars |
| `glsl.js`, `surfaces.js` | Every shader, and the sand, stone, cliff and gravel textures painted at the start |
| `roomlight.js` | Light in rooms made of blocks, worked out once as the room opens: soft shadows, dark corners, colour off the walls |
| `blocks.js` | `Mason` builds things from six-sided blocks; the walker bumps into them |
| `storms.js` | Blown sand, plumes, twisters, lightning (`strike` a place on the ground, or a `bolt` from one point to another) |
| `stormring.js` | A circle of standing stones under a storm of its own: lightning on every tip, signs that light up, clouds turning round an open eye, wind and leaves going round, calm in the middle. `new StormRing(stage, at)`, on level ground; the game asks it for `calm`, `dark`, `roar` and `wind` |
| `dunes.js`, `weather.js` | The shape of open sand, and weather that comes and goes over it |
| `world.js` | A living world without a picture: factions, settlements, named people, food, trade, disputes, leaders, and what caused what. Runs in Node too |
| `homes.js`, `glsl-folk.js` | Its towns: houses, walls, banners, fires, smoke, carts and marks on the land, in the colours of whoever holds them |
| `people.js`, `crowd.js` | Its people as someone walking past sees them, up to 80 at once in one draw call |
| `realms.js` | Living worlds side by side without end: opened as someone comes near, kept as they were when they leave, saved with the game |
| `lanes.js` | Ways between places that find the easy ground, and the level ground places stand on |
| `where.js` | Several games on one map: where each begins, what ground is its own, and whose ground runs into it |
| `ruins.js`, `things.js`, `crops.js` | Nine kinds of ruin; small things lying about, the same ones in the same place each time; corn that grows and is cut |
| `goods.js`, `cabins.js` | Everyday things of no value, single and as litter (`KINDS`, for `things.js`), what a household keeps against its walls; a fisherman's hut, a rowing boat, a hunter's cabin |
| `rooms.js` | Caves and halls reached through a door in open ground. They are built when someone comes near. A room may also draw itself: give `group`, `solids`, `lamps` (they may move: `now.lit`) and `floor(x, z)`, and no far door |
| `flesh.js`, `glsl-flesh.js`, `creatures.js` | Heads, arms and legs of human proportions put together in any number, the skin they are drawn with, and what is made of them: `Climber` goes over any surface on many limbs, each set down once where the body will be, `Hands` run loose, scatter and gather again. Give them a surface, `{ at, wide, find }` |
| `moves.js`, `moves-data.js` | 84 free movements for people: see `moves.md`. Off until a game sets `stage.moves` |
| `ledger.js` | What a world never forgets: deeds, felled trees, buildings and whose they are |
| `trade.js` | Farms, towns and cities that feed each other, robbers, guards, bounties, rulers, wars. No drawing in it |
| `standing.js` | What great powers make of the player, and of the player's friends |
| `works.js` | Things built by hand, in stages: fire, cabin, farm, house, bridge; and camps, wrecks and stumps |
| `felling.js` | Cutting trees down; needs a `Grove` with `stands` |
| `leaf.js` | A page of text over a paused game |
| `beasts.js` | Deer that graze, look up and are gone; wolves that keep level after dark. With `hunt` set, wolves attack where no fire burns and deer can be killed for meat |
| `talk.js` | What somebody says when you stop beside them, all of it true of that world |
| `fight.js` | Blows, being hurt, being knocked out and waking up later. `st.sword`: 0 bare hands, 1 a sword, 2 a flaming axe |
| `flame.js` | A flame on something carried. It lights the land and the rooms about it in a game whose stage is made with `torch: true` |
| `worn.js` | Stairs hollowed on one side, chipped doorways, walls taken apart for their stone |
| `ways.js` | Packed ground and wheel ruts drawn in the sand |
| `plants.js`, `trees.js`, `climbers.js`, `glsl-green.js` | Undergrowth, trees, ivy and roots, and how living ground is drawn |
| `water.js`, `air.js`, `birds.js` | Rivers and falls; shafts of sun, pollen, rain, and thunderstorms where a game asks (`storms: true` for `Skies`, and a `Thunder`); flocks |
| `quality.js` | Gives up plants, shadows and clouds bit by bit when a phone falls behind, and has them back within half a minute |
| `prints.js`, `scatter.js` | Footprints; stones and tufts around the walker |
| `walker.js`, `hands.js` | Walking; keys, mouse and thumbs. `hands.held('Space', 'jump', 'pad0')` asks for a key, a button or a gamepad alike |
| `shell.js`, `shell.css` | Title, pause menu, hints, saving. `buttons: [['jump', 'Jump']]` puts thumb buttons on a touchscreen. `aside(sheet)` opens something that fills the screen, `{ el, start(), stop() }`, and the game waits. What is kept has a number: give `version`, `steps` (how older games are brought up to it) and `sound` (can one go on with this?) |
| `keep.js` | The keeping itself, which `shell.js` does for every game: a game that can't be read is put aside instead of written over, and whoever plays is told when nothing is being kept |
| `sound.js`, `steps.js` | Wind, notes, thunder, `muffle(k)` for ears under water; footsteps on sand, gravel and stone |
| `effects.js` | Short game sounds made on the spot: jump, coin, hit, won, lost |
| `bench.js` | The speed test: a game lists scenes, the test plays and times them |
| `net/` | Many players on one server: the page kept in step, others drawn smoothly, who is near, voices nearby. See below |
| `tour.js` | The automatic test: one button plays through every place and effect, times it, looks for faults and sends what it found |
| `random.js` | Seeded noise and chance. A simulation that is saved uses `draw(s, 'weather')`: each kind of thing has a stream of its own, so that a change to one leaves the others alone |

For something held down (Jump, Throw) use `buttons`, on touchscreens only. Buttons of a game's own (Strike, Take) that are pressed once are `acts` in `new Shell({ acts })`; `shell.offer(id, label)` shows or hides one.

## The automatic test

One press on the title or in the pause menu, and nobody has to hold the phone. A game lists its stops in `js/tour.js`
(see `desert/js/tour.js`), makes a `Tour` of them and gives it to the shell with `test: () => tester`. A stop is
`{ name, set() }`, and if wanted `go` (`walk`, `jog`, `stay`), `seconds`, `each(dt)`, `end()`, `flash` (the light may jump there) and
`cover` (hide the picture, to keep a secret). At each stop it looks round, walks, and notes frame times, what was going on in each slow
frame, page errors, black or flickering pictures, and being stuck. The first stop is played again last, to see heat.

A published game sends its results if its page declares `{"db":{"rules":[{"path":"runs","read":"admin","write":"admin"}]},"assets":{},"ui":{"claims":"all"}}`.
They are in the document `runs/<time it began>`: `device`, `rows` (one a stop), `faults`, `done`, `doing` (where it was, if the page closed half
way) and `sheet`, the id of an uploaded picture of every stop. Anywhere else there is a button that copies them.
`node base/tools/tour.mjs game [from to]` plays it here, with a stand-in for where results go.

Tools (most need Playwright): `tools/check.mjs` and `tools/release.mjs` as above; `tools/shot.mjs` takes stills of any game;
`tools/pack.mjs game out-folder` puts a game and the parts of the base it uses in one folder that can be shared.

Before and after any change to how things are drawn: `tools/look.mjs game out` pictures every scene, `tools/ab.mjs game old-root new-root` compares
the cost of a frame old against new, turn by turn, and `tools/bench.mjs game` times every scene. The cloud has no graphics card, so only
old against new means anything there. For real frame rates open the game with `?bench` on the device.

## Many players

`net/` holds what a game with a server needs and knows nothing of any game: `link.js` (the line, or the same thing inside the page),
`predict.js` (your own body moved at once and put right later, others drawn smoothly), `near.js` (who is told of whom), `voice.js` and
`mic.js` (voices nearby, passed through the server), and `host.js` (the server's side, for Node only). `turtle/` is the example.

- A game must start and be playable alone when no server answers. Put the rules in files that both the server and the page can run.
- Private claude.ai links block connections to other hosts, so there a game can only be played alone.
- Tested with two browsers on one server and with up to 300 simulated players. Not yet with real people or on real phones.

## Rooms away from the world

`stage.enter({ objects, ambient, lamps, fog, thick, sky })` draws only those objects, lit by up to three lamps, until `stage.enter(null)`. Use `stage.deepStone` for what is built there. `Mason.terrain()` lays ground in miniature. `desert/js/insides.js` is the example.

Give `enter` the `things` the walker bumps into as well, `[{ d: { x, y, z, yaw }, solids }]`, and the room's light is worked out in a
worker and comes up over half a second. It needs no change to how a room is built. Leave `things` out and rooms look as before.

## Wear

`new Stage(canvas, { ..., wear: [damp, rust, cracks, dust] })`, each 0 to 1, ages everything made of `PALE`, `DARK` or `IRON` blocks:
damp from the foot and leaks from the head of a wall, wet floors that catch the light, mould, rust, lost patches of surface, dust.
`[0.3, 0.25, 0.2, 0.4]` is old, `[0.8, 0.8, 0.8, 0.7]` is abandoned. `stage.wear.set(...)` changes it while playing. Left out, it is not even compiled.

## Learnt the hard way

- Never capture the mouse on a touchscreen: presses stop reaching the buttons.
- Draw everything once before play starts. Some graphics drivers only finish a program on first use, which can stop the game for a second.
- Move sounds a few times a second, not every frame, and keep echoes short: both cost a phone dearly.
- A save may be from an older version, half written or missing. "Is there a save" is not "is x more than nothing".
- Start helpers through `helper.js`, not `new Worker`: some pages refuse one started from a file.
- Speed in the cloud only compares old with new. It says nothing about a phone.
- The browser tells of the mouse being let go some time after it was asked. `hands.js` no longer takes a sheet opened and shut quickly for a wish to pause.

## Things that can be taken out of a room

Wrap what draws a thing in `draft.item('chair', () => ...)`. It is then listed in `items` with the space it fills. `draft.without([0, 3])`, before `finish`, draws
the room up without some of them; `stage.hide(cell, item.from[0], item.to[0])` stops showing one at once. `building/js/main.js`, `redo`, is the example.

## Several games on one map

`hinterland/` is made of four other games. It can be because their ground, buildings and people go through `where.js`: a game shifts
its own country by `origin()`, asks `fits()` before it puts anything down, and ends its `sample` with `laid()`. On its own nothing changes.
Do the same in a new game with endless land and it can join too, together with these:

- `stage.part()` is given to whatever is built in one part of the world in place of the stage. `part.show(false)` switches all of it off.
- `moss: 'mixed'` in `new Stage` grows moss only where the ground is not sand. Below 0, `out.hue` is sand; no plant grows there.
- `sky.air(haze)`, `stage.gain`, `stage.dust`, `grove.far` and a cover's `amount` and `quiet` can all be changed while playing.
- `new Grove(stage, { kinds })` takes any number of kinds of tree.
- A page that loads another game's files names its folder in the import map (`"valley/": "../valley/"`), and `uses` in its `game.json` lists
  them: `pack.mjs` then packs what is needed, and `release.mjs` knows that a change there is a change here.
