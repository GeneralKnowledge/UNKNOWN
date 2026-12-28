# World history generator

An experiment for Hinterland (Reuben, 28 December 2026): put a few families on an untouched piece of land, let 150 years pass, and see
where towns, roads and trade appear. Nobody tells it where a town goes. It stands alone: it uses nothing from `base/` or `hinterland/`,
and changes nothing there. It is a map, not a place to walk in.

    python3 -m http.server 8000   # in this folder, then open localhost:8000. #w4 at the end of the address opens world 4
    node tools/check.mjs          # does a world hold together (about 45 s)
    node tools/compare.mjs 1 20   # 20 worlds side by side
    node tools/try.mjs 4          # one world in more detail

| File | What it does |
| --- | --- |
| `sums.js` | Chance, one stream per kind of thing, and arithmetic that gives the same digits in every browser |
| `land.js` | 16 x 16 km in cells of 100 m: heights, sea, lakes, rivers, rain, soil, forest, iron, salt, fish and game |
| `years.js` | The 150 years. Draws nothing |
| `names.js` | Names, in five invented tongues. A place is named by what is there and who came |
| `tell.js`, `curious.js` | The record as sentences; what is strange about a world; the census |
| `keep.js` | A finished world as data, packed and unpacked, and `forHinterland()` for events by day |
| `draw.js`, `app.js`, `index.html`, `grower.js` | The page |

## How it goes

A year: weather, arrivals, work, trade, eating, births and deaths, weddings, who stays and who goes, leaders, quarrels, bridges, regrowth.

- A household takes the work that would earn it most here, given its people's skills, what others already do and what things cost.
- Prices follow need and stock. Goods go to a neighbour when the difference pays for the way.
- Ways are found over the ground. Used ones are easier, so journeys gather on them. That is all a road is.
- Those who are hungry, poor, newly wed or on the losing side of a quarrel leave: for a neighbour with better prospects, or together for new ground.
- Fields tire, fish and game run out, felled woods upstream make floods likelier. People like company (`PULL`).
- From outside the map come only the weather, the arrivals and the reasons for them.

## The record (`version` 1)

Agreed with the thread that designs Hinterland's people. Index 0 of every list is empty: 0 means none or not known. Ids are never reused, the dead stay.

| List | One record |
| --- | --- |
| `people` | id, name, line (family name), folk, sex, born, died, of, father, mother, wed `[who, from, until, why]`, homes `[household, from]`, came (the event that brought them) |
| `houses` | id, line, folk, place, trade, wealth, from (household it split from), since, end, in (members), moves `[year, place, how, event]` |
| `places` | id, name, at (cell), folk, by, mother, since, end, event, and `rows`, one a year: people, births, deaths, arrivals, leavers, children, adults, old, households, main trade, trade |
| `things` | mill, smithy, inn, market, graves, bridge: place, cell, built, by, owner, holder, worker, end |
| `posts` | leader: place, who, from, until, event |
| `debts` | grain between places: by, to, n, year, paid, soured |
| `ties` | between places: v (-1 to 1) and the events that moved it |
| `events` | id, year, kind, w (0 to 3), place, by, to, who, what, n, why `[ids]`. Never changed once written |
| `knows` | empty. Meant for: person, event, how they learned it, how sure they are |

Not there: personal debts, secrets, ambitions, belongings, wars between peoples, seasons.
