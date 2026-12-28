<p align="center">
  <a href="https://unknown.avedeus.ovh"><img src="docs/page/cover.jpg" width="100%" alt="UNKNOWN: The Hollow. In torchlight, a pale thing made of too many human arms and legs crouches on wet red rock."></a>
</p>

<h3 align="center">Something in the cave is singing. Follow it.</h3>

<p align="center">
  <a href="https://unknown.avedeus.ovh"><img src="docs/page/play.png" width="330" alt="Play in your browser, free"></a>
</p>

<p align="center">
  Free. No download, no account. Works on a computer or a phone.<br>
  <b>Best in the dark, with headphones.</b>
</p>

<p align="center">
  <img src="docs/page/loop.webp" width="100%" alt="Moving footage from the game: creatures caught in torchlight as they crawl through the cave.">
</p>

## About the game

> **HEADCOUNT**
>
> Morning 5<br>
> Evening 8<br>
> Morning 11
>
> *We have stopped doing this. They are all very polite.*

A survey team went down into a cave. You go down after them with a torch, and somewhere far below you a choir is singing.

**UNKNOWN: The Hollow** is a short first-person horror game about finding out what the singing is for. The cave is alive. It has met people, and it has been trying to make them. It keeps getting the number of arms wrong.

You have no weapon and no health bar. You have your ears, your light, and the choice of whether to keep walking.

## Screenshots

<table>
  <tr>
    <td width="50%"><a href="docs/page/long-one.jpg"><img src="docs/page/long-one.jpg" alt="A body as long as a train carriage crosses the great cavern on human arms and legs"></a></td>
    <td width="50%"><a href="docs/page/mass.jpg"><img src="docs/page/mass.jpg" alt="A huge ball of folded arms and legs beside a stone pillar in the torchlight"></a></td>
  </tr>
  <tr>
    <td><a href="docs/page/walker.jpg"><img src="docs/page/walker.jpg" alt="A long pale body hangs from the ceiling by its arms"></a></td>
    <td><a href="docs/page/drifters.jpg"><img src="docs/page/drifters.jpg" alt="Pale floating things trail their tendrils through the dark"></a></td>
  </tr>
  <tr>
    <td><a href="docs/page/upright.jpg"><img src="docs/page/upright.jpg" alt="A bent figure with too many hands reaches for a survey pole"></a></td>
    <td><a href="docs/page/hall.jpg"><img src="docs/page/hall.jpg" alt="A row of candles, and an enormous open-mouthed face in the dark above them"></a></td>
  </tr>
</table>

## What you'll find down there

- **A choir that leads you.** There is no map and no marker in The Hollow. The singing grows louder and fuller as you get closer, so you find your way by listening.
- **Creatures nobody animated.** Every body works out for itself where to put its hands. They reach, brace, climb and squeeze, and they never do it quite the same way twice.
- **You'll hear it first.** Each sound comes from what a body is really doing: a palm on wet rock, a weight being dragged, a breath.
- **Things that live here.** Some hang from the ceiling, some drift, some dig. Loose hands scatter from your light and gather again behind you. Not all of them care about you.
- **What the others left.** Read what the team wrote down, while they were still sure who was who.

## Three ways to play

| | |
|---|---|
| **The Hollow** | The short game. About three minutes if you walk straight to the singing, with two ways it can end. Start here. |
| **The whole cave** | The long way down. Eighteen more chambers, drops that need a rope, a flooded passage, two lost expeditions, and a survey book that draws your map as you go. It saves your progress. |
| **The creature lab** | Build your own. Change a creature's limbs, faces, skin and temper while it is alive, breed it, compare it with its relatives, then let it loose in the cave. [Open the lab](https://unknown.avedeus.ovh/?go=lab) |

<p align="center"><img src="docs/page/lab.jpg" width="80%" alt="The creature lab: a knot of fifty limbs and many heads on a grid, with sliders for its anatomy"></p>

## Coming next

The next version of The Hollow has **twenty-five endings**. Each one puts you back in the room with two doors where you started, and sometimes it is not quite the same room. There are two cults, and things in the cave that were never human. It is being tested now, and the browser version will change over when it is ready.

## Before you play

This game contains body horror, blood, religious imagery and flickering light.

---

## Controls

| | Computer | Phone |
|---|---|---|
| Walk | `W` `A` `S` `D` | Left thumb |
| Look | Mouse | Right thumb |
| Run (loud) | `Shift` | Push the left thumb all the way |
| Crouch (quiet) | `Z` | Button |
| Torch | `F` | Button |
| Throw a flare | `G` | Button |
| Pick up, read or climb | `E` | Button |
| Survey book (whole cave only) | `B` | Button |

## What you need

- **To play in the browser:** an up-to-date browser and about 17 MB of data. The first visit can take a minute or so to load. If it runs slowly, choose a lower detail setting on the title screen.
- **To play on your computer:** the free [Godot](https://godotengine.org/download) engine, version 4.5 or newer. This version has deeper fog, better shadows and more detailed bodies.

## Install it on your computer

1. Download [Godot 4.5 or newer](https://godotengine.org/download). There is nothing to install, just unzip it.
2. On this page, press the green **Code** button, then **Download ZIP**, and unzip that too.
3. Open Godot, choose **Import**, and pick the `project.godot` file in the folder you unzipped.
4. Press `F5` to play.

The code here is ahead of the browser version, so you will get the unfinished next version described above.

If you use a terminal:

    git clone https://github.com/GeneralKnowledge/UNKNOWN.git
    godot --path UNKNOWN

## For the curious

UNKNOWN is made in Godot 4 with no plugins. The cave, the creatures and their skin are all generated by code. The same description of the rock draws the walls, stops bodies, offers handholds and hides what is round the corner, so what you see is what the creatures feel.

[**How it works**](docs/TECHNICAL.md) covers the creature engine, the cave, the sound, performance, tests, how to build the browser version, and the known limits.

This repository also holds some smaller browser prototypes ([desert](desert), [valley](valley) and [building](building)) and the [template](base/README.md) they share. They are separate from UNKNOWN.

## Credits

Made by [GeneralKnowledge](https://github.com/GeneralKnowledge). The choir sings the *Dies irae*, a thirteenth-century chant for the dead, using recordings from [MuseScore General](assets/audio/VOICES.txt) by S. Christian Collins, Michael Cowgill and Frank Wen.
