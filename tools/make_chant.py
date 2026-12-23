#!/usr/bin/env python3
"""Sings the chant, with the recorded choir in tools/voices.

    python3 tools/make_chant.py

The recordings are single held notes ("ah") by real singers, from the
MuseScore General soundfont (see assets/audio/VOICES.txt). Here they are given
a tune and words: the Dies irae, a thirteenth-century chant for the dead. Its
words are shaped by moving the vowels and adding the consonants.

Writes five loops of the same length, meant to be started together:
  chant_far    the tune as it comes down a tunnel: men, women over them, stone
  chant_low    men in unison, close enough to make out the words
  chant_fifth  a second group in parallel fifths, the oldest harmony there is
  chant_drone  basses and organ holding one note under it
  chant_high   women an octave above the men, and a bell at each new line
and glory, the climb that ends it. src/audio/chant.gd mixes them by distance.

Two rules, both learnt by getting them wrong. The tune must survive a phone,
which plays nothing under about 300 Hz, and must survive distance: far away
means quieter and rounder, never so blurred that the notes run together.
Needs numpy, scipy and ffmpeg.
"""
import subprocess
from pathlib import Path

import numpy as np
from scipy.signal import butter, oaconvolve, sosfilt

from make_sounds import OUT, SR

VOICES = Path(__file__).parent / "voices"
rng = np.random.default_rng(12)
BEAT = 0.8
LENGTH = 48.0                 # six lines of ten beats
NOTE = {n: i for i, n in enumerate(("C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"))}
# Where the throat resonates for each vowel (Hz, width, gain), for men.
VOWELS = {
    "a": ((680, 130, 1.0), (1150, 160, 0.70), (2600, 300, 0.30)),
    "e": ((450, 110, 1.0), (1800, 200, 0.55), (2550, 300, 0.40)),
    "i": ((310, 90, 1.0), (2150, 220, 0.50), (2900, 300, 0.40)),
    "o": ((470, 110, 1.0), (830, 140, 0.70), (2550, 300, 0.20)),
    "u": ((340, 90, 1.0), (720, 130, 0.45), (2450, 300, 0.12)),
}
# Eight syllables to a line, as consonant and vowel.
WORDS = [
    "di es i re di es i la", "so ve se clu i fa vi la", "te te da vi cu si bi la",
    "ka tu tre mo es fu tu ru", "ka do yu de es ve tu ru", "ku ta ti te di ku su ru",
]
# One entry a syllable, two notes where the voice moves within it.
LINES = [
    "F3 E3 F3 D3 E3 C3 D3 D3", "F3 F3-G3 F3-E3 D3-C3 E3 F3-E3 D3 D3", "A3-C4 D4 C4 A3 G3-A3 F3 E3 D3",
]


def midi(name):
    return NOTE[name[:-1]] + 12 * int(name[-1]) + 12


def hz(name):
    return 440.0 * 2 ** ((midi(name) - 69) / 12)


