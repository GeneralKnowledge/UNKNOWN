# What has been decided, and why

For whoever works on Hinterland next. Each point says how it is now, what was decided, and what waits until the finite world is built.
Written on 28 December 2026 with the tidying of the code, before the move to a repository of its own.

The test for every new system (Reuben): *if something happens in the world, can we explain who caused it, what changed, who noticed, and what happens because of it?*

## The three big questions

**One world or several?** One world, kept by separate systems. Each fact has one owner ("Who keeps what" in `README.md`), and the others ask it.
Not reached yet: villagers (`base/world.js`) and trade (`base/trade.js`) both know what a village holds, and do not tell each other. They are joined
when the finite world gives settlements their final form, not before, because both would be rewritten again then.

**What is remembered for ever?** Deaths of named people, crimes, wars, who owned a place, and buildings. Everything else fades: quarrels between
strangers within a week, small things within half a year, talk within two years. A browser keeps about 5 MB for a page. A new game takes
about 220 KB (it was 430); trade and war with their whole history are at about 100 KB after six years.

**Individuals or numbers?** Three kinds of people:

1. *Somebody*: has an id, a name, a home and a history. Villagers, drivers, gang members, soldiers while they are out, rulers.
2. *A number*: the thousand in a city, a garrison at home, the people of a farm in the trade. Counted, never walked one by one.
3. *A figure in the crowd*: drawn from the number when somebody comes near. Where they are follows from who they are and the hour, so only their death is saved.

A number may turn into somebody (a soldier is sent out), and that is the only way in. Far places stay as cheap as they are: whole days at once, no walking, no bodies.

Turning a number into somebody never makes anybody new: ten soldiers out of a garrison of 100 leave 90, and whoever comes home and is let go of is counted again.
Each such step is written down, so that it can be said of anybody which number they were counted in before, and when they left it.

## Identity

Now: ids are unique within one simulation and never used twice, also not for the dead. `World.who(id)` finds the living and the gone.
Decided: in the new world an id is unique in the whole world and belongs to one record of a person: `{ id, name, born, dead, folk, home, kin }`. What a
simulation knows besides (a job, a place in a company) is kept by that simulation under the same id. Nobody is made twice because two systems both need them.

**A past on the first day** (Reuben, 28 December 2026). Everybody who is somebody has come from somewhere, has a reason to be where they are, and has relatives, in
the cities as in the villages: one is a guard, another a baker, and favours, quarrels and missions grow out of that. So `home` is joined by `from` (where they
came from, and the event that brought them) and `kin` crosses settlements and trades. The past is written as ordinary events with days before the first
one, by the same rules as everything later; it is not a text made up for a page. Today the first villagers begin grown up
and without parents, and nobody in a city has a family.

**What the record has to be able to say**, also where little is filled in at first (Reuben, the same day; the design is in "Hinterland: a world with a past"):

- A person keeps one id when they move to another settlement, and after death, with everything that ties them to others.
- A household is something of its own, not the same as a family: members, a home, shared stores, income, duties, who joined and who left.
- A house, a mill or a sword outlives its owner. Who owns, who lives there and who works there are three different facts.
- A debt outlives whoever owed it, or whom it was owed to.
- Who knows of an event is kept apart from the event: who, how they learned it, how sure they are. Nobody knows of something because it happened.
- Only things that matter have a history of owners: weapons, heirlooms, buildings, boats, papers. Bread and firewood are amounts.

## Events

