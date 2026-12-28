#!/usr/bin/env python3
"""Builds every sound in assets/audio from arithmetic. No recordings are used.

    python3 tools/make_sounds.py            all
    python3 tools/make_sounds.py claw voice only these

These are the raw materials: single contacts, tears, breaths and textures.
When, where and how hard they are played is decided by the simulation
(src/audio/foley.gd). Needs numpy, scipy and ffmpeg. Each one-shot also gets a `_far` twin: what is left of
it after the rock has swallowed the treble and the cave has smeared the rest.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 32000
OUT = Path(__file__).resolve().parent.parent / "assets" / "audio"
rng = np.random.default_rng(4)


# --- Tools ---------------------------------------------------------------------

def t_of(seconds):
    return np.arange(int(SR * seconds)) / SR


def noise(n):
    return rng.standard_normal(n)


def band(x, low, high, order=2):
    if low <= 0:
        sos = butter(order, high, "low", fs=SR, output="sos")
    elif high >= SR / 2:
        sos = butter(order, low, "high", fs=SR, output="sos")
    else:
        sos = butter(order, [low, high], "band", fs=SR, output="sos")
    return sosfilt(sos, x)


def u(low, high):
    return rng.uniform(low, high)


def add(x, y, at, wrap=False):
    """Mix y into x starting at `at` seconds."""
    i = int(at * SR)
    if wrap:
        np.add.at(x, (np.arange(len(y)) + i) % len(x), y)
    elif i < len(x):
        k = min(len(y), len(x) - i)
        x[i:i + k] += y[:k]


def ring(freqs, decays, amps, seconds):
    """A struck solid: a handful of damped modes."""
    t = t_of(seconds)
    x = np.zeros(len(t))
    for f, d, a in zip(freqs, decays, amps):
        x += a * np.sin(2 * np.pi * f * t + u(0, 6)) * np.exp(-t / d)
    return x


def bubble(f, seconds=0.05, rise=0.6):
    """Air closing in liquid: a chirp that climbs as it dies."""
    t = t_of(seconds)
    phase = 2 * np.pi * f * (t + rise * t * t / (2 * seconds))
    return np.sin(phase) * np.exp(-t * 5 / seconds) * np.minimum(t * 900, 1)


def bubbles(seconds, count, low, high, shape=None):
    x = np.zeros(int(SR * seconds))
    for _ in range(count):
        at = seconds * 0.85 * (u(0, 1) if shape is None else shape())
        f = np.exp(u(np.log(low), np.log(high)))
        add(x, bubble(f, u(12, 34) / f * 1.4, u(0.1, 1.2)) * u(0.2, 1) ** 2, at)
    return x


def stick_slip(seconds, rate, jitter=0.35, wrap=False):
    """Dry things dragged: a train of tiny releases, never quite regular."""
    n = int(SR * seconds)
    x = np.zeros(n)
    at = 0.0
    while at < n - 1:
        x[int(at)] += u(0.3, 1.0)
        r = rate(at / n) if callable(rate) else rate
        at += SR / r * max(rng.normal(1, jitter), 0.15)
    return x


def resonate(x, peaks):
    """Several band passes in parallel: a throat, a bone, a slab."""
    y = np.zeros(len(x))
    for f, q, a in peaks:
        y += a * band(x, f * (1 - 0.5 / q), min(f * (1 + 0.5 / q), SR * 0.49), 1)
    return y


def shaped_noise(seconds, curve):
    """Seamless looping noise with a given spectrum."""
    n = int(SR * seconds)
    f = np.fft.rfftfreq(n, 1 / SR)
    spec = curve(np.maximum(f, 1)) * np.exp(1j * rng.uniform(0, 2 * np.pi, len(f)))
    x = np.fft.irfft(spec, n)
    return x / np.std(x)


def slow(seconds, cycles, floor=0.0):
    """A wandering 0..1 control that loops with the sound."""
    t = t_of(seconds) / seconds
    x = sum(np.sin(2 * np.pi * (k * t + u(0, 1))) / np.sqrt(k) for k in cycles)
    x = (x - x.min()) / (x.max() - x.min())
    return floor + (1 - floor) * x


def cave(x, seconds, damp=2600, wet=0.5, predelay=0.02):
    """Rock on every side: a decaying smear that gets darker as it goes."""
    n = int(SR * seconds)
    t = np.arange(n) / SR
    tail = band(noise(n), 60, damp) * np.exp(-6.9 * t / seconds)
    dark = band(noise(n), 40, damp * 0.3) * np.exp(-4.5 * t / seconds) * 1.6
    ir = np.concatenate([np.zeros(int(predelay * SR)), tail + dark])
    for _ in range(7):
        ir[int(u(0.01, 0.16) * SR)] += u(2, 7) * rng.choice([-1, 1])
    ir /= np.sqrt(np.sum(ir ** 2))
    y = fftconvolve(np.concatenate([x, np.zeros(n)]), ir)[:len(x) + n]
    dry = np.concatenate([x, np.zeros(n)])
    level = np.sqrt(np.mean(dry ** 2)) / (np.sqrt(np.mean(y ** 2)) + 1e-9)
    return dry * (1 - wet) + y * wet * level


def save(name, x, loop=False, peak=0.89):
    x = np.asarray(x, float)
    x = x - np.mean(x)
    if not loop:
        fade = min(int(SR * 0.02), len(x) // 4)
        x[-fade:] *= np.linspace(1, 0, fade)
        k = min(32, len(x))
        x[:k] *= np.linspace(0, 1, k)
    x = np.tanh(x / np.max(np.abs(x)) * 1.15)
    x = x / np.max(np.abs(x)) * peak
    OUT.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-map_metadata", "-1", "-fflags", "+bitexact", "-c:a", "libvorbis", "-q:a", "3", str(OUT / f"{name}.ogg")],
                   input=(x * 32767).astype("<i2").tobytes(), check=True)


def one_shots(name, count, make, far=1.6, near_wet=0.0):
    for i in range(count):
        x = make(i)
        save(f"{name}_{i}", cave(x, 0.5, wet=near_wet) if near_wet else x)
        if far:
            save(f"{name}_far_{i}", cave(band(x, 0, 900), far, 1100, 0.85, 0.05))


# --- Contacts ------------------------------------------------------------------

def palm(_):
    """A bare hand put down on wet stone with weight behind it."""
    t = t_of(0.34)
    x = np.sin(2 * np.pi * (u(70, 105) * t - 70 * t * t)) * np.exp(-t * 32) * 0.9
    x += band(noise(len(t)), 250, u(1300, 2400)) * np.exp(-t * u(60, 95)) * 1.1
    x += bubbles(0.34, rng.integers(6, 14), 500, 2600, lambda: 0.05 + 0.5 * rng.beta(1.3, 3)) * 0.22
    return x


def claw(_):
    """Something hard and narrow finding a hold."""
    k = rng.integers(4, 7)
    f = np.sort(np.exp(rng.uniform(np.log(1500), np.log(7500), k)))
    x = ring(f, rng.uniform(0.002, 0.011, k), rng.uniform(0.3, 1, k), 0.16)
    n = noise(len(x)) * np.exp(-t_of(0.16) * 900)
    x += band(n, 2000, 9000) * 1.4
    if u(0, 1) < 0.5:   # it slips a few millimetres before it bites
        s = band(stick_slip(0.05, u(300, 700)), 1500, 6000) * np.hanning(int(SR * 0.05))
        add(x, s * 0.7 / np.max(np.abs(s)), u(0.01, 0.05))
    return x


def tap(_):
    """A fingernail."""
    f = [u(1100, 1900), u(2300, 3600), u(4200, 6000)]
    x = ring(f, [0.006, 0.004, 0.002], [1, 0.6, 0.3], 0.08)
    return x + band(noise(len(x)), 300, 900) * np.exp(-t_of(0.08) * 200) * 0.4


def scrape(_):
    """A limb repositioned without being lifted."""
    s = u(0.25, 0.9)
    a, b = u(120, 420), u(120, 420)
    x = stick_slip(s, lambda p: a + (b - a) * p, 0.6) + noise(int(SR * s)) * 0.05
    x = resonate(x, [(u(700, 1200), 3, 1), (u(1700, 2600), 4, 0.9), (u(3200, 5200), 4, 0.6)])
    p = t_of(s) / s
    return x * np.sin(np.pi * p ** u(0.4, 0.9)) * (0.6 + 0.4 * np.sin(2 * np.pi * u(5, 13) * t_of(s)))


def peel(_):
    """Wet skin leaving rock."""
    s = u(0.10, 0.24)
    x = bubbles(s, rng.integers(16, 34), 700, 4200, lambda: rng.beta(2.5, 1.2))
    p = t_of(s) / s
    return x * p ** 1.5 + band(noise(len(p)), 900, 4500) * p ** 5 * 0.15


# --- Bodies --------------------------------------------------------------------

def squelch(_):
    """Meat displaced by meat."""
    s = u(0.35, 1.0)
    x = bubbles(s, int(s * 60), 110, 900)
    t = t_of(s)
    wob = band(noise(len(t)), 80, 700) * (0.5 + 0.5 * np.sin(2 * np.pi * (u(6, 11) * t + u(4, 12) * t * t)))
    return (x + wob * 0.5) * np.sin(np.pi * (t / s) ** 0.6)


def thud(_):
    """Tonnes, stopping."""
    t = t_of(1.5)
    f = u(30, 44)
    x = np.sin(2 * np.pi * f * t + 6 * np.exp(-t * 16)) * np.exp(-t * 4.5) * 1.3
    x += band(noise(len(t)), 40, 260) * np.exp(-t * 11) * 2.0
    x += band(noise(len(t)), 300, 2200) * np.exp(-t * 45) * 0.8
    add(x, squelch(0) * 0.35, 0.03)
    for _i in range(rng.integers(5, 12)):
        add(x, claw(0) * u(0.02, 0.14), 0.12 + rng.beta(1.2, 3) * 1.2)
    return x


def crack(_):
    """A joint going where joints do not go."""
    x = np.zeros(int(SR * 0.4))
    at = 0.0
    for _i in range(rng.integers(2, 8)):
        f = [u(500, 1100), u(1300, 2300), u(2600, 4200)]
        c = ring(f, [0.016, 0.009, 0.004], [1, 0.8, 0.5], 0.09)
        c[:40] += noise(40) * 1.2
        add(x, c * u(0.25, 1), at)
        at += u(0.006, 0.07)
    return x


def creak(_):
    """Cartilage and old rope under load."""
    s = u(0.8, 2.0)
    a, b, c = u(18, 60), u(25, 110), u(15, 60)
    rate = lambda p: a + (b - a) * np.sin(np.pi * p) + (c - a) * p
    x = stick_slip(s, rate, 0.10)
    x = resonate(x, [(u(220, 380), 5, 1), (u(500, 850), 6, 1), (u(1200, 1900), 6, 0.5)])
    return x * np.sin(np.pi * (t_of(s) / s)) ** 0.6


def heart(_):
    """Lub. Dub. Several tonnes of it, a few rooms away."""
    t = t_of(1.3)
    x = np.zeros(len(t))
    for at, f, a in ((0.0, 41, 1.0), (0.34, 52, 0.65)):
        b = t_of(0.6)
        beat = np.sin(2 * np.pi * (f * b - 16 * b * b)) * np.exp(-b * 9) * np.minimum(b * 60, 1)
        add(x, beat * a + band(noise(len(b)), 50, 240) * np.exp(-b * 16) * 0.5 * a, at)
    add(x, squelch(0)[: int(0.5 * SR)] * 0.10, 0.4)
    return x


def splash(_):
    s = 0.9
    t = t_of(s)
    x = band(noise(len(t)), 400, 5000) * np.exp(-t * 9) * np.minimum(t * 60, 1)
    x += bubbles(s, 60, 250, 1800, lambda: rng.beta(1.2, 2.5)) * 0.7
    return x


# --- Throats -------------------------------------------------------------------

VOWELS = [(640, 1190, 2400), (300, 870, 2240), (440, 1020, 2300), (530, 1840, 2480), (350, 640, 2100)]


def throat(s, pitch, breath, rough, start=0.0):
    n = int(SR * s)
    p = np.arange(n) / n
    drift = np.cumsum(noise(n)) / np.sqrt(n) * 0.10
    f0 = pitch * (1 + u(-0.35, 0.3) * p + drift + 0.02 * np.sin(2 * np.pi * u(4, 7) * p * s))
    phase = np.cumsum(f0) / SR
    saw = 1 - 2 * (phase % 1.0)
    sub = np.sign(np.sin(np.pi * phase)) * rough         # vocal folds that do not agree
    flutter = 1 - rough * 0.6 * (0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(20 + 9 * np.sin(p * 9)) / SR))
    src = (saw + sub) * (1 - breath) * flutter + noise(n) * breath * 0.9
    va, vb = VOWELS[rng.integers(5)], VOWELS[rng.integers(5)]
    y = np.zeros(n)
    blocks = 24                                          # the mouth moves
    edge = np.linspace(0, n, blocks + 1).astype(int)
    win = n // blocks
    for k in range(blocks + 1):
        q = k / blocks
        mid = edge[k]
        lo, hi = max(mid - win, 0), min(mid + win, n)
        seg = np.zeros(n)
        w = 1 - np.abs(np.arange(lo, hi) - mid) / win
        pad = max(lo - 1600, 0)
        f = [va[j] + (vb[j] - va[j]) * q for j in range(3)]
        out = resonate(src[pad:hi], [(f[0], 7, 1), (f[1], 9, 0.6), (f[2], 9, 0.22)])[lo - pad:]
        seg[lo:hi] = out * np.maximum(w, 0)
        y += seg
    env = np.sin(np.pi * np.clip((p - start) / (1 - start), 0, 1) ** u(0.45, 0.8)) ** 1.5
    return y * env


def voice(i):
    """Several throats at once, none of them keeping time."""
    s = u(2.0, 4.0)
    x = sum(throat(s, u(48, 150), u(0.15, 0.5), u(0.2, 0.9), u(0, 0.3)) * u(0.5, 1) for _i in range(2 + i % 3))
    return x


def scream(i):
    s = u(1.4, 2.4)
    x = sum(throat(s, u(190, 420), u(0.2, 0.45), u(0.7, 1.0), u(0, 0.1)) for _i in range(3))
    return np.tanh(x / np.std(x) * 1.3)


def beast(s, curve, rough, tract, shape):
    """One animal: a long throat, folds that beat rather than sing. Nobody's voice."""
    n = int(SR * s)
    p = np.arange(n) / n
    f0 = curve(p) * (1 + 0.05 * np.cumsum(noise(n)) / np.sqrt(n))
    phase = np.cumsum(f0) / SR
    pulse = np.exp(-(phase % 1.0) * 9) - 0.11
    rattle = 0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(f0 * 0.31 + 11 * p) / SR + u(0, 6))
    src = pulse * (1 - rough * 0.8 * rattle) + noise(n) * 0.05 * (0.3 + rattle * rough)
    y = resonate(src, [(210 * tract, 4, 1), (540 * tract, 5, 0.9), (980 * tract, 6, 0.6), (1750 * tract, 6, 0.35), (2900 * tract, 5, 0.15)])
    y = np.tanh(y / np.std(y) * 1.4)
    return y * shape(p)


