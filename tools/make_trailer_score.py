#!/usr/bin/env python3
"""Sings the trailer: the game's chant and its choir, nine lines of it, from one
voice a long way off to everybody, and then nothing.

    python3 tools/make_trailer_score.py /tmp/score.wav

The cuts in tools/trailer.json fall on its beats (0.8 s). The singing starts at
3.2 s, a new line comes every 8 s, and it is cut off dead at 75.2 s. The water,
the steps and everything else that is not singing come from assets/audio, laid
under the shots they belong to.
"""
import subprocess
import sys

import numpy as np

from make_chant import AMEN, BEAT, CLIMB, LINES, SR, WORDS, bell, drum, hall, hz, midi, organ, sing
from make_rite import foot, skin
from make_sounds import OUT

START, LINE, STOP, END = 3.2, 8.0, 75.2, 89.6
N = int(END * SR)
rng = np.random.default_rng(3)


def line(words, tune, k, last=2.4):
    return [(w, [midi(p) for p in n.split("-")], START + k * LINE + j * BEAT, BEAT * (last if j == 7 else 1.0))
            for j, (w, n) in enumerate(zip(words.split(), tune.split()))]


def voices(score, shift, scale, takes, alone=False):
    """sing() evens itself out, so what comes back is as loud whoever sings."""
    x = sing(score, END, shift, scale, takes, 0.2 if alone else 0.35)
    return x / (np.sqrt(np.mean(x[np.abs(x) > 0.02] ** 2)) + 1e-9)


def ramp(*points):
    """[(second, level), ...] joined up."""
    t, v = zip(*points)
    return np.interp(np.arange(N) / SR, t, v)


def at(k, beat=0.0):
    return START + k * LINE + beat * BEAT


def lay(x, y, when, level=1.0):
    a = int(when * SR)
    b = min(a + len(y), len(x))
    if a < len(x):
        x[a:b] += y[:b - a] * level


def sound(name):
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(OUT / f"{name}.ogg"), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4").astype(float)


def looped(name, start, stop, level, fade=0.5):
    y = sound(name)
    n = int((stop - start) * SR)
    y = np.resize(y, n)
    t = np.arange(n) / SR
    return y * np.clip(t / fade, 0, 1) * np.clip((stop - start - t) / fade, 0, 1) * level


def singing(side):
    """One ear's worth. Nobody sings it twice the same, so two of them are wide."""
    low = [n for k in range(1, 6) for n in line(WORDS[k], LINES[k % 3], k)]
    top = [[], [], [], []]
    for k, (words, _, _, parts) in enumerate(CLIMB):
        for part in range(4):
            top[part] += line(words, parts[part], 6 + k, 2.5)
    x = voices(low + top[3], 0, 1.0, 4) * ramp((11, 0.0), (11.3, 0.42), (35, 0.60), (43, 0.62), (51, 0.8), (75, 1.0))
    x += voices([n for n in low if n[2] >= at(2)], 7, 1.05, 3) * ramp((19, 0.0), (27, 0.26), (35, 0.36), (36, 0.12), (43, 0.16), (51, 0.42), (52, 0))
    x += voices([n for n in low if n[2] >= at(3)], 12, 1.16, 3) * ramp((27, 0.0), (28, 0.30), (35, 0.42), (36, 0.0), (43, 0.0), (45, 0.34), (51, 0.5), (52, 0))
    x += voices(top[0], 0, 1.16, 4) * ramp((51, 0.75), (59, 1.0), (75, 1.55))
    x += voices(top[1], 0, 1.12, 3) * ramp((51, 0.35), (59, 0.6), (75, 0.95))
    x += voices(top[2], 0, 1.0, 3) * ramp((51, 0.4), (59, 0.6), (75, 0.9))
    x += voices([n for n in top[0]], -12, 1.0, 3) * ramp((51, 0.5), (75, 0.8))
    pipes = organ(["D2", "D3", "A3"], END)
    x += pipes * ramp((27, 0.0), (36, 0.10), (43, 0.10), (51, 0.14), (59, 0.10), (67.2, 0.12), (67.3, 0.0))
    # The last line goes to the chord that wants another after it, and does not get one.
    x += organ(["A1", "A2", "E3", "A3"], END) * ramp((67.2, 0.0), (67.6, 0.10), (72.8, 0.26), (75.2, 0.34))
    return hall(x, 3.4, 0.30, 4500)


def alone():
    """One of them, before there is a light."""
    x = voices(line(WORDS[0], LINES[0], 0), 12, 1.16, 1, True)
    far = hall(x, 5.0, 0.72, 2600)
    return far * ramp((3, 0.0), (3.4, 0.15), (11, 0.15), (13, 0.09), (17, 0.0))


