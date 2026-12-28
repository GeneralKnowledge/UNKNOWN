# UNKNOWN: how it works

[Back to the game page](../README.md). This describes the code in this branch, which can be ahead of the version you play in the browser.

A first-person horror game in Godot 4, set in a cave that is alive, and the
procedural creature engine underneath it. No creature is animated by hand. Each
is a body plan and a set of numbers; how it moves comes out of contacts,
weight, reach and joint limits.

**The Hollow** is the game: a small cave with many ways through it and
twenty-five endings. Each one builds to its end and puts you back in the room with two doors. Sometimes it
is not quite that room, and that is for you to notice. Nothing is operated or
carried: you walk, look, and walk into things. **The long way** (*The whole cave* on the title) wraps a
larger cave around it: 18 more chambers, drops that need a rope, a flooded way,
two lost expeditions, and a survey book that fills in as you take stations at
the striped poles. It is saved as you go. **The creature lab** is where the creatures can be
watched, taken apart and grown; it opens from the title screen, or
in a browser from `index.html?go=lab`.

Rules everything here follows:

- The player hears a creature before seeing it. Its sounds come from what its
  body is really doing, never from a loop of monster noise.
- What the cave makes is built from human anatomy at human size, in the wrong
  number. There are no other monsters.
- The Hollow is a factory. Every room has a job, a quota and a count, the counts
  agree, and nothing in it says outright what is being made.
- In The Hollow nothing hunts you and nothing jumps out.
- A limb moves for a reason, is timed to arrive when it is needed, and is
  otherwise still.
- The singing is the map. It gets louder and fuller the nearer you are.

## Run it

Open the folder in Godot 4.5 or newer and press F5, or:

    godot --path .

There are no plugins. Meshes, materials and the caves are generated when it
starts. The sounds are in `assets/audio`, written by the two scripts in
`tools/make_*.py`, so they can be changed and made again (Python with NumPy and
SciPy, and ffmpeg).

In the game: `WASD` and mouse, `Shift` to run (loud), `Z` or `Ctrl` to crouch
(quiet), `F` torch. The long way adds `G` flare, `E` to use or read, `B` or `Tab` for the survey book. On a phone: left thumb walks, right
thumb looks, and there are buttons for the rest.

In the lab:

| Key | |
|---|---|
| `1` `2` `3` | Follow the creature, fly, or stand in the cave on foot |
| `W` `A` `S` `D`, mouse | Move and look (hold right mouse when following) |
| `Shift`, `Z` or `Ctrl` | Faster (and louder), crouch (and quieter). Use `Z` in a browser: `Ctrl+W` closes the tab |
| Left click | Following or flying: call the creature to that spot |
| `G` | Throw a flare |
| `F` | Torch |
| `L` | Work lights |
| `X` | Show forces, footholds and routes |
| `C` | Next creature |
| `Tab` | Hide the panel |

The panel changes the selected creature while it is alive. Anatomy sliders
regrow it on the spot. "Grow something unknown" makes a random organism,
"Mutate this one" makes a relative.

Good things to try:

- **The Amalgamation**: call it down the narrow tunnel near the crook.
  Then set *Bracing skill* to 0 and call it across the nave at full speed.
- **The Long One**: raise *Body flexibility*, or lower it until it cannot take
  the corners and has to back out.
- **The Ceiling Crawler**: once it is overhead, lower *Grip*.
- Stand on foot with the torch off. Then run.

### In a browser

Install Godot's web export templates, then:

    mkdir -p build/web && touch build/.gdignore
    godot --headless --path . --export-release Web

Serve `build/web` from any web server. It is a single-threaded build, so the
host needs no special headers, and the download is about 17 MB if the server
compresses it. It uses Godot's simpler renderer, which has no volumetric fog,
ambient occlusion or light passing through skin. Its fog is worked out in a small
picture each frame and looked up by every surface (`haze_atlas.gdshader`). On a touchscreen it adds a thumb stick
and buttons (`touch.gd`), and it lowers its own resolution when the frame rate
is poor (`web_fit.gd`).

## How it works

**The cave** (`src/world`) is a graph of rooms and tunnels turned into one
signed distance field. The same field makes the visible mesh, stops bodies,
offers footholds, blocks sight and predicts impacts, so what you see is what
the creatures feel. The graph is what they plan routes with.

**A limb** (`src/creature/limb.gd`) is a chain of any number of bones solved
with FABRIK. `foothold.gd` searches real rock for a place to put it.
`gait.gd` only says which limbs may lift; each limb decides whether it wants to.
Limbs beyond *Full-IK limbs* use a cheaper two-bone knee solved on the GPU, but
still choose and hold real footholds.