def growl(_):
    a, b = u(38, 62), u(34, 58)
    return beast(u(1.1, 2.2), lambda p: a + (b - a) * p + 6 * np.sin(p * 5), 1.0, u(0.85, 1.15), lambda p: np.sin(np.pi * p ** 0.7) ** 0.8)


def snarl(_):
    a = u(95, 150)
    return beast(u(0.4, 0.8), lambda p: a * (1.25 - 0.6 * p), 0.8, u(1.0, 1.35), lambda p: np.minimum(p * 14, 1) * (1 - p) ** 0.8)


def roar(_):
    a = u(62, 88)
    return beast(u(1.7, 2.7), lambda p: a * (0.75 + 0.9 * np.sin(np.pi * np.minimum(p * 1.25, 1)) ** 0.8), 0.7, u(0.8, 1.0), lambda p: np.minimum(p * 7, 1) * (1 - p) ** 0.55)


def bite(_):
    x = np.zeros(int(SR * 0.5))
    add(x, crack(0) * 0.8, 0.02)
    add(x, squelch(0) * 0.9, 0.0)
    add(x, ring([1900, 2700, 3900], [60, 80, 90], [1, 0.7, 0.4], 0.08), 0.0)
    return x


def breath(inward, _):
    s = u(1.2, 1.9) if inward else u(1.5, 2.6)
    t = t_of(s)
    p = t / s
    f = (lambda q: 500 + 500 * q) if inward else (lambda q: 850 - 480 * q)
    x = np.zeros(len(t))
    src = noise(len(t))
    for k in range(8):
        w = np.exp(-((p - k / 7) * 8) ** 2)
        c = f(k / 7)
        x += resonate(src, [(c, 3, 1), (c * 2.3, 4, 0.5), (c * 4.1, 4, 0.18)]) * w
    rattle = resonate(stick_slip(s, lambda q: 24 + 20 * q, 0.3), [(320, 4, 1), (900, 5, 0.6)])
    x = x / np.std(x) + rattle / np.std(rattle) * u(0.15, 0.6)
    return x * (np.sin(np.pi * p ** (1.4 if inward else 0.55)) ** 1.4)


