#!/usr/bin/env python3
"""Turns what the walking bot heard into recordings, and says what is loud.

    godot --headless --fixed-fps 60 --path . res://tools/walk.tscn -- end=kneel log=/tmp/heard.txt
    python3 tools/mixdown.py /tmp/heard.txt /tmp/heard

Writes /tmp/heard.wav (everything) and /tmp/heard_phone.wav (as a phone, which
has almost nothing under 300 Hz, would play it). Prints, for every ten seconds,
how loud the singing, the bed of the cave, its creatures and you are in the part
of the sound a phone can play. No echo is added, because browsers add none.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 32000
AUDIO = Path(__file__).resolve().parent.parent / "assets" / "audio"
YOU = ("boot", "boot_wet", "switch")


def read(name, seen={}):
    if name not in seen:
        raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(AUDIO / f"{name}.ogg"), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                             capture_output=True, check=True).stdout
        seen[name] = np.frombuffer(raw, "<f4")
    return seen[name]


def phone(x):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) / (1 + (350 / np.maximum(f, 1)) ** 4), len(x))


def level(x):
    return 20 * np.log10(np.std(x) + 1e-6)


def main(log, out):
    runs, last = [], {}
    for row in Path(log).read_text().splitlines():
        t, who, group, name, db, pitch, at, far, again = row.split()
        t, far = float(t), float(far)
        if group == "place":
            near = name.rsplit("_", 1)[0] in YOU or (far < 1.0 and name.startswith(("inhale", "exhale")))
            loop = name.startswith(("loop_moan", "loop_hive", "loop_lap")) or name.startswith(("drip", "rock", "heart", "unknown"))
            group = "you" if near else "bed" if loop else "bodies"
        run = last.get(who)
        if run is None or again == "1" or t - run[2][-1][0] > 0.2:
            run = last[who] = [group, name, [], float(at)]
            runs.append(run)
        run[2].append((t, float(db), float(pitch)))
    n = int((max(r[2][-1][0] for r in runs) + 4) * SR)
    mix = {g: np.zeros(n) for g in ("chant", "bed", "bodies", "you")}
    for group, name, marks, start in runs:
        if name == "":
            continue
        x = read(name)
        t, db, pitch = np.array(marks).T
        a = int(t[0] * SR)
        count = int((t[-1] - t[0] + (0.05 if name.startswith("loop") else 3.0)) * SR)
        when = np.arange(min(count, n - a)) / SR + t[0]
        where = (start + np.cumsum(np.interp(when, t, pitch)) / SR) * SR
        where = where % len(x) if name.startswith("loop") else where[where < len(x) - 1]
        when = when[:len(where)]
        mix[group][a:a + len(where)] += x[where.astype(int)] * 10 ** (np.interp(when, t, db) / 20)
    heard = {g: phone(x) for g, x in mix.items()}
    print("  time " + "".join(f"{g:>8}" for g in mix) + "   singing over the rest (dB)")
    over = []
    for k in range(0, n // SR - 9, 10):
        s = slice(k * SR, (k + 10) * SR)
        rest = level(sum(heard[g][s] for g in ("bed", "bodies", "you")))
        over.append(level(heard["chant"][s]) - rest)
        print(f"{k:6d} " + "".join(f"{level(heard[g][s]):8.0f}" for g in mix) + f"{over[-1]:8.0f}")
    print(f"typical: {np.median(over):.0f} dB")
    for suffix, x in (("", sum(mix.values())), ("_phone", sum(heard.values()))):
        pcm = (np.tanh(x) * 32767).astype("<i2").tobytes()
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", f"{out}{suffix}.wav"], input=pcm, check=True)


if __name__ == "__main__":
    main(*sys.argv[1:3])
