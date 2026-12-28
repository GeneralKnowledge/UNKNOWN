# Working here

Browser games (`desert/`, `building/`, any folder with a `game.json`) share one template, `base/`. Read `base/README.md` first.

- New prototype: `node base/tools/new-game.mjs name "Title"`. Don't build again what `base/` has.
- Start by merging `origin/main` into your branch, and do it again before you finish.
- A fault or a speed-up in anything shared goes in `base/`, in its own commit, not into one game. Something a second game
  would want belongs there too, switched off unless a game asks for it.
- Before pushing a change to `base/`: `node base/tools/check.mjs` (about a minute and a half) must end with "Every game works on this base."
- Hinterland: read `hinterland/README.md` ("Who keeps what") and `hinterland/DECISIONS.md` first; run `node --test hinterland/tests/*.test.mjs`
  (15 seconds) after every change to it, or to `base/world.js`, `base/trade.js`, `base/keep.js`.
- Published pages are copies. After a change to `base/` is on `main`, `node base/tools/release.mjs` says which are behind and how to send it.
- Adding to `main` needs Reuben's go-ahead.

The cave game (Godot: `src/`, `scenes/`, `shaders/`, `tools/`) doesn't use `base/`. Its guide is `docs/TECHNICAL.md`; `README.md` is the page for players.
