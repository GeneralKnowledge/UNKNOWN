#!/usr/bin/env python3
"""Sings the other chant, the one on the blue side, with the same choir.

    python3 tools/make_rite.py

Where the Dies irae is a tune, this is a tread: the men of the queue walking into
the dark, a step to every beat, on a handful of notes. The words are plain Latin,
"one, and one, into the dark we go". It is in the same key as the other chant and
at the same pace, because there are places in the cave where both are heard.

Writes four loops of the same length, meant to be started together:
  rite_far    the tune and every second step, as it comes down a tunnel
  rite_men    the men, close enough to make out the words
  rite_tread  drum and feet, on every beat
  rite_press  voices between the beats, for the last of the passage
and rite_end, 24 seconds that climb and are cut off dead: 30 beats, which is
what the last of the walk takes. src/audio/rite.gd mixes them.
"""
import numpy as np
from scipy.signal import butter, sosfilt

from make_chant import BEAT, LENGTH, SR, drum, hall, hz, midi, organ, put, rng, sing, write

WORDS = ["u mus u mus i mus i mus", "i te me ras i mus i mus", "u mus e tu mus i mus i mus"]
LINES = ["D3 D3 F3 D3 G3 F3 D3 D3", "F3 F3 G3 A3 G3 F3 D3 D3", "A3 A3 C4 A3 G3 F3 G3 D3"]


def lines():
    score = []
    for k in range(6):
        for j, (word, note) in enumerate(zip(WORDS[k % 3].split(), LINES[k % 3].split())):
            score.append((word, [midi(note)], (k * 10 + j) * BEAT, BEAT * (2.2 if j == 7 else 0.92)))
    return score


def foot(weight=1.0):
    """Many bare feet coming down on rock, not quite as one."""
    n = int(SR * 0.5)
    x = np.zeros(n)
    for _ in range(9):
        a = int(abs(rng.normal(0, 0.016)) * SR)
        t = np.arange(n - a) / SR
        x[a:] += rng.uniform(0.4, 1) * (np.sin(2 * np.pi * rng.uniform(85, 125) * t) * np.exp(-t * 32)
                                        + 0.5 * np.convolve(rng.standard_normal(n - a), np.ones(9) / 3, "same") * np.exp(-t * 48))
    return x / np.max(np.abs(x)) * weight


def skin(pitch=1.0):
    """A frame drum with enough above 300 Hz for a phone to have it."""
    t = np.arange(int(SR * 1.1)) / SR
    x = np.sin(2 * np.pi * pitch * (72 * t + 5 * (1 - np.exp(-t * 30)) / 3)) * np.exp(-t * 6)
    for k, f in enumerate((168, 251, 344, 437)):
        x += 0.5 * np.sin(2 * np.pi * f * pitch * t + k) * np.exp(-t * (14 + 5 * k)) / (1 + 0.4 * k)
    return x + 0.35 * np.convolve(rng.standard_normal(len(t)), np.ones(5) / 2.2, "same") * np.exp(-t * 70)


def loops():
    score = lines()
    men = sing(score, LENGTH, 0, 0.97, 4)
    deep = sing(score, LENGTH, -12, 0.92, 2)
    tread = np.zeros(int(LENGTH * SR))
    slow = np.zeros(int(LENGTH * SR))
    for b in range(60):
        put(tread, foot(), b * BEAT, 0.8)
        put(tread, skin(1.0 if b % 2 == 0 else 1.16), b * BEAT, 1.0 if b % 2 == 0 else 0.55)
        if b % 2 == 0:
            put(slow, skin(), b * BEAT, 1.0)
    # Between the steps, under the breath, all on two notes.
    short = [(("mu", "mu", "ti", "ka")[k % 4], [midi("D4" if k % 8 < 4 else "F4")], k * BEAT / 2, BEAT * 0.36) for k in range(120)]
    press = sing(short, LENGTH, 0, 1.1, 3, 0.04) + 0.7 * sing(short, LENGTH, 7, 1.14, 2, 0.04)
    write("loop_rite_men", hall(men + deep * 0.55, 2.4, 0.26, 4000))
    write("loop_rite_tread", hall(tread, 2.0, 0.22, 3500))
    write("loop_rite_press", hall(press, 1.8, 0.24, 4500))
    far = hall(men + deep * 0.3 + slow * 1.6, 3.2, 0.46, 3000)
    far = sosfilt(butter(1, 2600, "low", fs=SR, output="sos"), np.tile(far, 2))[len(far):]
    far = sosfilt(butter(2, 150, "high", fs=SR, output="sos"), np.tile(far, 2))[len(far):]
    write("loop_rite_far", far)


def end():
    """Thirty beats. Each group of six sits higher and is cut finer than the last."""
    total, tail = 30 * BEAT, 2.0
    n = int(SR * (total + tail))
    t = np.arange(n) / SR
    steps = ["D3", "F3", "G3", "A3", "C4"]
    score, cry = [], []
    for g, note in enumerate(steps):
        cuts = (1, 2, 2, 4, 4)[g]
        for k in range(6 * cuts):
            at = (g * 6 + k / cuts) * BEAT
            word = ("u", "mus", "i", "mus")[k % 4] if cuts == 1 else ("mu", "ti", "mu", "ka")[k % 4]
            score.append((word, [midi(note) + (0 if k % 4 < 2 else 2 if note in ("F3", "G3", "C4") else 3)], at, BEAT / cuts * 0.86))
        cry.append(("a" if g > 1 else "o", [midi(note) + 12], g * 6 * BEAT, 6 * BEAT))
    sides = []
    for _side in range(2):
        x = sing(score, total + tail, 0, 1.0, 4, 0.03) * 1.2 + sing(score, total + tail, 7, 1.08, 2, 0.03) * np.clip((t - 9) / 8, 0, 1) * 0.8
        x += sing(cry, total + tail, 0, 1.12, 3, 0.05) * np.clip((t - 6) / 14, 0, 1) * 1.1
        x += sing(cry, total + tail, 7, 1.18, 2, 0.05) * np.clip((t - 14) / 8, 0, 1) * 0.8
        x += organ(["D2", "D3", "A3"], total + tail) * np.clip(t / total, 0, 1) ** 2 * 0.7
        for g in range(5):
            cuts = (1, 1, 2, 2, 4)[g]
            for k in range(6 * cuts):
                put(x, skin(1.0 if k % (2 * cuts) == 0 else 1.16), (g * 6 + k / cuts) * BEAT, (1.6 + 0.35 * g) * (1.0 if k % cuts == 0 else 0.55))
            for k in range(6):
                put(x, foot(), (g * 6 + k) * BEAT, 1.3 + 0.3 * g)
        x = hall(x, 2.2, 0.24, 4500) * (0.30 + 0.70 * (np.clip(t / total, 0, 1) ** 1.5))
        x *= np.exp(-np.clip(t - total + 0.02, 0, 9) * 120)     # and that is all there is
        sides.append(x)
    write("rite_end", np.array(sides), 0.95, 5)


if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor() as pool:
        for job in [pool.submit(loops), pool.submit(end)]:
            job.result()
