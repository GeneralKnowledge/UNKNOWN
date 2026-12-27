# Worlds: a universal evolution laboratory

Not one planet to look at, but many to learn from. The laboratory makes worlds, runs each of them several times through billions of years, compares all the histories with each other, and points at the ones that turned out unusual. Nobody has to know beforehand what to look for.

**The central rule: never try to create interesting aliens. Create interesting circumstances, let evolution respond, and find out what happens.**

Underneath is the Planetary Evolution Engine: it takes one planet's starting conditions and works out what happens to it. A new world is a new settings file, never new code. Everything marked *planned* below is a design, open to change.

## The layers

| Layer | Does | Status |
| --- | --- | --- |
| Stellar systems | Stars, their light, their orbits | None to three stars, checked for orbits that last. A star can be lost. Close planets keep one face to it |
| Planetary systems | Planets, moons, orbits, collisions | One planet or moon, or two planets of the same sun, on a round or an oval path. A giant planet kneads its moon |
| Planet physics | Interior, surface, water, ice, air, climate | Built, first versions |
| Habitats and chemistry | Seven kinds of places, what reaches them, what reacts | Built. Lower land, high ground and clouds are the newest |
| Biosphere | Origin, mutation, evolution, ecology, extinction | Built. More than one tree of life can share a planet |
| Exchange between worlds | Impacts, thrown rock, stowaways, several trees of life | Runs, for two planets |
| Experiment manager | Makes, schedules, pauses and resumes worlds | Built |
| Discovery engine | Compares histories and names the unusual | Built, first version |
| Universe viewer | All worlds, the finds, two side by side, any history in full | Built, first version |

Each layer knows only the ones below it. The engine cannot tell that it is part of an experiment.

## Scenarios

A scenario is a file of circumstances with room to vary: "a planet without a star, 0.2 to 5 Earth masses, water 3 to 100 km deep". It never asks for a kind of life. Eighteen run today. One of them, "Anything goes", draws as widely as the engine allows.

Every planet passes the engine's own physics check. A refused draw is kept with its reason and rolled again. A request in plain words works too (`python -m laboratory ask "..."`): fixed phrases stand for settings, and the answer lists what was assumed and what the engine cannot do yet.

**Three kinds of chance are kept apart.**

| Seed | Decides |
| --- | --- |
| Experiment | Which circumstances are tried |
| World | The fifteen numbers that science does not pin down, for this planet |
| Evolution | Origins and mutations, all of life's luck |

So a planet can be run again with other luck. If every history of it turns out strange, the planet invites it. If only one does, it was an accident.

## Running many worlds

1. **First look, cheap.** Four times as many candidates as needed get a quick run without life. It shows how the planet itself fares.
2. **Choosing.** 30% of the worlds are taken blindly. The rest are chosen for being unlike the others, never for looking promising, because a rare turn may come late.
3. **Full histories.** Each world runs several times with different luck.
4. **Closer study.** Any world can get more histories. Rerunning the most interesting ones with better models is *planned*; there are no better models yet.
5. **Replay.** Any history opens in the viewer at the moment that made it stand out.

Every history is saved about every 20 seconds, can be paused, and carries on exactly as if it had never stopped; a test compares the two number by number. Each keeps its specification, its seeds, a fingerprint of the source code and its complete state, so new questions need no new run.

## Discovery

There is no score for a world. Eleven signals are measured apart, and each history gets its rank among all living histories in each.

| Signal | Measured as |
| --- | --- |
| Novelty | How far its strangest species lies from the nearest likeness on every other world, in size, parts, feeding and place |
| Persistence | How much longer life lasted than on the eight planets most like it |
| Complexity | Kinds of parts in one body, weighed with its number of cells |
| Ecological change | The largest swing in what life as a whole feeds on, and how often that turns over |
| Convergence | How often separate lines gained the same part or habit, against what is usual |
| Divergence | How different two close relatives became in a short time |
| Migration | Lines that changed habitat, and along how many routes |
| Resilience | The deepest collapse that life recovered from |
| Rarity | Facts, and pairs of facts, that occur together in few histories. All pairs are counted, so nobody lists beforehand which to look for |
| Emergence | Combinations of place, size and feeding that no other world has |
| Invention | New designs that last, for each stretch of time in the last third of the history. See the next section |

Every find names its moment and rests on the record. Its sentence is filled in from measured values, never made up.

What this cannot see: anything the engine does not record, and behaviour, which the engine does not have. Rank depends on company: a history that stands out among fifty worlds may be ordinary among a thousand. With eleven signals and many histories, some will lead by luck alone, which is why the other histories of the same planet are shown beside each find.

## Does evolution keep inventing?