def recordings():
    """[(note, wave, loop from, loop to, rate)]"""
    found = []
    for row in (VOICES / "voices.txt").read_text().split("\n"):
        if not row or row.startswith("#"):
            continue
        name, key, a, b, cents = row.split()
        raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(VOICES / name), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        rate = int(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=sample_rate", "-of", "csv=p=0", str(VOICES / name)], capture_output=True, check=True, text=True).stdout)
        x = np.frombuffer(raw, "<f4").astype(float)
        x = x / np.std(x[int(a):int(b)])
        found.append((int(key) + float(cents) / 100, x, int(a), int(b), rate))
    return found


SUNG = recordings()


def held(note, seconds, take):
    """One note from the choir, as long as wanted. `take` picks among the nearest recordings."""
    near = sorted(SUNG, key=lambda r: abs(r[0] - note))
    key, x, a, b, rate = near[take % 4]
    step = 2 ** ((note - key) / 12) * rate / SR
    at = 0.03 * rate + np.arange(int(seconds * SR)) * step
    at = np.where(at < b, at, a + (at - a) % (b - a))
    i = at.astype(int)
    f = at - i
    after = np.where(i + 1 >= b, a, i + 1)
    y = x[i] * (1 - f) + x[after] * f
    # The recordings swell and shiver as they go round. Even it out.
    level = np.sqrt(np.maximum(oaconvolve(y ** 2, np.ones(4001) / 4001, "same"), 0.0) + 1e-6)
    return y / np.maximum(level, 0.25)


def throat(vowel, f, scale):
    return sum(g / (1 + ((f - c * scale) / (w * scale)) ** 2) for c, w, g in VOWELS[vowel]) + 0.02


def shape(x, mouth, scale):
    """Moves an "ah" to the vowels asked for, sliding from one to the next."""
    size, hop = 2048, 512
    win = np.sin(np.pi * np.arange(size) / size) ** 2 / 2
    f = np.fft.rfftfreq(size, 1 / SR)
    turn = {v: np.clip(throat(v, f, scale) / throat("a", f, scale), 0.16, 4.5) for v in VOWELS}
    wide = np.pad(x, size)
    y = np.zeros(len(wide))
    for s in range(0, len(wide) - size, hop):
        k = min(max(s - size // 2, 0), len(x) - 1)
        g = sum(m[k] * turn[v] for v, m in mouth.items() if m[k] > 0.001)
        y[s:s + size] += np.fft.irfft(np.fft.rfft(wide[s:s + size]) * g, size) * win if np.ndim(g) else 0.0
    return y[size:-size]


def ease(x, seconds):
    k = np.hanning(int(seconds * SR) | 1)
    return oaconvolve(x, k / k.sum(), "same")


def band(x, lo, hi):
    return sosfilt(butter(2, (lo, hi), "band", fs=SR, output="sos"), x)


def sing(score, seconds, shift=0, scale=1.0, takes=3, breath=0.35, words=1.0):
    """A choir singing [(syllable, [notes], starts at, lasts)]. `shift` in semitones."""
    n = int(SR * seconds)
    out = np.zeros(n + 4 * SR)
    for take in range(takes):
        late = 0.35 + rng.uniform(-0.018, 0.022)          # nobody is ever quite together
        off = rng.uniform(-0.07, 0.07)
        x = np.zeros(len(out))
        open_ = np.zeros(len(out))
        mouth = {v: np.zeros(len(out)) for v in VOWELS}
        extra = np.zeros(len(out))
        for k, (syllable, notes, start, lasts) in enumerate(score):
            legato = k + 1 < len(score) and score[k + 1][2] <= start + lasts + 0.05
            each = lasts / len(notes)
            for j, note in enumerate(notes):
                a = int((start + late + j * each) * SR)
                y = held(note + shift + off, each + 0.09, take + k * 5 + j)
                fade = int(0.09 * SR)
                y[:fade] *= np.sin(np.linspace(0, np.pi / 2, fade))
                y[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))
                x[a:a + len(y)] += y
            a, b = int((start + late) * SR), int((start + late + lasts) * SR)
            vowel = next(v for v in syllable if v in VOWELS)
            mouth[vowel][a - int(0.05 * SR):b - int(0.05 * SR)] = 1.0
            open_[a:b if legato else b - int(breath * SR)] = 1.0
            c = "" if syllable[0] in VOWELS else syllable[0]
            hiss = rng.standard_normal(int(0.14 * SR)) * np.hanning(int(0.14 * SR))
            if c and c in "sf":
                open_[a - int(0.09 * SR):a + int(0.02 * SR)] = 0.05
                p = a - int(0.12 * SR)
                extra[p:p + len(hiss)] += band(hiss, 4200, 8500) * (0.55 if c == "s" else 0.25)
            elif c and c in "tkd":
                open_[a - int(0.05 * SR):a + int(0.01 * SR)] = 0.02 if c != "d" else 0.15
                puff = rng.standard_normal(int(0.03 * SR)) * np.exp(-np.arange(int(0.03 * SR)) / SR * 130)
                extra[a:a + len(puff)] += band(puff, 1500, 4500) * (0.8 if c != "d" else 0.35)
            elif c and c in "lrmvyb":
                open_[a - int(0.05 * SR):a + int(0.03 * SR)] = 0.30
            if syllable[-1] == "s":
                open_[b - int(0.12 * SR):b] = 0.1
                extra[b - len(hiss):b] += band(hiss, 4200, 8500) * 0.5
        mouth = {v: ease(m, 0.12) for v, m in mouth.items() if m.any()}
        out += shape(x, mouth, scale) * ease(open_, 0.05) + extra * words * 0.5
    # What runs past the end comes in again at the start.
    y = out[int(0.35 * SR):]
    y[:len(y) - n] += y[n:]
    return y[:n] / (np.std(y[:n]) + 1e-9)


def verse():
    """Both verses of the tune, line by line."""
    score = []
    for k, words in enumerate(WORDS):
        for j, (word, notes) in enumerate(zip(words.split(), LINES[k % 3].split())):
            score.append((word, [midi(p) for p in notes.split("-")], (k * 10 + j) * BEAT, BEAT * (2.4 if j == 7 else 1.0)))
    return score


def organ(names, seconds):
    t = np.arange(int(SR * seconds)) / SR
    x = np.zeros(len(t))
    for name in names:
        for rank, level in ((1, 1.0), (2, 0.6), (3, 0.25), (4, 0.35), (6, 0.10), (8, 0.12)):
            f = round(hz(name) * rank * seconds) / seconds     # whole cycles, so that it loops
            x += level * np.sin(2 * np.pi * f * t + rng.random() * 6)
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


def write(name, x, peak=0.85, quality=4):
    x = np.asarray(x)
    x = np.tanh(x / np.max(np.abs(x)) * 1.15) / np.tanh(1.15) * peak
    ch = 1 if x.ndim == 1 else 2
    pcm = (x.T if ch == 2 else x).astype(np.float32)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(SR), "-ac", str(ch), "-i", "-",
                    "-c:a", "libvorbis", "-q:a", str(quality), str(OUT / f"{name}.ogg")], input=pcm.tobytes(), check=True)