# --- The cave ------------------------------------------------------------------

def drip(_):
    x = np.zeros(int(SR * 0.3))
    f = np.exp(u(np.log(500), np.log(2100)))
    add(x, bubble(f, 26 / f * 1.7, u(0.5, 1.6)), 0.004)
    if u(0, 1) < 0.6:
        add(x, bubble(f * u(1.2, 1.8), 22 / f, 1.0) * 0.4, u(0.03, 0.09))
    x[:60] += noise(60) * np.linspace(0.25, 0, 60)
    return x


def pebbles(_):
    x = np.zeros(int(SR * 1.8))
    at, gap = 0.0, u(0.10, 0.26)
    while at < 1.5:
        size = u(0.6, 1.6)
        c = ring([1100 / size, 2300 / size, 4100 / size], [0.008, 0.005, 0.003], [1, 0.7, 0.4], 0.06)
        add(x, c * np.exp(-at * 2.4) * u(0.4, 1), at)
        gap *= u(0.72, 1.05)
        at += max(gap, 0.018) * u(0.6, 1.5)
    x += band(noise(len(x)), 1500, 6000) * np.exp(-t_of(1.8) * 4) * 0.06
    return x


def rock_crack(_):
    """The hill settling. Probably."""
    x = np.zeros(int(SR * 2.6))
    c = np.zeros(int(SR * 0.2))
    for _i in range(rng.integers(1, 4)):
        add(c, ring([u(180, 400), u(600, 1300), u(1800, 3000)], [0.05, 0.02, 0.008], [1, 0.9, 0.6], 0.15), u(0, 0.05))
    add(x, c, 0)
    t = t_of(2.6)
    x += band(noise(len(t)), 25, 120) * np.exp(-t * 2.2) * np.minimum(t * 12, 1) * 1.6
    add(x, pebbles(0) * 0.12, 0.25)
    return x