def beating():
    x = np.zeros(N)
    beats = int(round((STOP - at(5)) / BEAT))
    for b in range(beats):
        when = at(5) + b * BEAT
        on = b / beats
        lay(x, foot(), when, 0.35 + 0.4 * on)
        lay(x, skin(1.0 if b % 2 == 0 else 1.16), when, (0.5 if b % 2 == 0 else 0.3) * (0.8 + 0.8 * on))
        if when >= at(6):
            lay(x, skin(1.16), when + BEAT / 2, 0.18 + 0.22 * on)
        if when >= at(6) and b % 2 == 0:
            lay(x, drum(), when, 0.45 + 0.75 * on)
        if when >= at(8):
            for q in (0.25, 0.75):
                lay(x, skin(1.3), when + BEAT * q, 0.22)
    for k in (3, 5, 6, 7, 8):
        lay(x, bell(hz("D4"), 8.0), at(k), 0.30 if k < 6 else 0.5)
    return hall(x, 2.2, 0.22, 4500)


def everything_else():
    """Left and right, seconds, name, level."""
    both = np.zeros((2, N))

    def put(name, when, level, pan=0.0):
        y = sound(name) if isinstance(name, str) else name
        lay(both[0], y, when, level * np.sqrt((1 - pan) / 2) * 1.41)
        lay(both[1], y, when, level * np.sqrt((1 + pan) / 2) * 1.41)

    for when, k, pan in ((0.7, 0, -0.5), (2.1, 3, 0.4), (3.0, 5, -0.2), (4.7, 1, 0.6), (6.2, 7, -0.6), (7.1, 2, 0.1), (9.6, 4, 0.5), (12.3, 6, -0.4), (16.0, 8, 0.5), (18.1, 0, -0.5)):
        put(f"drip_{k}", when, 0.5, pan)
    # The switch, and again.
    for when in (8.0, 8.4):
        put("switch_0", when, 0.35)
    # Somebody walking, a step to the camera's step.
    for a, b, wet in ((14.4, 19.2, False), (19.2, 23.2, True), (27.2, 32.0, True), (35.2, 43.2, True)):
        for i, when in enumerate(np.arange(a + 0.2, b, 0.8)):
            put(f"boot_{'wet_' if wet else ''}{i % 6}", when, 0.30, -0.15 if i % 2 else 0.15)
    put(looped("loop_lap", 23.2, 27.2, 0.45, 0.3), 23.2, 1.0)
    put(looped("loop_moan", 27.2, 35.2, 0.30, 0.6), 27.2, 1.0)
    for when, pan in ((28.3, 0.7), (29.6, -0.7), (30.9, 0.5), (32.2, -0.6), (32.9, -0.4), (33.8, -0.7), (34.5, -0.3)):
        put(f"palm_{int(when) % 7}", when, 0.30, pan)
    put(looped("loop_grind", 48.8, 51.2, 0.35, 0.2), 48.8, 1.0)
    put(looped("loop_grind", 64.0, 65.6, 0.40, 0.1), 64.0, 1.0)
    put(looped("loop_wet", 43.2, 46.4, 0.35, 0.3), 43.2, 1.0)
    put(looped("loop_lap", 70.4, 72.0, 0.5, 0.1), 70.4, 1.0)
    put("growl_1", 62.4, 0.4, -0.5)
    both *= ramp((75.17, 1.0), (75.2, 0.0))
    # And then you can hear the water again.
    for when, k, pan in ((76.9, 3, 0.4), (79.0, 0, -0.5), (81.5, 5, 0.2), (84.6, 1, -0.3), (87.4, 7, 0.4)):
        put(f"drip_{k}", when, 0.5, pan)
    put(looped("loop_hum", 75.6, 82.4, 0.05, 0.8), 75.6, 1.0)
    return both


if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor() as pool:
        ears = [pool.submit(singing, side) for side in range(2)]
        one, beat = pool.submit(alone), pool.submit(beating)
        music = np.array([e.result() for e in ears]) * 0.5
        music = music + one.result() * 0.5 + beat.result() * 0.42
    music *= ramp((STOP - 0.006, 1.0), (STOP, 0.0))      # cut off dead: no echo either
    x = music * 0.55 + everything_else() * 0.5
    x = np.tanh(x / np.percentile(np.abs(x), 99.95) * 0.95) * 0.56      # Reuben: "a little quieter" than 0.89
    for k in range(9):
        a, b = int(at(k) * SR), int(at(k + 1) * SR)
        print(f"line {k}: {20 * np.log10(np.std(x[:, a:b])):.1f} dB")
    print(f"after: {20 * np.log10(np.std(x[:, int(75.3 * SR):]) + 1e-9):.1f} dB")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-ar", "48000", sys.argv[1]], input=x.T.astype("<f4").tobytes(), check=True)
