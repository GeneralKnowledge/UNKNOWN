# Planetary Evolution Engine: v1 specification

One engine that takes a planet's starting conditions and works out what happens to it over billions of years. A new world is a new settings file, never new code. Phase 1, the dark planet, is built. Everything marked *planned* below is a design, open to change.

## Three rules

1. **Physics decides.** A specification that contradicts itself is refused with the reason. A planet with 0.35 Earth masses cannot claim Earth's gravity.
2. **Nothing is scripted.** Events are noticed after the fact by comparing the world before and after each step. Any story told about a run must come from its record.
3. **Say how far to trust each number.** Every value is labelled calculated, modelled or speculative, and the label travels with it to the viewer.

## How the parts fit

Modules never call each other. They read and write one shared world state, and each field has exactly one module that writes it. The engine refuses to start if two modules claim the same field.

| Module | Decides | Status |
| --- | --- | --- |
| Interior | Radioactive heat, mantle and core cooling, volcanism | Built |
| Surface | Temperature without a sun, air freezing out | Built |
| Water | Ice shell, ocean, dense deep ice, salt | Built |
| Chemistry | Hydrogen from rock, energy available to microbes | Built, first version |
| Climate | Sunlight, greenhouse, ice cover, carbon cycle | *Planned, phase 2* |
| Regions | Latitude bands, depth layers, land height | *Planned, phase 2* |
| Biosphere | Origin of life, organisms, ecology | *Planned, phase 3* |

A module is a class with four things: the fields it writes, `start`, `step`, and `limit`, the longest step it can safely take. To raise fidelity, swap one module for a better one that writes the same fields.

**Time.** Each step is as long as the most impatient module allows: a thousand years while the first ice forms, ten million once the planet is quiet. Runs can be saved and resumed from checkpoints with an identical result.

**Chance.** Five poorly known numbers, such as the stiffness of warm ice, are drawn from the seed. The same specification, seed and engine version give the same history. Conclusions come from many seeds, not one.

## The border between planet and life (*planned*)

Life sees only **habitats**: a place with a temperature, pressure, salinity, size, light, and a supply of each chemical. It never learns what kind of planet it is on. Life hands back only **exchanges**: how much of each chemical it took and released. The planet applies those like any other source, so oxygen or methane made by life changes the air through the same path as a volcano.

## Organisms (*planned*)

- **A genome is a list of parts, not a list of upgrades.** Each part is a protein-like function with numbers attached: a reaction it speeds up, a molecule it carries, a structure it builds, a signal it senses. Mutation changes numbers, and copies, deletes, joins or moves parts.
- **What a body can do is worked out from its parts.** Energy comes from the chemical reaction itself, using the habitat's concentrations. Every part costs energy and material to keep. Swimming speed, buoyancy and size limits follow from gravity, viscosity and density.
- **There is no fitness score.** A lineage grows if it gathers more than it spends in its habitat, beside its competitors.
- **Lineages, not individuals.** The engine follows populations of similar organisms, with births, deaths and mutations drawn at random. Rare events use detailed runs.
- **Origin of life is a dial, not an answer.** Nobody knows how likely it is. The engine finds where and for how long conditions allow it, then runs many seeds across a wide range of odds and reports how the outcome depends on them.

Known limit: evolution can only combine the kinds of parts the engine knows. New combinations are open-ended, new physics is not.

## The three experiments

| | Question | Passes when | Status |
| --- | --- | --- | --- |
| A. The dark planet | Can life last billions of years on internal heat alone? | The energy supply agrees with published work, life in a habitat with no energy always dies, and results hold over hundreds of seeds | Physical half built |
| B. The endless ocean | What lives without continents, and what does low gravity change? | Deep oceans seal off their floor where physics says so, and only gravity differs between paired runs | *Planned* |
| C. The mountain planet | How far can flight evolve in low gravity? | Mountain height is limited by rock strength, thin air makes flight cost more, and reaching escape velocity is checked as energy per kilogram | *Planned* |

**First answer to A.** For Nereid as specified, the ocean lasts about 3 billion years (1.6 to 4.0 in nine runs out of ten, 400 seeds) and loses contact with the rock at about 2. No run keeps an ocean for five. An Earth-mass planet with 20 km of water and Earth-like moving plates does keep one, in contact with rock, in the run with middle values.

## Checks so far

| Check | Engine | Known |
| --- | --- | --- |
| Mars, heat flow today | 19 mW/m² | 14 to 25 (Parro and others, 2017) |
| Mass needed for an ocean without a sun, Earth's share of water | between 2.5 and 4.5 Earths | about 3.5 (Abbot and Switzer, 2011) |
| The same with ten times the water | between 0.15 and 0.6 Earths | about 0.3 (same paper) |
| Europa, stiff part of the ice shell | 23 km | 29 ± 10 km (Juno); heat flow taken from the same paper |
| Earth, total heat flow today | 40 TW | 46 TW; the plate rule was matched to Earth, so this is a weak check |

Known weak points: the ocean's lifetime depends most on how stiff warm ice is, which is poorly known. Dense ice is taken to seal the sea floor, though salts may pass through it slowly (Hernandez and others, 2022). Freezing of dense ice releases heat that is not counted. "Moderate" tectonics is a halfway blend, not a physical theory.

## The projects suggested in the brief

| Project | Licence | Use |
| --- | --- | --- |
| ExoPlaSim | GPL 2 | Best fit for detailed climate in phase 2. Tidally locked planets are confirmed, air pressure tested from 0.1 to 10 bar. I could not confirm the weathering or glacier features |
| ASPECT | GPL 2 or later | Reference for mantle flow. Built for large parallel machines, so not inside the engine |
| Avida | LGPL, according to Wikipedia; its repository states none that GitHub recognises | Ideas only. Its organisms are programs, not chemistry |
| MESA | LGPL 3 | Could supply tables of how a star brightens, phase 5 |
| ROCKE-3D | Not checked | Scientific comparison only |

None of them is used so far. Copying GPL code in would put the whole engine under the GPL, so they should stay separate programs that exchange files with it.

## Next

1. **Phase 2:** a sun, a simple climate by latitude, the carbon cycle. Demonstration: a water world over a billion years.
2. **Phase 3:** habitats, the genome above, the origin-of-life dial. Demonstration: the dark planet and the water world, each evolving on its own.
