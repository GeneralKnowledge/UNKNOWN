# Tick a Game

A list asks what you want to play. Tick the boxes, press Play, and that game is there. It isn't put together on the spot by an AI:
there is one set of rules that every box switches parts of on or off, so every mix works and starts at once.

Open `/picker/` from the repository's root. Needs `base/`.

| File | What it is |
| --- | --- |
| `js/mix.js` | The boxes, which cannot go together, and the sentence that says what is ticked |
| `js/level.js` | Lays out a place from the ticks and a seed |
| `js/sim.js` | The rules: moving, jumping, throwing, gold, gates, stones, winning and losing. Draws nothing |
| `js/bot.js` | Plays any mix. It plays behind the list, and proves that a mix can be won |
| `js/solid.js`, `js/shapes.js` | The 3D look, on `base/stage.js` |
| `js/paper.js`, `js/ink.js` | The 2D look, on `base/flat.js` |
| `js/online.js` | The MMO box: whoever has the same boxes ticked sees each other move |
| `js/main.js` | The list, the buttons, the score, the end |

## Adding a box

1. Add it to `LIST` in `mix.js`, with a word for it in `say`.
2. Teach `level.js` and `sim.js` what it means, and the bot how to win it. Never add a box that does nothing.
3. Draw it in both looks.
4. `node picker/tools/robot.mjs 1 name` plays every mix with `name` in it. All must be won.

## Checks

- `node picker/tools/robot.mjs 2` wins every mix twice, in different places (13,392 games, under a minute).
- `node picker/tools/list.mjs [folder]` uses the list like a person on a phone, and joins two pages up through the MMO box.
- `node base/tools/check.mjs picker` is the check every game gets.

## What the MMO box is and isn't

Everyone with the published page open and the same boxes ticked is in the same place and sees the others run about. Each has their own gold
and enemies, so nobody can spoil another's game. It lasts as long as they are there; nothing is kept between visits. It needs a
page host that offers `window.claude.use('room')`. Anywhere else the box is shut and says so.