def unknown(i):
    """Nobody has worked out what these are."""
    kind = i % 7
    if kind == 0:     # three slow knocks, evenly spaced, from inside the wall
        x = np.zeros(int(SR * 3.4))
        for k in range(3):
            add(x, ring([62, 118, 240, 510], [0.16, 0.09, 0.04, 0.02], [1, 0.8, 0.4, 0.2], 0.6), 0.1 + k * 0.92)
    elif kind == 1:   # iron, a long way down, taking a load
        s = 4.0
        x = resonate(stick_slip(s, lambda p: 34 + 22 * np.sin(np.pi * p), 0.05), [(141, 14, 1), (212, 16, 0.9), (377, 18, 0.5), (690, 20, 0.3)])
        x = x * np.sin(np.pi * t_of(s) / s)
    elif kind == 2:   # a breath, backwards
        x = breath(False, 0)[::-1]
    elif kind == 3:   # something sung, almost
        s = 4.2
        x = throat(s, 92, 0.25, 0.1) + throat(s, 92 * 1.06, 0.25, 0.1) * 0.8
    elif kind == 4:   # dragged, and dragged again
        x = np.zeros(int(SR * 3.6))
        for k in range(2):
            s = 1.2
            d = resonate(stick_slip(s, 85, 0.5), [(180, 2, 1.5), (520, 3, 1), (1300, 3, 0.5)]) * np.sin(np.pi * t_of(s) / s)
            add(x, d, 0.1 + k * 1.7)
    elif kind == 5:   # a falling tone the ear feels more than hears
        t = t_of(4.0)
        x = np.sin(2 * np.pi * (58 * t - 3.5 * t * t)) + 0.5 * np.sin(2 * np.pi * (87.5 * t - 5 * t * t))
        x = x * np.sin(np.pi * t / 4) ** 2
    else:             # many small hard things, all at once, then none
        x = np.zeros(int(SR * 1.8))
        for _k in range(90):
            add(x, tap(0) * u(0.1, 1), rng.beta(4, 1.3) * 1.5)
    return x


