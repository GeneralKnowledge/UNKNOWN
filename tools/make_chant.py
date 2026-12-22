#!/usr/bin/env python3
"""Sings the chant. Every voice is a buzzing source and a throat, no samples.

    python3 tools/make_chant.py

Writes five loops of the same length, meant to be started together:
  chant_far    everything, as it is after a hundred metres of tunnel
  chant_low    men in unison, a slow Phrygian line on D
  chant_fifth  a second group in parallel fifths, the oldest harmony there is
  chant_drone  pedal notes: basses, organ, and something under both
  chant_high   high voices, bells and drums, for the last approach
and glory, the climb that ends it. src/audio/chant.gd mixes them by distance.
Needs numpy, scipy and ffmpeg.
"""
import numpy as np
from scipy.signal import butter, sosfilt

from make_sounds import OUT, SR, save  # noqa: F401  (same rate, same folder)
import subprocess

rng = np.random.default_rng(12)
BEAT = 1.0
LENGTH = 48.0
NOTE = {n: i for i, n in enumerate(("C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"))}
# Formant frequency, bandwidth, gain for each vowel, for men; women scale up.
VOWELS = {
    "a": ((650, 90, 1.0), (1080, 110, 0.55), (2650, 170, 0.22), (3300, 200, 0.12)),
    "o": ((430, 70, 1.0), (790, 90, 0.42), (2550, 170, 0.12), (3200, 200, 0.07)),
    "u": ((330, 60, 1.0), (680, 80, 0.20), (2400, 170, 0.04), (3100, 200, 0.03)),
    "e": ((430, 70, 1.0), (1720, 120, 0.32), (2500, 160, 0.22), (3300, 200, 0.10)),
}
MELODY = [
    ("D3", 3, "o"), ("Eb3", 1, "o"), ("D3", 2, "a"), ("F3", 2, "a"), ("Eb3", 1, "e"), ("D3", 3, "u"),
    ("F3", 2, "e"), ("G3", 1, "e"), ("A3", 3, "a"), ("Bb3", 1, "a"), ("A3", 2, "o"), ("G3", 1, "o"), ("A3", 2, "u"),
    ("A3", 1, "a"), ("C4", 2, "a"), ("Bb3", 1, "o"), ("A3", 2, "o"), ("G3", 1, "e"), ("F3", 1, "e"), ("G3", 2, "a"), ("A3", 2, "u"),
    ("F3", 2, "o"), ("G3", 1, "o"), ("F3", 1, "a"), ("Eb3", 3, "a"), ("D3", 1, "o"), ("C3", 1, "o"), ("D3", 3, "u"),
]


def hz(name):
    return 440.0 * 2 ** ((NOTE[name[:-1]] + 12 * int(name[-1]) - 57) / 12)


def smooth(x, seconds):
    """Low-pass a control curve, wrapping at the ends."""
    n = len(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) * np.exp(-(f * seconds * 2.2) ** 2), n)


def throat(x, vowel, scale):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    shape = sum(g / (1 + ((f - c * scale) / (b * scale * 0.7)) ** 2) for c, b, g in VOWELS[vowel])
    return np.fft.irfft(np.fft.rfft(x) * shape, len(x))


def sing(line, seconds, people, transpose=0.0, scale=1.0, swell=None):
    """A group singing one line. Each has their own pitch, timing and wobble."""
    n = int(SR * seconds)
    out = np.zeros(n)
    t = np.arange(n) / SR
    for _ in range(people):
        late = int(SR * abs(rng.normal(0.0, 0.05)))
        pitch = np.zeros(n)
        loud = np.zeros(n)
        mouth = {v: np.zeros(n) for v in VOWELS}
        at = 0.0
        for k, (name, beats, vowel) in enumerate(line):
            a, b = int(at * SR), min(int((at + beats * BEAT) * SR), n)
            pitch[a:b] = np.log2(hz(name)) + transpose / 12
            loud[a:b] = 1.0
            mouth[vowel][a:b] = 1.0
            at += beats * BEAT
            # Breathe where the line breathes: after its long notes.
            if beats >= 3:
                loud[max(b - int(0.35 * SR), a):b] = 0.0
        wobble = 0.013 * np.sin(2 * np.pi * (rng.uniform(4.6, 5.8) * t + rng.random())) * (0.5 + 0.5 * np.sin(2 * np.pi * rng.integers(3, 9) * t / seconds))
        f = 2 ** (smooth(pitch, 0.07) + rng.normal(0, 0.0045) + wobble * 0.5 + 0.003 * np.sin(2 * np.pi * rng.integers(9, 20) * t / seconds + rng.random() * 6))
        phase = np.cumsum(f) / SR + rng.random()
        # A glottis: snaps shut, eases open. Plus air.
        p = phase % 1.0
        source = np.where(p < 0.62, np.sin(np.pi * p / 0.62) ** 2, 0.0)
        source = np.diff(source, prepend=source[:1]) * SR / 900.0 + rng.standard_normal(n) * 0.012
        who = scale * rng.uniform(0.94, 1.07)
        voice = sum(throat(source * smooth(m, 0.10), v, who) for v, m in mouth.items() if m.any())
        voice *= smooth(loud, 0.09) * rng.uniform(0.7, 1.1)
        out += np.roll(voice, late)
    if swell is not None:
        out *= swell
    return out / (np.std(out) + 1e-9)


