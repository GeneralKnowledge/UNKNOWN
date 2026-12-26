# Turtle Day

Hatchling turtles, played by real people, crawl from the nest to the open sea past a clever gull, crabs, rotten eggs, waves and
seals. A round lasts seven minutes at most. Those near you can be heard; so can you, by the gull too.

## Run it

    cd turtle/server && npm install && npm start      # then open http://localhost:8080

Needs Node 22.15 or later. Everybody who opens that address is on the same beach. While there are fewer than `FILL` people (200), turtles led by the
computer make up the numbers; they leave as people arrive. `FILL=0` is people only. `PORT`, `BIND`, `MOST` (players, 300), `EACH` (players from one address, 30) and
`ORIGINS` (other sites whose pages may connect) are read from the environment. Set `PROXIED=1` only behind Cloudflare or another
proxy: it makes the server believe the address the proxy gives for each player. `/status` says how it is doing.

A browser allows the microphone only on `https` or `localhost`, so real players need a certificate in front of it (Cloudflare or Caddy).

Opened with no server behind it, the page runs the same beach by itself, with turtles led by the computer and marked as such.
That is the practice version, and the only kind a private claude.ai link can be: those pages may not connect to a server.

## How it is put together

- `js/shared/`: the game itself: beach, movement, gull, crabs, seals, rounds. The server and the page both run it. No drawing here.
- In the sea a turtle swims in three dimensions: `rise` in its input steers it up or down, taken from where the player looks. `js/deep.js`
  is what there is to see down there, `uUnder` (base) is the look of the water, and `dip()` in `js/main.js` decides when the eye goes under.
- `server/`: runs one `Room` 30 times a second and gives out the page.
- `../base/net/`: numbered input, prediction, interpolation, who is near, voice, and the web host. Shared with every game; knows nothing of turtles.
- `js/`: what only the page needs: drawing, sound, the words on screen.

The server owns everything. A page sends what its player wants, never where the turtle is.

## What goes over the line (a desktop program can speak it too)

`js/shared/wire.js` is the exact layout. One WebSocket at `/play`; text messages are JSON, the rest starts with one byte for its kind.

- Page to server: `hello` (version, name, looks, whether it plays Opus), then input about 15 times a second, two numbered steps in
  each. Also `call` (a shout), `watch` (whom to follow once out), `ping`, and voice.
- Server to page: `welcome` (everybody and the round), then a snapshot 10 times a second: your own turtle exactly, with the number of
  the last input used; the gulls; and other turtles, the near ones every time and the far ones less often. News such as `hatch`,
  `home` and `fuse` comes as JSON.
- Each step of the world earns a player one step of movement, half a second at most in hand. So a rough line catches up, and sending
  more makes nobody faster. After half a second of silence the turtle stands still.
- Voice goes through the server, so players never see each other's addresses. It is passed only to those within 36 turtle lengths, at
  most 7 voices each. Opus where every listener near can play it, plainer sound otherwise. Nothing is recorded.

## Checks

    node turtle/tools/stuck.mjs                # pushed straight at the sea from everywhere, every turtle must get there (3 s)
    node turtle/tools/two.mjs                  # two real browsers on one server: walking, voice, mute, a cut line (30 s)
    node turtle/tools/load.mjs 50 12 8         # simulated players, seconds, how many talk; add a ws:// address for a server elsewhere

All need `npm install` in `turtle/server` first. Measured 2026-12-26 on a four-core cloud machine, server and simulated players side
by side. These are programs, not people:

| players | talking | lost | snapshots each second | one core | out, all together |
|---|---|---|---|---|---|
| 50 | 8 | 0 | 10 | 7% | 2.3 Mbit/s |
| 100 | 12 | 0 | 10 | 12% | 7.4 Mbit/s |
| 300 | 20 | 0 | 10 | 63% | 35 Mbit/s |
| 50, with 150 led by the computer | 8 | 0 | 10 | 26% | 4.7 Mbit/s |
| 100, with 100 led by the computer | 12 | 0 | 10 | 38% | 10.9 Mbit/s |

## Not known yet

Fifty real people at once, a real phone's frame rate, the sound by ear, and voice between two real devices.