def loops():
    score = verse()
    low = sing(score, LENGTH, 0, 1.0, 4)
    fifth = sing(score, LENGTH, 7, 1.05, 3)
    women = sing(score, LENGTH, 12, 1.16, 3)
    above = sing(score, LENGTH, 19, 1.18, 2)
    hum = [("o", [midi(p)], k * 8.0, 8.0) for k, p in enumerate(("D3", "D3", "D3", "D3", "D3", "D3"))]
    drone = sing(hum, LENGTH, 0, 1.0, 2, 0.5) + organ(["D2", "D3", "A3"], LENGTH) * 0.45
    high = women + above * 0.45
    for k in range(6):
        put(high, bell(hz("D4"), 9.0), k * 10 * BEAT, 0.8)
    write("loop_chant_low", hall(low, 3.0, 0.30, 4500))
    write("loop_chant_fifth", hall(fifth, 3.2, 0.34, 4500))
    write("loop_chant_drone", hall(drone, 3.5, 0.35, 700))
    write("loop_chant_high", hall(high, 3.6, 0.38, 5000))
    # Rounded off above, thinned below: it still has to be a tune.
    far = hall(low + women * 0.75, 3.2, 0.46, 3500)
    far = sosfilt(butter(1, 3000, "low", fs=SR, output="sos"), np.tile(far, 2))[len(far):]
    far = sosfilt(butter(2, 170, "high", fs=SR, output="sos"), np.tile(far, 2))[len(far):]
    write("loop_chant_far", far)