def boot(wet):
    def make(_):
        t = t_of(0.32)
        x = band(noise(len(t)), 90, 420) * np.exp(-t * 38) * 1.5
        x += band(noise(len(t)), 900, 3800) * np.exp(-((t - 0.02) * 45) ** 2) * 0.35
        for _i in range(rng.integers(4, 11)):       # grit
            add(x, tap(0) * u(0.03, 0.13), u(0.01, 0.16))
        if wet:
            x += bubbles(0.32, 26, 500, 3000, lambda: 0.05 + 0.6 * rng.beta(1.2, 2)) * 0.5
            x += band(noise(len(t)), 1500, 7000) * np.exp(-t * 20) * 0.25
        return x
    return make


def spark(_):
    x = np.zeros(int(SR * 0.5))
    for _i in range(rng.integers(3, 14)):
        n = rng.integers(20, 300)
        add(x, noise(n) * np.exp(-np.arange(n) / n * 4) * u(0.2, 1), u(0, 0.35))
    t = t_of(0.5)
    return band(x, 900, 14000) + np.sign(np.sin(2 * np.pi * 100 * t)) * np.exp(-t * 14) * 0.12


def switch(_):
    x = np.zeros(int(SR * 0.09))
    add(x, ring([2100, 3900], [0.004, 0.002], [1, 0.6], 0.03), 0)
    add(x, ring([1700, 3300], [0.005, 0.002], [0.8, 0.5], 0.03), 0.035)
    return x


