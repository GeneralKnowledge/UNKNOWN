# Hinterland (working title)

Every land there is so far, joined into one map that can be walked across: the overgrown valley (Verdure), the endless forest (Weald),
the desert with towns (Ashlar) and the old empty desert (Erg). It is those four games' own code, not a copy: `desert/`, `ashlar/`,
`valley/` and `weald/` are imported, so whatever is made better in one of them is better here. Read `base/README.md` first.

## The map

The mountains and the valley are in the north. Its river runs out into a lake, and there the roads part: west into the forest,
south-east to the towns, north-east to where the old desert has covered the road. Beyond that the map goes on for ever in lands of
about 12.8 km, pulled out of shape by `bend()` in `js/lands.js`, each one of the three that have no end. Borders are about 700 m wide: the trees thin out, then the sand comes through.

The storm circle (`base/stormring.js`) stands east of the lake where the grass runs into the sand, at `RING` in `js/lands.js`; `level()` in
`js/map.js` makes the ground flat and bare for it. It is a part of its own, like the lands. `js/air.js` takes its wind, its darkness and its calm from it.

## The people of the open hand

A people of the forest like the others (`cult` in `SORTS`, `weald/js/shire.js`): they farm, trade, marry and quarrel. Only their dark red
robes with a pale hand tell them apart, and that most of them walk to a hill in the wood at nightfall (`rite` in `base/world.js`, which any
people may have). `weald.cult` in `js/lands.js` says which shires have them; the game Weald on its own has none. Their hill is `hidden`: it
is never on the map and nothing says where it is.

- `js/hollow/cave.js` is what is under the hill, `cult.js` who may go down there and what comes of it, `chant.js` the singing (recorded
  choir, licence in `VOICES.txt`: keep the credit).
- What lives there spares them. `st.cult` says the player is one: by kneeling (Rest) in the hall for nine seconds, until they strike one.

## How it is put together

- `js/lands.js` says which land lies where and tells the four games, through `base/where.js`: where each begins (`at`), whether a place
  is theirs to build on (`fits`), how near their border it is (`inner`). It has to be loaded before any of them.
- `js/map.js` is the ground: each land's own height, mixed by its share, then the lake and the roads that join them. `out.hue` above 0 is
  how thick the wood is, below 0 is sand, beyond -1 is how red the sand is. `where.over` tells each land what the ground really is.
- `js/shade.js` draws it: the sand's shader and the turf's, breaking up into each other between the two.
- `js/air.js` is one sky: desert weather over sand, rain and mist over woods, thunderstorms (`wild`) over all of it, haze, dust and light somewhere between at a border.
- `js/old-desert.js` and `js/peoples.js` are what each game's own `main.js` does to keep its land going. Each is a `stage.part()`, switched
  off whole when nobody is near enough to see it.
- `js/atlas.js` is what the map (`base/chart.js`) shows and which names stand over places from the air. Hidden places are left out on purpose.
  Everything else is shown for now; later it is meant to be found by going there.
- `js/outskirts.js` is the country between the places: what lies about in every land (`LISTS`; the busier a road, the more lies beside it), what each
  household keeps in its yard, and the houses and boats of those who live alone. `nobody.test` keeps it off ground where something else has its own things.
- `js/lone.js` says where fishermen and hunters live, and clears the ground and treads the paths there. `js/loners.js` is who they are and
  what they do all day: `where(e, i, day)` follows from the hour alone. Whoever is killed stays dead (`killed alone` in the ledger), and somebody else moves in 45 days later.
- `js/main.js` puts the game together, and `js/game/` holds what the lands share: see "Who keeps what".

## Who keeps what

