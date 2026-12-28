#!/usr/bin/env python3
"""Makes one clear morning in a wood: assets/audio/loop_birds.ogg.

    python3 tools/make_grove.py

A few birds, each with its own few phrases, some of them a long way off, and very
little wind. Nothing here is a recording. Needs numpy, scipy and ffmpeg.
"""
import numpy as np

import make_sounds as m

SR = m.SR
LONG = 32.0


def whistle(notes):
    """notes: [seconds, from Hz, to Hz, loudness, trill Hz, trill depth]"""
    out = []
    for length, a, b, loud, rate, depth in notes:
        t = np.arange(int(length * SR)) / SR
        k = t / length
        f = a * (b / a) ** (k * k * (3 - 2 * k)) * (1 + depth * np.sin(2 * np.pi * rate * t))
        p = 2 * np.pi * np.cumsum(f) / SR
        swell = np.sin(np.pi * np.clip(k, 0, 1)) ** 0.6
        out.append((np.sin(p) + 0.10 * np.sin(2 * p) + 0.03 * np.sin(3 * p)) * swell * loud)
        out.append(np.zeros(int(0.035 * SR)))
    return np.concatenate(out)


def among_trees(x, far, rng):
    """Every trunk gives a little of it back."""
    n = int(SR * 1.3)
    ir = np.zeros(n)
    ir[0] = 1.0 - 0.6 * far
    for _ in range(90):
        at = int(rng.uniform(0.012, 1.2) * SR)
        ir[at] += rng.normal() * 0.16 * np.exp(-at / SR * 4.5) * (0.35 + far)
    x = m.fftconvolve(np.concatenate([x, np.zeros(n)]), ir)
    return m.band(x, 200, 7000 - 4200 * far)


def blackbird(rng):
    notes = []
    for _ in range(rng.integers(4, 7)):
        f = rng.choice([1750, 1980, 2230, 2500, 2640, 2970])
        notes.append([rng.uniform(0.10, 0.30), f, f * rng.choice([0.84, 0.94, 1.06, 1.19]), rng.uniform(0.6, 1), rng.uniform(5, 9), 0.008])
    for _ in range(rng.integers(2, 5)):
        f = rng.uniform(3600, 5200)
        notes.append([0.05, f, f * rng.uniform(0.75, 1.3), 0.22, 40, 0.03])
    return whistle(notes)


def robin(rng):
    notes = []
    for _ in range(rng.integers(7, 12)):
        f = rng.uniform(2900, 5400)
        notes.append([rng.uniform(0.05, 0.16), f, f * rng.uniform(0.7, 1.35), rng.uniform(0.3, 0.9), rng.uniform(20, 34), rng.choice([0.0, 0.03])])
    return whistle(notes)


def tit(rng):
    return whistle([[0.11, 4350, 4250, 1, 0, 0], [0.13, 3300, 3250, 0.8, 0, 0]] * int(rng.integers(3, 5)))


def cuckoo(rng):
    return whistle([[0.20, 690, 672, 1, 0, 0], [0.12, 560, 560, 0, 0, 0], [0.34, 552, 540, 0.9, 0, 0]])


def main():
    rng = np.random.default_rng(12)
    x = np.zeros(int(LONG * SR))
    for t in [0.8, 6.9, 13.2, 18.6, 25.1]:
        m.add(x, among_trees(blackbird(rng), 0.25, rng) * 0.50, t, True)
    for t in [3.6, 10.4, 16.3, 22.4, 29.0]:
        m.add(x, among_trees(robin(rng), 0.6, rng) * 0.20, t, True)
    for t in [5.4, 15.2, 27.3]:
        m.add(x, among_trees(tit(rng), 0.7, rng) * 0.20, t, True)
    for t in [9.0, 10.5, 12.0, 20.6, 22.1, 23.6]:
        m.add(x, among_trees(cuckoo(rng), 0.9, rng) * 0.42, t, True)
    # Leaves, a long way up. Low, because high it is only hiss.
    air = m.band(m.noise(len(x)), 180, 900) * (0.5 + 0.5 * m.slow(LONG, [1, 2, 5]))
    x += air / np.max(np.abs(air)) * 0.05
    m.save("loop_birds", x, loop=True, peak=0.7)


if __name__ == "__main__":
    main()