# --- Textures that do not end ----------------------------------------------------

def scatter(seconds, count, make, level=lambda: u(0.1, 1) ** 2):
    x = np.zeros(int(SR * seconds))
    for _ in range(count):
        add(x, make(0) * level(), u(0, seconds), wrap=True)
    return x


def loops():
    s = 10.0
    yield "rumble", shaped_noise(s, lambda f: f ** -1.1 * (f > 18) / (1 + (f / 90) ** 4)) * slow(s, (1, 2, 3), 0.5)
    w = shaped_noise(s, lambda f: f ** -0.7 / (1 + (f / 700) ** 3) * (f > 60))
    yield "wind", w * slow(s, (1, 2, 3, 5), 0.25)
    # Air across the mouth of a passage: a note that never settles.
    x = np.zeros(int(SR * s))
    for f, a in ((168, 1), (171.3, 0.8), (337, 0.5), (508, 0.25)):
        x += shaped_noise(s, lambda q, f=f: np.exp(-((q - f) / (f * 0.03)) ** 2)) * a * slow(s, (1, 2, 4, 7))
    yield "moan", x + w * 0.35 * slow(s, (2, 3))
    yield "hollow", shaped_noise(s, lambda f: np.exp(-((f - 41) / 5) ** 2) + 0.6 * np.exp(-((f - 61.5) / 4) ** 2) + 0.12 * np.exp(-((f - 97) / 6) ** 2)) * slow(s, (1, 2), 0.35)
    yield "lap", (bub_loop(s, 260, 160, 1100) * 0.6 + shaped_noise(s, lambda f: f ** -0.6 * (f > 150) / (1 + (f / 1800) ** 2)) * 0.12) * slow(s, (3, 4, 5, 7), 0.2)
    # Fat burning: a low draught, and what bursts in it.
    pops = scatter(s, 260, lambda _: band(rng.normal(size=int(SR * 0.012)) * np.exp(-np.linspace(0, 9, int(SR * 0.012))), 700, 9000))
    yield "fire", shaped_noise(s, lambda f: (f > 50) * f ** -0.75 / (1 + (f / 900) ** 2)) * slow(s, (3, 5, 11, 17), 0.35) + pops * 2.2
    s = 8.0
    yield "rustle", scatter(s, 1500, claw) + scatter(s, 300, scrape) * 0.4
    yield "drag", drag_loop(s)
    yield "wet", bub_loop(s, 900, 110, 1300) + shaped_noise(s, lambda f: (f > 60) * f ** -0.8 / (1 + (f / 500) ** 2)) * 0.25 * slow(s, (3, 5, 8), 0.2)
    g = np.tile(stick_slip(s / 2, 47, 0.25), 2)
    g = resonate(np.concatenate([g, g]), [(95, 3, 1.6), (240, 4, 1), (610, 5, 0.7), (1500, 5, 0.25)])[len(g):]
    yield "grind", g / np.std(g) + shaped_noise(s, lambda f: (f > 40) * f ** -0.9 / (1 + (f / 900) ** 2)) * 0.5
    t = t_of(s)
    hum = sum(np.sin(2 * np.pi * 50 * k * t + k) / k ** 0.8 for k in (1, 2, 3, 4, 6, 9, 12))
    yield "hum", hum + shaped_noise(s, lambda f: (f > 2000) / (1 + (f / 6000) ** 2)) * 0.12
    # The growths. Slow, warm, and slightly too regular.
    beat = 0.5 + 0.5 * np.sin(2 * np.pi * 5 * t / s) ** 3
    hive = bub_loop(s, 420, 90, 420) * 0.6 + shaped_noise(s, lambda f: np.exp(-((f - 74) / 9) ** 2)) * beat
    hive += band_loop(scatter(s, 700, tap), 2500, 7000) * 0.10 * slow(s, (1, 3), 0.1)
    yield "hive", hive
    r = shaped_noise(s, lambda f: (f > 300) / (1 + (f / 2600) ** 4))
    yield "radio", r * (0.4 + 0.6 * slow(s, (5, 9, 17, 23)) ** 2) + np.sin(2 * np.pi * 620 * t) * slow(s, (2, 5)) ** 6 * 0.5
    yield "hiss", shaped_noise(4.0, lambda f: (f > 700) * f ** -0.2) * slow(4.0, (9, 17, 31), 0.5)