def organ(names, seconds, start=0.0):
    t = np.arange(int(SR * seconds)) / SR
    x = np.zeros(len(t))
    for name in names:
        for rank, level in ((1, 1.0), (2, 0.55), (3, 0.28), (4, 0.30), (6, 0.12), (8, 0.14)):
            # Whole cycles, so that it loops.
            f = round(hz(name) * rank * seconds) / seconds
            x += level * np.sin(2 * np.pi * f * t + rng.random() * 6)
            x += level * 0.6 * np.sin(2 * np.pi * (f + rng.integers(1, 4) * round(seconds / 6) / seconds) * t + rng.random() * 6)
    return x / np.std(x)


def bell(f, seconds=11.0):
    t = np.arange(int(SR * seconds)) / SR
    x = np.zeros(len(t))
    for ratio, level, decay in ((0.5, 0.9, 0.28), (1, 1, 0.42), (1.19, 0.7, 0.6), (1.5, 0.35, 0.8), (2, 0.8, 0.9), (2.51, 0.35, 1.5), (3.01, 0.25, 2), (4.1, 0.18, 3)):
        for off in (0, 0.0021):
            x += level * np.sin(2 * np.pi * f * ratio * (1 + off) * t) * np.exp(-t * decay)
    return x * np.minimum(t * 300, 1)


def drum():
    t = np.arange(int(SR * 2.2)) / SR
    return np.sin(2 * np.pi * (46 * t + 9 * (1 - np.exp(-t * 14)) / 14)) * np.exp(-t * 2.6) + np.convolve(rng.standard_normal(len(t)), np.ones(60) / 60, "same") * np.exp(-t * 16) * 1.2


def put(x, y, at, level=1.0):
    i = (np.arange(len(y)) + int(at * SR)) % len(x)
    np.add.at(x, i, y * level)


def hall(x, seconds, wet, damp):
    """A very large stone room, wrapped so that loops stay loops."""
    t = np.arange(int(SR * seconds)) / SR
    ir = rng.standard_normal(len(t)) * np.exp(-6.9 * t / seconds) * np.minimum(t / 0.05, 1)
    ir = sosfilt(butter(1, damp, "low", fs=SR, output="sos"), ir)
    ir /= np.sqrt(np.sum(ir ** 2))
    n = len(x)
    w = np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(np.pad(ir, (0, max(n - len(ir), 0)))[:n]), n)
    return x * (1 - wet) + w * wet


def low_pass(x, f):
    k = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) / (1 + (k / f) ** 4), len(x))


def write(name, x, peak=0.85, quality=4):
    x = np.asarray(x)
    x = np.tanh(x / np.max(np.abs(x)) * 1.15) / np.tanh(1.15) * peak
    ch = 1 if x.ndim == 1 else 2
    pcm = (x.T if ch == 2 else x).astype(np.float32)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(SR), "-ac", str(ch), "-i", "-",
                    "-c:a", "libvorbis", "-q:a", str(quality), str(OUT / f"{name}.ogg")], input=pcm.tobytes(), check=True)