# The same tune in four parts, each line higher than the last, then Amen.
CLIMB = [
    ("di es i re di es i la", 0.0, 0.9, [
        "F4 E4 F4 D4 E4 C4 D4 D4", "A3 C4 A3 Bb3 G3 A3 G3 A3", "F3 G3 D3 F3 E3 F3 D3 F3", "D3 C3 D3 Bb2 C3 F2 G2 D3"]),
    ("so ve se clu i fa vi la", 9.0, 0.9, [
        "A4 G4 A4 F4 G4 E4 F4 F4", "C4 C4 D4 C4 D4 C4 C4 C4", "F3 E3 F3 A3 Bb3 G3 A3 A3", "F3 C3 D3 F3 G3 C3 F3 F3"]),
    ("te te da vi cu si bi la", 18.0, 0.9, [
        "D5 C5 D5 Bb4 C5 A4 A4 A4", "F4 E4 F4 D4 E4 F4 E4 E4", "Bb3 G3 A3 G3 G3 A3 C#4 C#4", "Bb2 C3 D3 G2 C3 D3 A2 A2"]),
]
AMEN = [("a", 27.0, 2.6, "D5 G4 B3 G2"), ("me", 29.6, 6.6, "F#5 A4 D4 D3")]


def glory():
    """The doors. It climbs a line at a time and never comes back down."""
    total, tail = 36.0, 9.0
    n = int(SR * (total + tail))
    t = np.arange(n) / SR
    rise = 0.16 + 0.84 * np.clip(t / 27.0, 0, 1) ** 1.4
    rise *= np.exp(-np.clip(t - total, 0, 9) * 30)    # and stops
    parts = []
    for part in range(4):
        score = []
        for words, start, beat, voices in CLIMB:
            for j, (word, note) in enumerate(zip(words.split(), voices[part].split())):
                score.append((word, [midi(note)], start + j * beat, beat * (2.5 if j == 7 else 1.0)))
        score += [(word, [midi(notes.split()[part])], start, lasts) for word, start, lasts, notes in AMEN]
        parts.append(score)
    pipes = np.zeros(n)
    for note in range(len(parts[0])):
        start, lasts = parts[0][note][2:]
        names = []
        for part in range(4):
            p = parts[part][note][1][0]
            names.append(list(NOTE)[p % 12] + str(p // 12 - 1))
        p = parts[3][note][1][0] - 12
        y = organ(names + [list(NOTE)[p % 12] + str(p // 12 - 1)], lasts + 0.08)
        y *= np.clip(np.arange(len(y)) / SR / 0.06, 0, 1) * np.clip((len(y) - np.arange(len(y))) / SR / 0.08, 0, 1)
        put(pipes, y, start)
    pipes *= np.clip((t - 7) / 14, 0, 1)
    sides = []
    for side in range(2):
        x = np.zeros(n)
        for part, (level, scale) in enumerate(((1.5, 1.16), (0.8, 1.12), (0.8, 1.0), (0.9, 0.96))):
            x += sing(parts[part], total + tail, 0, scale, 3) * level
        # The men have the tune too, an octave down.
        x += sing([s for s in parts[0] if s[2] < 27], total + tail, -12, 1.0, 2) * 0.8
        x = (x + pipes * 1.1) * rise
        for b in np.arange(9, total - 1, 1.8):
            put(x, drum(), b, 2.2 * rise[int(b * SR)])
        for b in (18.0, 27.0, 29.6, 32.6):
            put(x, bell(hz("D4"), 6.0) * np.where(np.arange(int(SR * 6)) / SR < total - b, 1, 0.12), b, 1.5)
        sides.append(hall(x, 5.0, 0.32, 4500))
    write("glory", np.array(sides), 0.95, 5)


if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor() as pool:
        for job in [pool.submit(loops), pool.submit(glory)]:
            job.result()