**Body plans** (`src/plans`) supply the physics:

| Plan | Idea |
|---|---|
| `mass_plan.gd` | A 162-point soft body. It rolls by moving its own weight ahead of its contact patch. Planted limbs pull and push. It looks ahead along its own momentum and puts arms out before it hits. |
| `spine_plan.gd` | A chain with a maximum bend per joint, body and self collision. Its length and stiffness decide which corners it can take. When jammed it backs up, leads with its tail, or tries another way. |
| `hub_plan.gd` | A body slung between any number of legs. Floor, wall and ceiling are not separate modes. It stays up only while its planted legs can carry its weight. |

**Mind and senses** (`mind.gd`, `senses.gd`) turn sound, sight and light into a
place to be and an urgency. They are imperfect on purpose. The body then does
what it can, which may not be what the mind asked for.

### The Hollow

| File | What it does |
|---|---|
| `src/game/descent.gd` | The game: what was left behind, being caught, the end |
| `src/game/director.gd` | Decides what is near you, never what it does there. The creatures are on their way to the singing too; noise and light turn a passer-by into something else |
| `src/game/hollow.gd` | Which way it goes: where the lines, the river, the hand and the hole lead, and what comes round again |
| `src/game/first_room.gd` | The office it starts in: a form that suggests a door, Fluids on the left, Parts on the right, a hole, and 25 ways for it not to be the same office |
| `src/world/procession.gd`, `womb.gd` | The queue and the lines like it, and what in the wall they crawl out of. Nothing arrives out of bare rock |
| `src/game/visits.gd` | For testing: a list that goes straight to any place, and a test that walks the main ones by itself and sends the frame rates and pictures to the page's `runs` collection. Shown on the private page and at `index.html?test=1`; `-- visits=all` runs it on a desktop, `visits=queue,doors` only some |
| `src/game/endings.gd` | The twenty-five endings, and which have been found |
| `src/game/further.gd` | Keeps all the places below, and writes the remark on the wall |
| `src/places/works.gd` | What the factory is fitted with: notices, tally boards, pipes, gauges, lamps. Everything else in `src/places/` is one station: bleeding hall, engine, pens, hoist, sorting, press, bones, assembly, inspection, dispatch, rejects |
| `src/places/fittings.gd` | Signs, and the numbers that agree everywhere |
| `src/places/freight.gd`, `ride.gd`, `hatches.gd` | The load on the Long One, being the Long One, and what mends the pipes |
| `src/render/body_forge.gd`, `src/world/gore.gd` | People who hold still, and what came out of them |
| `src/game/arena.gd` | The crowd, the giant, the audience. Its flashes of faces come at most about twice a second, never fill the screen with red, and can be switched off on the title |
| `src/world/river.gd`, `serpent.gd` | The river, and what swims in it |
| `src/world/sides.gd` | Red and blue marks at the turnings |
| `src/audio/chant.gd` | The singing, in five layers mixed by how far there is left to walk, then the climb |
| `src/audio/acoustics.gd` | Sound comes down tunnels: it is heard from the mouth of whichever one it travelled, as far off as the walk is long, duller for each bend |
| `src/audio/foley.gd` | Turns contacts, drag, rolling, strain and breath into sound |
| `src/world/atmosphere.gd` | One coarse map of fog, ground mist and growth, shared by the air, rock, water and dust |
| `src/world/vermin.gd` | The loose hands |
| `src/world/wall_people.gd` | Those in the walls |
| `src/world/sanctum.gd` | What the singing is for |
| `src/render/crowd.gd` | The people a great body is made of |
| `src/world/quality.gd` | Low, Medium, High, Ultra: fog, light, particles, shadows, detail of bodies |

**Light.** `src/world/shaft.gd` is a shaft of light with dust in it: one hollow cone, added to the
picture, that follows the `Lamp` it belongs to. Robes catch the nearest lamps along their edges
(`edge_light` in `shaders/haze.gdshaderinc`). Comparing four places with and without all of it, it
costs two to six more draws and about 3% more time a frame on a software renderer.

**The wood.** `src/places/grove.gd` is a set of its own, 500 m over the cave, with painted light and
none of the cave's air (`shaders/grove*.gdshader`, `leaves.gdshader`). One number, `truth`, takes all
of it from a morning to what it is. Its birdsong is made by `tools/make_grove.py`. To look at it:
`tools/scout.tscn` with a view of `@WOOD:-9,0,0:0:0` (walking) or `@WOOD:20,1,0:0:0` (seconds on
your knees). It goes from one picture to the other through light that takes a second or more to
come and go; keep it that slow.

### The long way