def loops():
    low = sing(MELODY, LENGTH, 7) + 0.5 * sing(MELODY, LENGTH, 3, -12, 0.93)
    fifth = sing(MELODY, LENGTH, 6, 7, 1.06) + 0.35 * sing(MELODY, LENGTH, 4, 12, 1.12)
    hum = sing([("D2", 12, "u"), ("D2", 12, "o"), ("D2", 12, "u"), ("D2", 12, "o")], LENGTH, 5, 0, 0.92)
    t = np.arange(int(SR * LENGTH)) / SR
    under = np.sin(2 * np.pi * round(hz("D1") * LENGTH) / LENGTH * t) * (0.7 + 0.3 * np.sin(2 * np.pi * 4 * t / LENGTH))
    drone = hum * 0.8 + organ(["D2", "A2"], LENGTH) * 0.5 + under * 0.9
    line = [("A4", 6, "a"), ("Bb4", 3, "a"), ("A4", 3, "o"), ("D5", 6, "a"), ("C5", 3, "e"), ("A4", 3, "a"),
            ("F5", 4, "a"), ("Eb5", 4, "a"), ("D5", 4, "o"), ("C5", 3, "a"), ("Bb4", 3, "a"), ("A4", 6, "a")]
    high = sing(line, LENGTH, 7, 0, 1.17) + 0.7 * sing(line, LENGTH, 5, -5, 1.1)
    for b in range(0, 48, 12):
        put(high, bell(hz("D3")), b, 1.1)
    for b in range(0, 48, 4):
        put(high, drum(), b, 2.2)
        put(high, drum(), b + 0.45, 1.1)
    stems = {
        "chant_low": hall(low, 5.0, 0.45, 2600), "chant_fifth": hall(fifth, 5.5, 0.5, 2600),
        "chant_drone": hall(drone, 5.0, 0.35, 1500), "chant_high": hall(high, 6.5, 0.55, 3200),
    }
    far = hall(low + fifth * 0.6 + drone * 0.7 + high * 0.35, 9.0, 0.92, 900)
    for name, x in stems.items():
        write(f"loop_{name}", x)
    write("loop_chant_far", low_pass(far, 620), quality=2)


def glory():
    """The doors. It climbs a chord at a time and never comes back down."""
    chords = [("D", ["D3", "A3", "D4", "F4"], 5), ("Bb", ["Bb2", "Bb3", "D4", "F4"], 5), ("F", ["F3", "A3", "C4", "A4"], 5),
              ("C", ["C3", "G3", "E4", "C5"], 4), ("G", ["G3", "Bb3", "D4", "D5"], 4), ("A", ["A2", "A3", "E4", "E5"], 4), ("D", ["D3", "A3", "Gb4", "D5"], 9)]
    total = sum(c[2] for c in chords)
    tail = 9
    n = int(SR * (total + tail))
    t = np.arange(n) / SR
    rise = np.clip(t / (total - 8), 0, 1) ** 1.7 * 0.92 + 0.08
    rise *= np.exp(-np.clip(t - total, 0, 9) * 30)    # and stops
    sides = []
    for side in range(2):
        x = np.zeros(n)
        for part in range(4):
            line = [(c[1][part], c[2], "a" if k > 2 else "oau"[k]) for k, c in enumerate(chords)]
            s = (0.95, 1.0, 1.1, 1.17)[part]
            x += sing(line, total + tail, 5, 0, s) * (0.9, 0.9, 0.8, 0.9)[part]
            if part > 1:
                x += sing(line, total + tail, 4, 12, s * 1.05) * 0.45 * np.clip((t - 14) / 12, 0, 1)
        at = 0
        for _, names, beats in chords:
            y = organ([names[0][:-1] + str(int(names[0][-1]) - 1)] + names, beats + 0.6)
            y *= np.minimum(np.arange(len(y)) / SR / 0.3, 1) * np.clip((len(y) - np.arange(len(y))) / SR / 0.5, 0, 1)
            put(x, y, at, 1.5)
            at += beats
        x *= rise
        for b in np.arange(8, total - 1, 2.0):
            put(x, drum(), b, 5.0 * rise[int(b * SR)])
        for b in (total - 9, total - 6, total - 3):
            put(x, bell(hz("D3"), 6.0) * np.where(np.arange(int(SR * 6)) / SR < total - b, 1, 0.12), b, 2.4)
        sides.append(hall(x, 8.0, 0.5, 3600))
    write("glory", np.array(sides), 0.95, 5)


if __name__ == "__main__":
    import sys
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor() as pool:
        for job in [pool.submit(loops), pool.submit(glory)]:
            job.result()