Four measures in the spirit of MODES ([Dolson and others, 2019](https://par.nsf.gov/servlets/purl/10104628)), in `laboratory/openness.py`. A history is looked at up to 16 times, at least two million years apart.

1. Only species with descendants still alive at the next look count. The rest is noise that chance alone would throw up.
2. Of those, only the parts that matter count: each part is taken away in turn, and if its owner grows as well without it, it is baggage.
3. What is left, with the power of ten of the size and the home, is a *design*.

| Measure | Meaning |
| --- | --- |
| Change | Designs that were not there at the last look |
| Novelty | Designs that were never there before |
| Complexity | The most parts that matter in one body |
| Ecology | Variety of designs side by side, in bits |

In three gardens of 80 million years 73 to 80 designs appeared, and new ones still came at the end, 2 to 3 at each look. That says nothing about a billion years. The number of designs that can be told apart is finite, so novelty must fade in the end, and a measure like this cannot prove that evolution is open-ended.

## The third universe

Fifty worlds were chosen from 200 candidates and run three times each, 150 histories of up to 4.5 billion years, with engine 0.13.0 and all nineteen scenarios. The histories took 3.5 hours of processor time. It replaces the second universe, whose oxygen bookkeeping was wrong.

| | |
| --- | --- |
| Histories in which life started or arrived | 86 of 150 |
| Worlds where it did every time, sometimes, never | 23, 10, 17 |
| Life learned to feed on light, and to split water with it | 61, 51 |
| Hunters | 38 |
| Bodies whose cells divide the work | 18 |
| Creatures large enough to see, a centimetre, ten centimetres | 11, 8, 3. The largest that lasted was 53 cm, none reached a metre |
| Life on land, on high ground, in the clouds | 24, 21, 12. Visible bodies on land in 1 |
| Creatures that fly | None |
| All life died out at some point | 18. It started again in 6 |

What the laboratory pointed at:

- **Kneaded moons hold most of the large creatures.** Eight of the eleven histories with visible bodies happened on three of the four moons that a giant planet kneads. The fourth boils dry after 43 million years. More heat keeps more vents fed, which may be the reason, but no run tests that yet.
- **World 9, a kneaded moon** under 7.4 km of sea, at 20 to 25 °C once its first ice had melted. In one history a rock killed the first life after a million years. It began again 113 million years later, and a drifting creature of half a metre followed, with ten kinds of parts. The other two histories of the same moon ended with 4 mm and with nothing.
- **World 31, a cold kneaded moon,** freezes over more than eighty times as the kneading waxes and wanes. It still had visible bodies in all three histories, and in one of them a creature of 2.5 cm on land.
- **World 28, scattered islands.** In one history life ended four times within 14 million years, while rocks from space still fell often, and each time it started again. Late in its history lasting designs were still appearing as fast as before. Then the star boiled the sea.
- **World 46, the troubled world,** has eruptions, extreme weather and a climate that swings. What most of life feeds on changed 81 times, and skin was invented 55 separate times. Nothing there grew larger than a cell.
- **World 12, colliding life.** Cells from the other planet settled in one history of three and joined the life that was there.

**A false find.** The first run of this universe had creatures of 1.2 m on a kneaded moon. Its tides brought about as much heat as its sun, and the climate left that heat out, so the moon froze and thawed hundreds of times instead of boiling. With the heat counted it loses its sea and nothing ever lives there. The worlds were chosen again after the correction. Histories the correction cannot touch were kept, and three of them, run again, came out identical.

What to be careful about. How readily life starts is a number nobody knows, and it decides the first two rows. "Large" follows from this engine's rules for bodies and has not been checked against real ecology. A body can grow from a cell to centimetres within a few million years here, which is too fast. On world 31 carbon dioxide builds up to hundreds of bar, nearly all of it frost, because the engine has no limit on how much carbon hard-worked rock can give.

## Three rules

1. **Physics decides.** A specification that contradicts itself is refused with the reason. A planet with 0.35 Earth masses cannot claim Earth's gravity.
2. **Nothing is scripted.** Events are noticed after the fact by comparing the world before and after each step. Any story told about a run must come from its record.
3. **Say how far to trust each number.** Every value is labelled calculated, modelled or speculative, and the label travels with it to the viewer.

## How the parts of a planet fit

Modules never call each other. They read and write one shared world state, and each field has exactly one module that writes it. The engine refuses to start if two modules claim the same field.

| Module | Decides | Status |
| --- | --- | --- |
| Tides | For a moon: how uneven its orbit is, and the heat of being kneaded | Built |
| Interior | Radioactive heat, mantle and core cooling, volcanism | Built |
| Surface | Temperature without a sun, air freezing out | Built |
| Water | Ice shell, holes that volcanoes keep open in it, ocean, dense deep ice, salt | Built |
| Chemistry | Places where life could be, and the chemicals that reach them | Built |
| Biosphere | Origin of life, evolution, hunting, extinction | Built, first version |
| Ocean | Mixes dissolved chemicals between places, applies what life takes and gives | Built |
| Climate | Sunlight, temperature by latitude, ice cover, carbon dioxide, loss of water. Takes the place of Surface when there is a sun | Built, first version |

A module is a class with four things: the fields it writes, `start`, `step`, and `limit`, the longest step it can safely take. To raise fidelity, swap one module for a better one that writes the same fields.

**Time.** Each step is as long as the most impatient module allows: a thousand years while the first ice forms, ten million once the planet is quiet, one million while anything is alive. Runs can be saved and resumed from checkpoints with an identical result.

**Chance.** Fifteen poorly known numbers, such as the stiffness of warm ice or how often life starts, are drawn from the world seed. The same specification, seeds and engine version give the same history.

## The border between planet and life

Life sees only **habitats**: a place with a name, a temperature, a volume, an exchange with the ocean, and a supply of each chemical. It never learns what kind of planet it is on. Life hands back only **exchanges**: how much of each chemical it took and released. The planet applies those like any other source.

The dark planet has three: the open ocean, hot vents, and water in cracks of the rock, where natural radioactivity splits water into hydrogen. A planet with a sun adds two:

- **Sunlit water**, the top 100 m of the sea with the air above it. Light, volcanic gas, and phosphate from rivers arrive here.
- **Land**, a thin wet soil. Gases reach a body faster than in water, but air dries it out, its full weight counts, and raw ultraviolet kills until oxygen shields the ground.

**Life changes the air, and the air changes the climate.** Oxygen, methane and hydrogen are followed as amounts. Methane warms the planet and oxygen destroys it (rates from [Claire and others, 2006](https://faculty.washington.edu/dcatling/Claire2006-Geobiology.pdf)). Buried dead matter takes carbon dioxide out of the air and leaves oxygen behind. Phosphate from weathered rock limits how much can live ([Reinhard and others, 2017](https://reinhard.gatech.edu/uploads/5/4/1/0/54106417/reinhard_nature_2017.pdf)).

## Organisms

- **A genome is a list of parts, not a list of upgrades.** Thirteen kinds: a reaction, a pigment that catches light, an intake, a mouth, a swimmer, a sensor, armour, glue that keeps cells together, folds that add surface, a stiff frame, a skin that holds water in, a way to rest through the dark, and wings. Three numbers belong to the whole creature: the size of its cells, the temperature it suits, and its shape, from round to thirty times longer than wide. Mutation changes their numbers, and copies, deletes, adds or rewires them.
- **A reaction is any of five electron givers with any of three takers.** With light, a sixth giver opens up: water, which leaves oxygen. One stage of pigments lifts an electron 0.9 V, so water takes two. Whether it pays follows from the concentrations around the cell. Nothing is named methanogen or predator; those are what the parts turn out to do.
- **Every part costs** energy and room in the cell. Size limits how fast food arrives. Swimming costs follow from drag, walking and flying from weight and size, and a tall body without a frame collapses. Large bodies live slower, by the number of their cells to the power 0.11, and guts and nerves cost energy whether used or not. The two are fitted to measured resting rates: 2.9 W/kg for insects, 1.3 for sea animals without a spine, 0.36 for fish and reptiles ([Makarieva and others, 2008](https://pmc.ncbi.nlm.nih.gov/articles/PMC2572558)). Single cells pay only what starving microbes need. Nothing moves more than 50 of its own lengths a second.
- **There is no fitness score.** A variant spreads if it gathers more than it spends beside the species already there. A new plan of parts counts as a new species.
- **Eating at a measured pace.** Small grazers reach a few times their own weight a day, set from flagellates that double about once a day ([table 2 of this study](https://pmc.ncbi.nlm.nih.gov/articles/PMC9303649)). A mouth takes what fits its width.
- **Species, not individuals.** The engine follows up to 16 species at once and solves how they share food and light. A species below one mole of carbon on the whole planet falls back to sleeping cells, which can return within 100 million years; after that it is extinct.
- **Matter balances.** Once a sunlit sea has settled, carbon, sulphur, phosphorus and electrons that enter and leave agree within 0.2%. In steps where life swings too fast to follow to the end, the engine extends the trend, never beyond what flows in.
- **Origin of life is a dial, not an answer.** Seeds spread the odds over a factor of a hundred and more, and results are reported with that dial next to them. No new life starts while old life is there to eat it.

**Turning points are noticed, not planned.** The record names the species behind each one: the first to feed on light, to breathe oxygen, to hunt, to be large enough to see, to live on land as a visible creature, to fly, and to go back to the water from there. None of these has to happen, and in most runs several never do.

**What the pictures show.** Size, shape, place, food and company are recorded. Each feature drawn stands for a part in the genome. How a part looks, how many eyes or legs there are, and every colour are drawing choices.

Known limit: evolution can only combine the kinds of parts the engine knows. New combinations are open-ended, new physics is not.

## Climate

The surface is 18 belts of latitude of equal area. In each, sunlight that is not reflected balances heat radiated away and heat passed to its neighbours. Heat loss through moist air with carbon dioxide comes from a published fit (Kadoya and Tajika, 2019). Ice reflects sunlight, so a planet can be warm or frozen under the same sun, depending on its past.

Volcanoes add carbon dioxide and weathering takes it out, faster when it is warm. Nothing tells the planet what temperature to have; that loop finds it. Four things are matched to today's Earth: clouds, the spread of heat, dry air, and the amounts from volcanoes and weathering. Earth's past is not matched.

Life is worked out with the carbon dioxide there was at the start of a step. As it runs low within the step, less is buried than life said, at half speed at the level before industry, and the oxygen that would have been left over is taken back.

**Faults this turned up in 0.13.** With life everywhere, temperature jumped by up to 26 degrees for a single million years. The main cause was old carbon in rock: when life swung too fast to be followed for a whole step, the air still got what a whole step would have freed, while the rock was charged only for the part. In the garden world, steps that differed by more than 8 degrees went from as many as 27 in 273 to none. The solver could also accept a runaway answer, since it judged the error next to the runaway number itself; in one Earth history a vent filled with 10^26 mol/m³ of oxygen and the sea never recovered. An answer that holds more than there was and what came is now refused. A moon kneaded by its giant could overshoot the balance of tides and heat loss in one long step, and its mantle leapt to 6,700 K; long steps now count in that hotter rock loses heat faster. Heat from inside now warms the surface once it passes 1 W/m²; before, a moon that got as much heat from tides as from its sun froze over again and again. `tests/test_climate.py`, `tests/test_life.py`, `tests/test_regions.py` and `tests/test_engine.py` keep all four.

## More than one star, and none

**Orbits.** A second or third star makes a close pair that the planet circles, or stands further out; its distance decides. Orbits that would not last are refused, with the limits that Holman and Wiegert (1999) found by simulation. The limit for a third star is a simple rule: at its nearest it must stay three times further away than the others ever part. Orbits then stay as they are. In reality they slowly change, and pull the planet's orbit along.

**Light.** The light of all stars is added, averaged over the orbits, and each star brightens at its own pace. Where the light swings because the path is oval or a star comes near every few years, temperatures are carried through whole rounds of the strongest swing. The quick dance of a close pair and eclipses are left out.

**Nights and winters for life.** Each place has three rhythms of darkness: night, winter, and the coming and going of stars. What lives on light first uses what it has laid by, then its own body. A small cell gets through a night easily and a winter badly; a large body lasts longer. A new part, *rest*, shuts a body down in the dark. Nothing tells life to use it. How much can be laid by and how long falling asleep takes are assumptions.

**Losing the star.** At a set moment the light ends. The air falls as snow, gas by gas, the sea freezes from the top, and only heat from inside is left. In first tests life near the surface ended within the first step, and life at the vents or in the rock went on, as long as liquid water touched them. What throws the star out, and what its passing does to the orbit, is not simulated.

## Always day, always night

**When it happens.** Tides end the spin of a planet close to its star. The engine takes this to be so from the start within 0.32 astronomical units, times the cube root of the star's mass. That is the rule by which habitable planets of stars up to 0.42 Suns are caught within 4.5 billion years (Kasting and others, 1993, as quoted by [Barnes, 2017](https://arxiv.org/abs/1708.02981)). On an orbit more than 12% uneven the planet turns three times in every two years instead. A settings file can also force it either way.

**Climate.** The bands of the climate model become rings around the point below the star. Heat travels 7.6 times as easily as on Earth and standing clouds send back about a tenth more light, both taken from a comparison with a three-dimensional model by [Checlair and others, 2017](https://www.arxiv.org/pdf/1705.08904). With one bar of air and Earth's light the night side freezes at about −25 °C while the sea by day stays open; with eight bars the two sides differ by some 12 °C. The midday point is probably too hot. Land is spread evenly over both sides. Water piling up as ice on night-side land, and heat carried by the sea, are left out.

**Red stars.** Ice sends back about half as much of a red dwarf's light as of our sun's ([Joshi and Haberle, 2012](https://www.arxiv.org/pdf/1110.4525)), air scatters less of it, and only about a fifth as much of it is visible. Pigments are assumed to use the same colours everywhere, which may be unfair to life under red stars. Flares and the bright youth of such stars are left out.

**Life.** Whatever needs light can live only on the day side, and never meets a night. Vents and rock do not notice.

## Rocks from space, and two planets side by side

**How often.** A 10 km rock strikes Earth about once in 100 million years. Larger ones are rarer by the power 2.2 of their size, and all were far more common early on, following the craters and ages of the Moon. This gives the young Earth about four rocks of more than 500 km, in line with [Marchi and others, 2014](https://doi.org/10.1038/nature13539). A setting multiplies the rate; at 0 nothing falls.

**What one does.** Half its energy boils the sea away from the top; all of Earth's sea takes about 3e27 J ([Siraj and Loeb, 2020](https://arxiv.org/abs/2006.12503)). Dust hides the sun, almost two years after a rock like the one that ended the dinosaurs ([Senel and others, 2023](https://doi.org/10.1038/s41561-023-01290-4)) and up to twenty after larger ones (the scaling is assumed). What feeds on light then lives on its reserves and starves; what feeds on that starves too; life on rock and vents hardly notices. A species that falls below a thousand bodies is gone. Left out: craters, gases from the impact, cooling under the dust, iron that takes up oxygen.

**Two planets.** A settings file can hold a `neighbour`, a second whole planet of the same sun. Both run in step. Rocks fast enough throw off 2.3e-4 of their mass as stones that stay cool inside ([Worth and others, 2013](https://pmc.ncbi.nlm.nih.gov/articles/PMC3870607/)). A set share of them lands next door: about 0.2% from Earth to Mars and 13% to Venus, some 4% in a tight system like TRAPPIST-1 ([Lingam and Loeb, 2017](https://arxiv.org/abs/1703.00878)). Only species whose bodies are under half a millimetre can ride along. Whether a stone brings anything alive is unknown, so it is one of the uncertain numbers: one stone in 100,000, ten times more or less. Pairs that circle too close to stay apart are refused (Gladman, 1993).

**Several trees of life.** Each origin of life fixes the handedness of its molecules and its building blocks by chance, and its descendants keep them. An eater can use only 60% of a body with other blocks and 20% of one with mirrored molecules (both assumed). Newcomers get no other help or handicap: they settle only if they can grow on what the residents leave. In trial pairs that both started with life, the strangers sometimes died out, sometimes lived on beside the residents and sometimes became the larger part of life. How often each happens has not been counted yet.

## Air rich in hydrogen

**Heat.** Hydrogen molecules that collide absorb heat at every wavelength, so thick hydrogen lets a planet cool only from high up, where it is very cold. The engine uses one formula for this, matched to one case of [Pierrehumbert and Gaidos, 2011](https://arxiv.org/abs/1105.0021): 10 bar keeps a planet at 0 to 10 °C four to six times as far from its sun as Earth. Their cases with 40 and 100 bar then come out within a half. Without any star, about 1,000 bar keeps an Earth-sized planet above freezing with the little heat it has of its own, as [Stevenson, 1999](https://doi.org/10.1038/21811) said. Mixed with CO₂, one part in a hundred already counts ([Ramirez and Kaltenegger, 2017](https://arxiv.org/abs/1702.08618)).

**Loss.** A star's hardest light drives hydrogen off, fastest when the star is young. Near a sun the air is gone within some hundred million years; beyond about five times Earth's distance it can last. Without a star it stays. Red dwarfs strip a planet faster than the engine thinks.

**Life and the air.** Where such air touches open water, life can feed on the air itself. Nothing is made from nothing: four hydrogens and one CO₂ give one methane, and the carbon has to come from volcanoes, from a planet's limited store (120 parts per million of its rock). Over a few billion years life can turn most of the hydrogen into methane. Methane is taken to hold in less heat, so the planet cools. In the trials some biospheres froze their own sea this way. How much heat methane holds in under such pressure is an assumption that this result hangs on.

**Oxygen** that life sets free burns with the hydrogen within a year.

Two scenarios use this: a planet warm without a star, and one that is thrown out with its air and its life. Left out: hydrogen dissolved in magma, helium, and light absorbed by methane.

## Land with height, clouds, and flight

**Mountains.** Heights of land fall off exponentially, with Earth's mean of 840 m, up to the peak that rock can bear at its foot: 9 km at Earth's gravity, 24 km at that of Mars, where Olympus Mons stands about 22. Weaker gravity lets all land stand higher, so it also takes more water to cover it. A setting, `relief`, makes a planet flatter or up to three times more rugged. The highest fifth of the land is a place of its own, with thinner soil.

**Air up there** thins with height by its weight and temperature, and cools by 6.5 °C a kilometre on Earth. Weak gravity stretches the air as much as the mountains, so a mountain twice as high there reaches into air just as thin. In air much thinner than Earth's, height hardly cools the ground. Not included: snow on the mountains does not change how much light the planet sends back, and rain does not differ between slopes.

**Clouds** are a place to live too: droplets with sunlight, the gases of the air and a little phosphate from dust. They rain out once a week, dry up half the time and give no shelter from ultraviolet light, so only what grows very fast can stay. Heavy bodies fall out unless they fly. The rain-out time, the share of dust and the amount of water are assumptions, not checked against measurements.

**Flight.** Wings are a part like any other. What a body needs to stay up grows with gravity and size and falls with thicker air and larger wings, tied to the heaviest birds that beat their wings, about 15 kg. By that rule a person could fly on Titan. Crossing the same distance costs a third of walking. Costs fall with body mass by the measured laws for walking and flying; the exponents are well known, the two factors (10.7 and 3.6 J per kg and metre at 1 kg) are quoted from memory. A flier also escapes most hunters without wings. It needs a thousand cells or more, a size of 0.14 mm or more, and must spend a thousandth of its time in the air, or it keeps no strength for it.

**What happened.** In a first version microbes grew wings, because any small body could float and wings only had to hide it from hunters. That was a fault in the rule, not flight, and the last three conditions removed it. With them nothing flew: not in 8 runs of an Earth-like planet, nor in 16 of a small, rugged one with six bar of air, although life reached the high ground in 7 of the first 8. The reason lies in the engine. Its large animals live so slowly that they cover less than a few millimetres a second on average, a long way below real ones, and flight does not pay at that pace. That comes from the cost of living, which is set by starving microbes and scaled up by size.

## Limbs

A genome can hold sets of limbs. The gene gives five numbers: their share of the body, how many, how long, how flat and how stiff. Nothing says leg, fin or arm. What a limb is good for follows from its shape:

- **Stiff struts carry a body over land.** Without them it creeps, which costs a slug 904 J for each kg and metre, 19 times what walking costs an animal of its weight ([Denny, 1980](https://scilit.com/publications/1b707f19964471c7accd9a26a3ae28fc)). Walking gets cheaper with leg length to the power 0.77, from ants to elephants ([Pontzer, 2007](https://cob.silverchair.com/jeb/article/210/10/1752/9479/Effective-limb-length-and-the-scaling-of-locomotor)). Legs that share too little tissue among too many or too long struts bend. Fewer than six feet need senses for balance.
- **Flat blades push water** better than a plain body does; anything else that hangs from the body slows a swimmer.
- **Soft arms reach further and hold prey** larger than the mouth alone could take. Long thin ones hold weakly.

In trials that let mutation tune one animal in air with oxygen, food everywhere made limbs a waste. With sparse food a 20 cm animal without legs starved and one with six stiff legs lived, and swimmers grew soft arms unasked. How much limb is needed, how well arms hold and how badly limbs drag are assumed numbers.

## Starting with a living planet

`biology.founders: true` gives a planet 23 species to begin with, from germs of half a micrometre to a swimmer nearly two metres long: drifting green cells, a sea ribbon, ground cushions and a tall branching stem, crawlers, walkers on two, four, six and more legs, fliers, finned swimmers and soft-armed hunters (`planetengine/life/founders.py`; a list of your own works too). They are assumptions, and the record says so: they are marked "given", nothing they can do counts as a first, and from the first step they live by the same rules as anything that evolved. What cannot find a living is turned away, and the record says that as well. `worlds/garden.yaml` is an ordinary planet that starts this way, with 0.21 bar of oxygen.

Creatures of very different size only live together because of three rules added for this. Food comes in pieces of six sizes, and a mouth fits some better than others. Small bodies are eaten and washed away faster, large ones need more food per meal but less per kilogram. Tall plants shade short ones.

## Regions

A planet with a sun has a warm and a cold sea, warm and cold low land, high ground, and a far continent. The coldest third of open sea and land counts as cold, if it differs by 3 K or more. Each has its own temperature, light, day lengths, water chemistry and species. The seas share the deep and the air. A species spreads to a place only if it can grow there, and adapts there by the same mutations as anywhere.

The far continent holds 0.3 of the warm low land. What swims, flies or is smaller than a millimetre crosses the sea; for anything else a crossing takes luck, 2% in a million years. Where plates move, the continents meet once in 400 million years and stay joined for a fifth of that. The shares and the odds are assumed; the rhythm is about that of Earth's supercontinents.

**Faults this turned up.** Light used on dead matter destroyed its phosphorus. The open sea could lose oxygen at a rate set by how little it held at the start of a step. What land life left in the air was counted at the wrong length of step. When life swings too fast to be followed through a whole step, some flows were counted for all of it and others only for the part that was followed, so oxygen came from nowhere or vanished; one planet reached six times Earth's whole air. All are repaired, and `tests/test_regions.py` weighs the seas at every step. They touched every planet with a sun, so results recorded with engine 0.12 and earlier would come out differently now.

**In eight gardens followed for 50 million years** animals over 40 cm lived on to the end in all eight, the largest 13 m. Oxygen stayed between 0.1 and 0.95 bar. Three planets that started from single cells alone ranged from 0.03 to 2.3 bar over 500 million years. That range is a weak point: Earth has probably kept within 0.15 to 0.35 for 400 million years, helped by fires, which here only limit peat. Large swimmers rarely find a living.

## Disasters and slow change

All are options, off unless asked for (`disasters` in a planet's file). They set circumstances. What dies, what moves and what follows comes from the ordinary rules.

- **Great eruptions**, about one in 25 million years at the setting 1, or at a year you choose. Each pours 1e17 to 2e18 mol of carbon into the air over a hundred thousand years and opens with ten years of cold under a veil of sulphur. The end-Permian ones gave an estimated 3,900 to 12,000 billion tonnes of carbon in about 75,000 years, with CO2 rising six-fold ([Wu and others, 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8035180)).
- **Extreme weather**: years of drought, heat, cold or storms in one region, at random, or anywhere you choose. Every species grows or starves through those years as it would if they lasted, and so does what feeds on it. A share of one in a thousand sits it out somewhere, far fewer in the worst. How often such years come over millions of years is not known, so the rate and strength are assumed.
- **Slow change**: a swing of the whole climate over a period you choose, or one long warming or cooling. It is given as heat in W/m2 and not explained.
- **Rocks from space** at a chosen year, besides the random ones.

The record counts species before and at the lowest, and the years until nine in ten are back. In one garden a 12 km rock took 12 of 22 species, and 19 million years later life still had not made up for it. Most eruptions there cost nothing or three species.

**Weak points.** An eruption of 1e18 mol raised CO2 by 1.4 times, not six: the engine's sea takes up carbon as if it always had lime to spare. No acid rain, no poisoned air, no ozone loss, no spreading fires. So eruptions are probably too mild here. Weather is spread over a region in one stroke.

## Viruses and parasites

An option (`biology.viruses`), on in the garden. They are followed as strains that live on a host, not as bodies with a chemistry of their own. A strain has a key that must fit its host's lock, a breadth, a kind of host it is made for, and a harm. Locks drift by mutation and pass from parent to child, so relatives share diseases and a changed lock is an escape.

A strain lasts only where hosts live close enough together for each infected body to infect another. For a germ in the sea that comes out at some ten thousand cells of one variety in a millilitre; viruses of a common sea bacterium take off at [about a thousand](https://uni-due.de/imperia/md/content/water-science/ws0910/2031b_02z_ws0910_suttle_marine_viruses.pdf). Above that density more fall ill, so strains hold down whatever is most common. A body can evolve a guard, an immune system, which costs upkeep.

Harm is not set. More of it sends out more offspring for a shorter time, and the variants that spread best replace the others. Where hosts are guarded, a strain does best by being more harmful, as [Gandon and others (2001)](https://link.springer.com/article/10.1038/414751a) found for vaccines that do not block infection.

In four gardens followed for 30 million years strains appeared 208 times and leapt to another host 74 times. In each some species evolved a guard, unasked. In two of them a species died out right after a new strain took hold in it, one of 12 cm and one of 4 cm.

**Assumed**: how often strains appear, everything about large bodies (contact, days ill, share that dies), how fast keys and locks drift. A parasite is a slower, milder strain that stays longer; its body, eggs and other hosts are not followed.

## Colonies and divided work

Staying together and sharing out the work are two separate steps. Cells with glue form a colony of equals: harder to swallow, but each cell still feeds and breathes for itself. Only with *roles*, genes that let cells of one body become different, do folds carry food inward, do mouths swallow more than one cell could, and do limbs and wings work. Roles cost room in every cell. In a large, divided body some cells turn against the rest and raise its deaths, unless a guard finds them.

None of this is made to happen. Of two planets that started from single cells and ran for a billion years, both formed colonies often, one divided the work, and neither got large bodies from it. **Assumed**: how many genes it takes to divide the work and how much harm rogue cells do.

## Ice with holes, and moons that are kneaded

**Holes in the ice.** On a planet frozen from pole to pole, light normally reaches no water. Volcanoes change that. Holding ice to a metre thick takes as much heat as a metre of ice conducts, so the open share follows from the magma that comes up. The deeper the water, the more of that heat spreads out before it reaches the ice (an assumption: a third is left after 3 km at Earth's gravity). Ice that flows in from the sides is not counted, so the holes are more likely too large than too small. Isfell keeps about one part in 6,000 of its surface open, and life learned to use the light there in 9 of 24 runs.

**Kneading.** A moon on an uneven orbit is squeezed and released on every lap. The heat follows the standard formula for a moon that keeps one face to its planet, with rock that yields by Andrade's law. The soft layer that does most of the rubbing is matched to Io: the engine gives 1.0e14 W, the measured amount. How uneven the orbit gets, and how slowly that swings, belong to the settings file. Moons that would be torn apart or pulled away by the star are refused. Tides in the sea and in the ice, and the orbit losing energy, are left out.

Left out of the climate: temperatures through the seasons, and clouds that react to climate.

## The three experiments

| | Question | Passes when | Status |
| --- | --- | --- | --- |
| A. The dark planet | Can life last billions of years on internal heat alone? | The energy supply agrees with published work, life in a habitat with no energy always dies, and results hold over hundreds of seeds | Built, first answer below |
| B. The endless ocean | What lives without continents, and what does low gravity change? | Deep oceans seal off their floor where physics says so, and only gravity differs between paired runs | Started, see below |
| C. The mountain planet | How far can flight evolve in low gravity? | Mountain height is limited by rock strength, air thins with height, and flight needs power that follows from gravity, air and size. Reaching escape velocity is not modelled | Hardly: nothing flew in 24 runs of rugged worlds. In one of 24 Earth histories a flier a millimetre long arose |

**First answer to A.** For Nereid as specified, the ocean lasts about 3 billion years. No run of 100 keeps it for five. Life started in 49, always at vents, and in every one of them something is still alive after five billion years, but only in the cracks of the rock: the vents close and the ocean freezes above it. Hunters appeared in 23 of those runs, bodies of eight cells or more in 10, and a body large enough to see in one.

How solid is that? Whether life starts is mostly our own dial. That it lasts leans on one assumption, that the cracks stay wet and warm. It does not lean on the size of the supply: with a tenth, a hundredth and a thousandth of the hydrogen, four of four runs still ended alive, with living matter shrinking in step (tested with an early version).

**First look at B.** Thalassa has half Earth's mass, 12 km of water and no land, slightly nearer to a sun like ours. Its oceans boil in all 24 runs, at almost exactly 4.52 billion years. The brightening of its sun alone decides the moment; what the seeds change does not matter for it. Life started in 19 runs, learned to use light in all 19, and died with the oceans. In 9 the air held more than 1% of Earth's oxygen for a time. Nothing grew large enough to see. The gravity comparison is still to do.

**All worlds that start without life, engine 0.13.** The count is over 24 seeds each, 100 for Nereid, not chosen by result.

| | Runs | Life | Splits water | Oxygen above 1% of ours | Cells share out the work | Visible bodies | Froze over |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Nereid, no sun | 100 | 49 | 0 | 0 | 5 | 1 | always under ice |
| Thalassa, all ocean | 24 | 19 | 17 | 9 | 2 | 0 | 0 |
| Skerra, 2.6% land | 24 | 17 | 17 | 16 | 6 | 1 | 1 |
| Isfell, under ice | 24 | 17 | 4 | 0 | 7 | 5 | always under ice |
| Ondra, kneaded moon | 24 | 18 | 16 | 17 | 6 | 4 | 7 |
| Earth, the check | 24 | 18 | 18 | 16 | 5 | 1 | 8 |

Large bodies are much rarer than with engine 0.12, where about half of all living histories had them. Two things changed: a large body now needs cells that share out the work, and it pays the cost of living of measured animals. Life started from single cells mostly stays small for billions of years, as it did here on Earth. In the one Earth history with visible bodies the first was a millimetre long, lived on land and flew, after 4.1 billion years; ten centimetres came 240 million years later.

**The garden.** It starts with 23 species, from germs to animals of metres. After 200 million years something was alive in all 24 runs. A plague nearly ended a species in 23, and land creatures returned to the water in all 24.

## Checks so far

| Check | Engine | Known |
| --- | --- | --- |
| Mars, heat flow today | 19 mW/m² | 14 to 25 (Parro and others, 2017) |
| Mass needed for an ocean without a sun, Earth's share of water | between 2.5 and 4.5 Earths | about 3.5 (Abbot and Switzer, 2011) |
| The same with ten times the water | between 0.15 and 0.6 Earths | about 0.3 (same paper) |
| Europa, stiff part of the ice shell | 23 km | 29 ± 10 km (Juno); heat flow taken from the same paper |
| Earth, total heat flow today | 40 TW | 46 TW; the plate rule was matched to Earth, so this is a weak check |
| Hydrogen left over by microbes that eat it with CO₂ | 1 to 100 nM | About the energy limit seen in nature; not matched on purpose |
| Early Earth under a sun 30% fainter | Life changes its air. 8 of 24 runs froze over for a time | Rocks show liquid water for almost all of that time |
| Warming from doubled CO₂ | 3.1 °C | 2.5 to 4 likely (IPCC, 2021) |
| Distance beyond which a frozen Earth can never thaw | between 1.25 and 1.3 times Earth's | about 1.27 ([Turbet and others, 2017](https://arxiv.org/abs/1703.04624)) |
| Sunlight that turns Earth to steam | 1.08 to 1.10 times today's | about 1.10 ([Leconte and others, 2013](https://arxiv.org/abs/1312.3337)); chosen to agree |
| Tidal heat of Io | 1.0e14 W | 1.0e14 W; matched |
| No energy supply | Life always dies | It must |

Known weak points: Earth is a poor match for the real one. It freezes over in a third of the runs, up to 13 times in one, where rocks speak of two or three; and its oxygen arrives at times unlike the record. A single species of large creature can outweigh all life on the real Earth. Once a planet's oceans boil, its temperature is no longer worked out: everything is taken to be steam over glowing rock, with no way back. The ocean's lifetime depends most on how stiff warm ice is, which is poorly known. Dense ice is taken to seal the sea floor, though salts may pass through it slowly (Hernandez and others, 2022). Supplies of hydrogen, CO₂ and sulphate are scaled from Earth and may be off by ten or more. Most cells live near the smallest size the engine allows, so that limit matters. Freezing of dense ice releases heat that is not counted. "Moderate" tectonics is a halfway blend, not a physical theory.

## The projects suggested in the brief

| Project | Licence | Use |
| --- | --- | --- |
| ExoPlaSim | GPL 2 | Best fit for detailed climate in phase 2. Tidally locked planets are confirmed, air pressure tested from 0.1 to 10 bar. I could not confirm the weathering or glacier features |
| ASPECT | GPL 2 or later | Reference for mantle flow. Built for large parallel machines, so not inside the engine |
| Avida | LGPL, according to Wikipedia; its repository states none that GitHub recognises | Ideas only. Its organisms are programs, not chemistry |
| MESA | LGPL 3 | Could supply tables of how a star brightens, phase 5 |
| ROCKE-3D | Not checked | Scientific comparison only |
| [VPLanet](https://github.com/RoryBarnes/vplanet) | MIT | Closest relative on the planet side: orbits, tides, stars, escape, ice. Could check ours |
| [ALIEN](https://github.com/chrxh/alien) | BSD 3-Clause | Bodies of linked cells with genomes. Needs a recent graphics card. Ideas only |
| DISHTINY, [Moreno and Ofria, 2022](https://www.frontiersin.org/articles/10.3389/fevo.2022.750837/full) | Article CC BY; no licence for the code found | Its rule for groups of cells is the model for the colonies planned below |
| MODES, [Dolson and others](https://peerj.com/preprints/27249v2.html) | Method | Four measures of open-ended evolution: change, novelty, complexity, ecology |

None of them is used so far. Copying GPL code in would put the whole engine under the GPL, so they should stay separate programs that exchange files with it.

## Running it in a browser

The page can run the engine itself, for a planet that a visitor sets up. `browser/build.py` rewrites the engine's fast functions from Python to C++ (numba supplies the types), compiles them for browsers, and packs them with the engine's own source, [Pyodide](https://pyodide.org) (MPL 2) and numpy (BSD). On one computer the C++ and the numba version agree but for rounding, which grows slowly along a history. Between a browser and that computer the last digits of functions such as the exponential differ, so chance falls differently: a rerun of the same seed starts with the same planet but its family tree soon goes its own way.

## Next

In this order. Each piece has to work alone and in every scenario before the next one starts.

1. **Livelier animals.** Done: the cost of living is that of measured animals.
2. **Bodies with limbs.** Done, see "Limbs".
3. **Start with a living planet.** Done, see the section of that name.
4. **Regions.** Done, see "Regions". Closed lakes under ice are not in it.
5. **Disasters and slow change.** Done, see the section of that name.
6. **Viruses and parasites.** Done, see the section of that name.
7. **Colonies.** Done, see "Colonies and divided work".
8. **Measures of open-ended evolution.** Done, see "Does evolution keep inventing?".
9. **Open release.** Licence chosen (MIT) and the guide for adding features written. Its own repository comes next.

Still missing besides: what the engine lacks for Earth's freezes and oxygen.
