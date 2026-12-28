#!/usr/bin/env python3
"""Lays real footsteps and a real breath into assets/audio, from tools/recordings.

    python3 tools/make_steps.py

A boot is two recordings: a footstep for its weight, heel and toe, and under it a
step in dry snow, which is the nearest thing to grit on rock. A wet boot is duller
and has more of the second. Where the recordings come from: assets/audio/VOICES.txt.
Needs numpy, scipy and ffmpeg. Run tools/quicken.gd afterwards.
"""
import subprocess
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt

SR = 32000
HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "assets" / "audio"


def read(name):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(HERE / "recordings" / f"{name}.mp3"),
                          "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def band(x, low, high):
    return sosfiltfilt(butter(2, [low, high], "band", fs=SR, output="sos"), x)


def rms(x):
    return np.sqrt(np.mean(x ** 2))


def onset(x):
    """The recording from just before it is first a quarter as loud as it gets."""
    return x[max(int(np.argmax(np.abs(x) > np.max(np.abs(x)) * 0.25)) - int(SR * 0.012), 0):]


def lay(name, x, peak):
    x = x - np.mean(x)
    n = int(SR * 0.05)
    x[-n:] *= np.linspace(1, 0, n)
    x[:64] *= np.linspace(0, 1, 64)
    x = x / np.max(np.abs(x)) * peak
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-map_metadata", "-1", "-fflags", "+bitexact", "-c:a", "libvorbis", "-q:a", "4", str(OUT / f"{name}.ogg")],
                   input=(x * 32767).astype("<i2").tobytes(), check=True)


def boot(i, wet):
    step = band(onset(read(f"footstep0{i}")), 70, 1100 if wet else 5000)
    grit = band(onset(read(f"footstep_snow_00{i % 5}")), 350, 2200 if wet else 5000)
    x = np.zeros(int(SR * 0.42))
    k = min(len(step), len(x))
    x[:k] += step[:k] / rms(step)
    late = int(SR * 0.018)          # the sole arrives after the heel
    k = min(len(grit), len(x) - late)
    x[late:late + k] += grit[:k] / rms(grit) * (0.5 if wet else 0.32)
    return x


if __name__ == "__main__":
    for i in range(10):
        lay(f"boot_{i}", boot(i, False), 0.7)
        lay(f"boot_wet_{i}", boot(i, True), 0.7)
    for i, name in enumerate(("gasp-1", "gasp-2")):
        lay(f"gasp_{i}", band(read(name)[:int(SR * 0.6)], 200, 4000), 0.6)
    lay("sigh_0", band(read("breath-3"), 200, 3000), 0.6)