| File | What it does |
|---|---|
| `src/game/expedition.gd` | Stations, finds, ropes, what was written, saving |
| `src/game/survey_book.gd` | The page with the map on it |
| `src/life/ecology.gd` | Who lives where, and the first real sighting. Decides what is near, never what it does |
| `src/life/habit.gd` | One individual's temper and what it is doing: resting, copying, hiding, digging, warning, following the singing |
| `src/life/life.gd` | What everything alive can notice about everything else: size, tremors, song |
| `src/life/skitters.gd`, `drifters.gd`, `burrows.gd` | The small ones, in numbers, and turned earth |
| `src/world/sightlines.gd` | What can be seen from each room, so the rest is not drawn |

Uprights, wall walkers and burrowers are ordinary `Creature`s on the existing
body plans.

**After changing the cave**, bake it again, or it will open slowly and draw
everything:

    godot --headless --path . -s tools/bake.gd

**After changing how bodies are shaped** (`mesh_forge.gd`, `mass_surface.gd`) or
who lives in the cave, do the same for the shapes in `assets/forms`. A test
fails if they are out of date:

    godot --headless --rendering-method gl_compatibility --path . res://tools/forms.tscn
    godot --headless --rendering-method gl_compatibility --path . res://tools/forms.tscn -- hollow

If rock seems to be missing, `scenes/gaps.tscn` (in a browser,
`index.html?gaps=1`) looks for blocks that are not drawn.
On a real graphics card there were 28 of them: Godot's browser renderer draws
everything's distance first and its colour second, two programs moved the same
rock to places a hair apart, and the colour was thrown away. So that first
drawing is off in browsers (`depth_prepass/enable.web`), and anything a shader
moves with `breathe()` lands on half millimetres.

### Speed

`scenes/bench.tscn` (also *Speed test* on the title) stands in fixed
places and records frame times, slowest 1%, draws, triangles, creatures,
lights, memory and load time. `docs/baseline.json` is the game before the long
way. `docs/long-way.json` is after.

Measured in a browser on a GTX 1060 Max-Q laptop, 1600x900, Medium, sound on,
no frame limit. Frames a second; "before" is the game before the long way
(8e9c7ea), "after" is 20b1bdb. With the usual limit of 60 it averages 55 to 60,
and 47 with everything at once:

| Place | Before | After | Slowest 1% after |
|---|---|---|---|
| Camp | 71 | 185 | 102 |
| Narrow way | 70 | 178 | 112 |
| Great cavern | 24 | 71 | 38 |
| Station | 27 | 76 | 50 |
| Nest | 26 | 67 | 52 |
| The mass, close | 25 | 55 | 38 |
| Hall | 41 | 89 | 68 |
| The void | new | 79 | 54 |
| Skitters | new | 114 | 72 |
| Upright Ones | new | 162 | 106 |
| Everything at once | new | 47 | 36 |

The target is 60, and never long below 45. What it took, and what to keep in mind:

- **The processor is the limit there, not the graphics card.** Timings from a
  software renderer say nothing about it. Measure on real hardware.
- **Measure with sound on.** A browser stays silent until somebody presses
  something, and silence is much cheaper. In a browser, open
  `index.html?bench=1&quality=1&frames=120` and click once while it loads.
  `&only=nest,mass` picks places and `&why=1` prices each part of the picture.
- **`web/shell.html` holds the biggest savings**: it stops the engine sending
  344 messages a second for every sound, stops it waiting for the drawing at the
  end of every frame, and builds graphics programs in the background, only those
  that are used. Keep all three when changing the page.
- **Nothing is drawn twice for its depth** in a browser; see the missing rock
  above. That made it faster too.
- **Starting an Ogg costs half a millisecond.** Short sounds are kept as QOA in
  `assets/audio/quick`. After `tools/make_sounds.py`, run `tools/quicken.gd`.
- **Anything done for the first time makes the picture stop.** `Rehearsal`
  draws every surface under every kind of light, and reads the short sounds,
  from the title on. In a browser a surface it has not met yet is missing from
  the picture for a moment instead.

### Adding things

- **A parameter:** add an `@export` and a line in `SPECS` in
  `creature_config.gd`. Its slider appears by itself.
- **A creature:** add a preset in the same file.
- **A body plan:** extend `Creature`, fill in `_grow`, `_live` and
  `_draw_body`, and add it to the `Plan` enum and `Creature.spawn`.
- **A passage:** add a room or tunnel in `cave_layout.gd`, then bake.

## Tests

    godot --headless --path . -s tests/run_tests.gd
    godot --headless --path . -s tests/run_tests.gd -- spine

They run the creatures and measure them: planted feet do not slide, spines stay
within their joint limits, a mass cannot propel itself in mid-air, a stiff
spine fails a corner that a supple one passes, and so on.

