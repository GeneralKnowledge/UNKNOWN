# UNKNOWN

A procedural creature engine for Godot 4 and a cave laboratory to watch it in.
Nothing here is animated by hand. Creatures are a body plan and a set of
numbers; how they move comes out of contacts, weight, reach and joint limits.

This is a first prototype. It has three creatures (and a fourth with 140 legs),
one cave, live controls, and a generator for organisms nobody designed.

## Run it

Open the folder in Godot 4.5 or newer and press F5, or:

    godot --path .

There are no plugins, no imported assets and nothing to download: the meshes,
materials, cave and sound are all generated when it starts.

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
host needs no special headers, and the download is about 10 MB if the server
compresses it. It uses Godot's simpler renderer: no volumetric fog, ambient
occlusion or light passing through skin. On a touchscreen it adds a thumb stick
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

### Adding things

- **A parameter:** add an `@export` and a line in `SPECS` in
  `creature_config.gd`. Its slider appears by itself.
- **A creature:** add a preset in the same file.
- **A body plan:** extend `Creature`, fill in `_grow`, `_live` and
  `_draw_body`, and add it to the `Plan` enum and `Creature.spawn`.
- **A passage:** add a room or tunnel in `cave_layout.gd`.

## Tests

    godot --headless --path . -s tests/run_tests.gd
    godot --headless --path . -s tests/run_tests.gd -- spine

They run the creatures and measure them: planted feet do not slide, spines stay
within their joint limits, a mass cannot propel itself in mid-air, a stiff
spine fails a corner that a supple one passes, and so on.

`tools/trial.gd` prints one creature's progress for tuning, and
`tools/shots.tscn` renders stills and film frames of a staged scene. Both
explain their arguments at the top of the script.

## Known limits

- It was built on a machine with no graphics card or speakers. The simulation
  costs roughly 0.1 to 1.4 ms per creature per step there, but the frame rate
  on a real GPU, or on a phone in a browser, has not been measured and the sound has never been listened to.
- The Long One at its default stiffness can spend a minute or more working out
  the crook, and does not always get through.
- Bracing mainly keeps the Amalgamation from being thrown into disorder. It
  softens the hardest moment of an impact only slightly.
- Limbs do not collide with each other, and creatures do not collide with one
  another.
- They come to you and crowd you. There is no attack, no death and no game yet.