def bub_loop(s, count, low, high):
    x = np.zeros(int(SR * s))
    for _ in range(count):
        f = np.exp(u(np.log(low), np.log(high)))
        add(x, bubble(f, u(12, 34) / f * 1.4, u(0.1, 1.2)) * u(0.15, 1) ** 2, u(0, s), wrap=True)
    return x / np.std(x)


def drag_loop(s):
    n = int(SR * s)
    x = np.zeros(n)
    for _ in range(90):
        add(x, scrape(0) * u(0.2, 1), u(0, s), wrap=True)
    return x / np.std(x) + shaped_noise(s, lambda f: (f > 250) * f ** -0.5 / (1 + (f / 3000) ** 2)) * 0.25


def band_loop(x, low, high):
    return band(np.concatenate([x, x]), low, high)[len(x):]


SHOTS = {
    "palm": (7, palm), "claw": (9, claw), "tap": (7, tap), "scrape": (7, scrape), "peel": (5, peel),
    "squelch": (7, squelch), "thud": (5, thud), "crack": (6, crack), "creak": (6, creak), "splash": (4, splash), "heart": (3, heart),
    "voice": (8, voice), "scream": (3, scream),
    "inhale": (4, lambda i: breath(True, i)), "exhale": (4, lambda i: breath(False, i)),
    "growl": (5, growl), "snarl": (5, snarl), "roar": (4, roar), "bite": (4, bite),
    "drip": (9, drip), "pebbles": (5, pebbles), "rock": (5, rock_crack), "spark": (5, spark),
}
FAR = {"thud": 3.2, "voice": 3.0, "scream": 3.4, "roar": 3.4, "growl": 2.4, "rock": 3.2, "crack": 2.0, "drip": 1.8}

if __name__ == "__main__":
    want = set(sys.argv[1:])
    for name, (count, make) in SHOTS.items():
        if not want or name in want:
            one_shots(name, count, make, FAR.get(name, 1.4))
    for name, make in (("boot", boot(False)), ("boot_wet", boot(True)), ("switch", switch)):
        if not want or name in want:
            one_shots(name, 1 if name == "switch" else 6, make, far=0)
    if not want or "unknown" in want:
        for i in range(7):
            save(f"unknown_{i}", cave(unknown(i), 3.8, 1500, 0.72, 0.06))
    for name, x in loops():
        if not want or name in want:
            save(f"loop_{name}", x, loop=True, peak=0.7)