`tools/walk.tscn` plays the whole game by following the singing and prints what
it met, with any ending (`end=kneel`, `leave`, `queue`, `measured` and so on).
`tests/hollow.tscn` checks the office, the lines and the arena.
`tools/scout.tscn` takes stills of any place in it.

Straight halls are boxes in `CaveLayout.built`, and `CaveLayout.lined` says which
are tiled and which are concrete. That goes into the colour of the baked mesh,
and `rock.gdshader` has a cheap branch for it. Change either and bake again:
`godot --headless --path . -s tools/bake.gd -- hollow`.

`tools/trial.gd` prints one creature's progress for tuning, and
`tools/shots.tscn` renders stills and film frames of a staged scene. Both
explain their arguments at the top of the script.

### The singing

`tools/make_chant.py` sings the *Dies irae*, a thirteenth-century chant for the
dead, with the recorded choir in `tools/voices`. The recordings come from the
MuseScore General soundfont (MIT licence, notice in `assets/audio/VOICES.txt`,
which ships with the game). The tune and words are in the public domain.

To check a change to any sound, have the bot listen to a whole game:

    godot --headless --fixed-fps 60 --path . res://tools/walk.tscn -- end=kneel log=/tmp/heard.txt
    python3 tools/mixdown.py /tmp/heard.txt /tmp/heard

It writes a recording, a second one as a phone speaker would play it, and how
far the singing stands above everything else (8 dB on the short way).

## Known limits

- It was built on a machine with no graphics card or speakers. Frame rate has
  been measured on one laptop and on no phone. The sound's loudness and timing
  were checked from measurements, not by ear.
- One game cave, about three minutes long. It is a vertical slice.
- Being caught wakes you at the last chamber. There is no health, inventory or
  saving.
- The chant is recorded singers holding single notes, joined up into a tune. The
  consonants are made, so the Latin is clear but not perfect.
- The browser version is plainer than the desktop one: less fog depth, fewer
  shadows, simpler bodies at a distance.
- The Long One at its default stiffness can spend a minute or more working out
  a tight corner, and does not always get through.
- Limbs do not collide with each other, and creatures do not collide with one
  another.

### Hitboxes in The Hollow

Rock stops you by its distance field. Everything that stands about stops you by
`assets/caves/hollow_footing.res`: the ground in ten-centimetre squares, cut from
the props' own meshes, so a hitbox is the shape of what is seen
(`src/world/footing.gd`). After moving, adding or resizing a prop, cut it again:

    xvfb-run -a godot --rendering-method gl_compatibility --path . res://tools/touch.tscn -- out=/tmp/touch
    python3 tools/touch.py /tmp/touch
    godot --headless --path . res://tools/touch.tscn -- keep=/tmp/touch/cells.bin

It needs a display, because multimesh places cannot be read back headless. The
script also lists what is touching nothing, and any ground that can no longer be
walked to. What moves is named in `MOVES` there and is left out. `src/places/pile.gd`
lays heaps so that each thing rests on another.

The staff, the sorters, the lungs and what the factory knows about you are in
`staff.gd`, `sorters.gd`, `organs.gd` and `expected.gd` under `src/places/`.

## Not drawing what nobody can see

On a phone the time goes into triangles more than into anything else, so
whatever is placed one by one asks first. `Sightlines.shows(p, reach)` says
whether something at `p` could be in the picture: not behind rock, and, in the
browser renderer, not outside the view. The walkers, the loose hands and the
faces in the wall use it. The rows in the engine are split into blocks.

Detail goes down in steps. `PartRenderer.coarse(how)` takes 0 (all of it), 1 (a
few steps away), 2 (too far to count fingers) and 3 (a shape). The thinned
meshes are kept in `assets/forms`, so remake those after changing a mesh.

What a walker looks like must not depend on its place in the list, which changes
as people come into view: it has its own number in the instance's custom data.

The automatic test ends by standing still in the three slowest places and going
without one thing at a time. The answers are under `why` in its results.
`-- visits=why` does only that.

## Starting quickly

In a browser, asking a mesh for its own arrays reads them back from the graphics
card, and the page stops and waits each time. `Props.points(mesh)` asks once for
every kind of shape. Avoid `surface_get_arrays`, `SurfaceTool.append_from` and
`MultiMesh.duplicate` while a cave is being built.

The noise pictures, the leaves of the forest and where the rubble lies are kept
in `assets/forms` too (`Forms.picture`, `Forms.places`). Remake them with
`tools/forms.tscn`, both runs, after changing `tissue.gd`, `dressing.gd`,
`gore.gd` or a cave's layout. If a layout has changed since, they are worked out
again on the spot: slow, never wrong. The choir starts after the title is up.