Now: two books. `World.s.log` for one square, with causes; `Ledger.deeds` for the whole map.
Decided: one form, `{ id, day, kind, by, to, who, what, n, at, place, why: [ids], w }`; `what` (a thing's id, or the name of goods) and `n` (how much) only where they say something. An event is never changed after it is written; what follows from it is a new
event that names it in `why`. `w` says how long it is remembered (0 to 3, 3 for ever). Systems hear of each other through events and do not call into each other.
Joining the two books waits for the finite world. New code uses this form from now on.

Ids of events are unique in the whole world, as those of persons are. Three things are related and kept apart: the *event* (what happened), the *change* (grain goes
from one store to another, once, when it happens) and the *knowledge* (who knows of it). Reading events again never changes anything a second time.

An event is not enough by itself: whoever writes it down also changes what it changed. A theft leaves one store fuller and another emptier; a death leaves a
household without an income and a post without anybody in it.

## Time

One clock: `st.era + st.T`, in days, the hour as the fraction. In the new world day 0 is the first day of play, and everything before it is negative. Simulations count whole steps (an hour in `World`, a quarter of an hour in `Trade`), never
go back, never repeat a step, and give the same result whether days pass one by one or all at once. The picture runs between steps and may not change
the outcome. How long a real day lasts (`DAY`) is a matter for the game, not for the simulations.

## Chance

The same seed and the same deeds give the same history. Each kind of thing draws from a stream of its own (`draw(s, 'weather')` in `base/random.js`), so a new
rule for one leaves the others as they were. Whoever makes up somebody for a purpose of their own uses a stream of their own (`trade.name('errands')`).
`Math.random()` is only for what nobody could tell the difference of: sparks, birds, the pitch of a footstep.
Not reached yet, and to be put right in the new world:

- Whether an animal bolts, how a blow lands and what is taken from somebody who is knocked out still use `Math.random()`.
- Bands of wanderers are drawn a little towards the traveller, and a square of country begins 130 days before somebody first comes there. So its history
  depends on when it was visited. In a finite world every place begins on the same day.

The same seed, version of the generator and settings always give the same world. That is for experiments, not a script: other first people, arrivals, weather or
fortunes have to lead to truly different histories, and a check compares worlds for that too.

## State, history and changes to the world

Three things, kept apart:

1. *The land as it was made*: seed, version of the generator, and in the new world the finished data itself, so that a change to the generator never changes a world that was chosen.
2. *Changes to it*: by hand in the editor, then by play: felled trees, buildings, bridges. A list laid over the land, never written into it.
3. *How things stand today*, and beside it *what happened* (events). Today's state is not worked out from events; events are there to be told, and as reasons.

## Saving

A save has a number (`VERSION` in `js/game/state.js`) and one step from each number to the next, each with a test. What can't be read, or comes from a newer page, is put
aside and not written over. A state with a hole in it never replaces a good one. Whoever plays is told when nothing is being kept.

## How it works now, point by point

| Question | Answer |
| --- | --- |
| Coordinates | Metres on one flat map, x east, z south. Numbers are exact enough for any distance; the picture is drawn relative to the eye, so nothing shakes far out |
| Life of a villager | Made by a birth, by coming in, or at the beginning; dies or leaves; the next day only the name is kept, for as long as anybody still speaks of them |
| Borders between squares | Villagers never leave their square, wanderers go out at its edge. Trade knows no squares. In the finite world there are no squares |
| Economy | Two that do not touch: villages among each other, and farms, towns and cities. To be joined, see above |
| Fights | The simulation decides when nobody is near. When somebody is, the picture plays it out blow by blow and reports back who fell. Never both for one fight |
| Finding the way | Roads as a net for carts and soldiers, straight lines round lakes and cities for the rest. Nobody finds a way round a house on their own |
| Speed | A square of country: about 1.5 ms a day. All trade: under 3 ms a day. Six years pass in one and a half seconds |
| When something breaks | A square or a valley that can't be read is grown again from its seed; a whole game that can't be read is put aside; the page says so |

## Next

1. The move. The game, its saves, tests and speed stay as they are; no simulation is changed on the way.
2. On paper: the record of persons, households, ties, ownership and events, with a version from the start, as part of the form of the world's data; and
   where the generator ends and the editor begins.
3. A world that grows: land, a few groups of people, and some 150 years in which settlements, roads and trade come about for reasons. A small tool of its own that takes
   seconds, so that many worlds can be compared, with the years to look through. Nobody places a town by rule. History in numbers keeps enough
   (births, deaths, who moved, who founded what) that the persons made from it later never contradict it.
   Its checks: births, deaths, moves and people made out of numbers add up; every settlement has a traceable beginning; every settlement can get food, water and what it
   lives on; people, families, events and places agree about what happened; the same seed, version and settings give the same world.
4. A trial with about 60 people whose lives touch each other: three generations, shared households, moves between settlements, a few trades that need each other, inheritance,
   debts and favours, knowledge that spreads imperfectly, one abuse of power, and consequences that last. By a first estimate a person with ties, knowledge and past takes 8 KB, so 60 fit in a browser's 5 MB, and from about 500
   on a save may have to be compressed or forget sooner. Measure before deciding, also how much a phone's browser really gives.
5. The two simulations on that one world, with one person and one event as written here.

The chosen world is saved whole. The game never runs the generator, neither while somebody plays nor to open a save. Until 5 no new system is built on `Realms` or on the endless map, because the finite world replaces both.