Everything shares one object, `g` (in the browser's console it is `game`). Each part in `js/game/` is a function that is given `g`, keeps what
is its own in plain variables nobody else can reach, and gives back what the others may use; `join.js` puts that on `g` and refuses
two parts that offer the same name. `g` is frozen once the game stands. What decides and why is in `DECISIONS.md`.

| What | Kept by | Everybody else |
| --- | --- | --- |
| The traveller: place, hour, what they carry, what is thought of them (`g.st`) | `state.js` says what there is and brings older saves up to it | may change it, but adds no field of their own |
| Which lands are awake, their people as one crowd, which day the dunes lie as (`landT`), each land's share here | `country.js`, asking every land the same through `js/part.js` | reads `g.share`, `g.landT`, `g.crowd` |
| The ground underfoot, what is in the way, the figure | `walking.js` | |
| What is in reach, and the two buttons for it | `taking.js` | offers something in its `hands(st)` |
| Fighting, and waking up afterwards | `beaten.js` | |
| The order of one frame, how fast time goes, the hour the sky shows | `frame.js` | calls `jumped()` after changing the hour, `dazzle()` after a doorway |
| What is heard | `hearing.js` | offers `sound()` |
| Being somewhere else at once: `visit`, `soar`, `sleep`, `pass` | `going.js` | |
| Title, menu, keys and buttons; the pages; news at the foot of the picture | `menu.js`, `pages.js`, `news.js` | `g.hint(line, seconds)` |
| Saving, beginning again, setting a game aside for a test | `saving.js`, with `base/keep.js` | offers `save()` and `load()` |
| Villagers and their quarrels, one `World` for each square of country | `base/world.js`, opened and put away by `base/realms.js` | changes it only through its methods (`strike`, `take`, `wrong`) |
| Carts, gangs, garrisons, rulers, wars | `base/trade.js`, one `Trade` for the whole map | the same (`hit`, `settle`, `plunder`, `fell`) |
| What must never be forgotten | `base/ledger.js` (`st.book`) | `note()` |

`js/lands.js` has to be loaded before any of the four games: it is the first import in `main.js`.

## The living world

- `js/roads.js` turns the villages, farms, two cities and their roads into one net; `base/trade.js` runs everything on it, player or no player:
  carts, robbers, patrols, hunters, hunger, loyalty, armouries, rulers and commanders, wars. It is plain numbers and advances by days at once.
- `js/wayfarers.js` gives bodies to whoever of that is near, and hands back what is done to them. Also whoever hides in the deep forest.
- `js/city.js` is Meridian and Hartholm. Where each of the thousand is follows from who they are and the hour, so nothing about them is saved but the dead.
- `js/powers.js` (with `base/standing.js`) says who hates whom, and so who minds whom one is friendly with.
- `js/craft.js` is what hands can do: felling, fires, building, and what others then make of it. `js/errands.js` is what people ask for. It holds several at once, each of its own kind: a new kind is a class with the parts listed at its top, and `js/caravan.js` is the one to copy.
  An errand starts from something in the ledger that really happened, works on the one real thing there is (that load, that camp), and ends by itself when somebody else has settled it.
- `base/ledger.js` (`st.book`) is what never gets forgotten: deeds, felled trees, buildings, a summary of each square of country.
- Nothing is scripted to happen. If something ought to happen more often, change a rule, then run `tools/alone.mjs` over several worlds.

## Walking with friends

`js/friends.js`, with `server/`. Only a page given out by `server/server.mjs` has it; the private link stays a game for one.

    cd hinterland/server && npm install && ADMIN=... FRIEND=... npm start      # two different keys of 16 letters or more

The link is the address with `#k=` and a key on the end. FRIEND's lets somebody walk along; ADMIN's also gives going to anybody, bringing them, looking
round unseen, and the hour and the weather for all. Without a right key the page is a game for one. `KEPT` names a file for the seed, day and weather.

- Shared: the land, the hour, the weather, and where everybody is, what they hold, and when they strike or sit. The server keeps the hour and the weather.
- NOT shared: people, animals, fights, what has been taken, felled or built, trade, who has died in the cities, desert storms. Each page works those out for itself, from the same seed.
- A page is believed about where its walker is. That is fine among friends; a game against strangers needs base/net/predict.js on both sides.
- Time hurries only when everybody rests. Whatever sets `st.T`, `st.night` or `skies` in the admin's page is noticed and passed on; in a friend's it is put back.
- Somebody else is a `Figure` (base/figure.js): a second `Traveller`, and a `Fight` only for what is in the hand.

## Rules

- A new thing that belongs to one land goes in that land's own folder and shows up here by itself, unless it hangs on something in that
  game's `main.js`: then it has to be added to `old-desert.js` or `peoples.js` as well.
- `shares()` gives back the same array every time. Copy it before asking any of the lands for anything.
- Dunes only move for somebody within about a kilometre of the old desert. The ground is drawn for `landT`, not for the hour.
- What makes the old desert strange counts only time and distance spent in it.
- Speed: nothing of a land may be worked out while its part is off.
- Whenever what is saved changes its form: `VERSION` one up and one more step in `STEPS` (`js/game/state.js`), with a test in `tests/state.test.mjs`.
- Chance that matters comes from a named stream (`draw(s, 'weather')`), never from `Math.random()`.
- From higher than `LOW` no towns, people or woods are looked after, only the ground.

## Checks

`node --test hinterland/tests/*.test.mjs` runs the rules without a picture, in about 15 seconds: the same seed lives the same life, a saved world goes on
as if it had not been saved, nobody and nothing gets lost, older saves are taken up, a broken one is put aside. Run it after every change.
`node hinterland/tools/same.mjs old-folder` plays this copy and an older one side by side with the same luck and says where they first differ.
For a change that is meant to change nothing.

`node hinterland/tools/alone.mjs [years] [world] [file.md]` runs the world with nobody in it and says what became of it.

`node hinterland/tools/map.mjs [picture.ppm]` draws the map from above and checks that the four lands agree about every height.
`node hinterland/tools/walk.mjs [names]` walks every road and border, goes through the hidden rooms, waits for a fight, saves and loads.
`node hinterland/tools/cult.mjs [names]` goes under the hill as a stranger and as one of them, joins, leaves and saves.
`node hinterland/tools/fly.mjs [names]` flies, lands in hard places, uses the map with a finger, and leaves in mid-air.
`node hinterland/tools/friends.mjs [walk|sky|admin|rooms|line]` two browsers on one server (npm install in `server/` first; each part takes a minute or two).
`node hinterland/tools/caravan.mjs [world] [full]` lives through one lost caravan eight times, meeting somebody else first each time, and once with nobody there; the endings have to differ. `full` prints every word.
