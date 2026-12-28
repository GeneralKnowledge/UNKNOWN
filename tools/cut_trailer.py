#!/usr/bin/env python3
"""Puts the trailer together from what tools/trailer.gd filmed and what
tools/make_trailer_score.py sang.

    python3 tools/cut_trailer.py /tmp/film /tmp/score.wav out.mp4

Writes the film, out_720p.mp4 (small enough for a web page) and a still for its
cover, and says how much the picture flashes: no second of it may have more than
three flashes, light or strong red. A flash is two changes: there and back.
"""
import json
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

FPS = 30
COVER = 74.4                  # seconds in: him, lit from both sides
# Everything a little lighter, except black, which stays black.
LIGHTER = r"scale=out_range=tv,format=yuv420p,lutyuv=y=16+219*pow(max(val-16\,0)/219\,1/1.14)"
SHOTS = json.loads((Path(__file__).parent / "trailer.json").read_text())["shots"]


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *map(str, args)], check=True)


def flashing(film):
    """The most swings there are in any one second, as a tenth of full brightness or more."""
    w, h = 64, 36
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", film, "-vf", f"scale={w}:{h}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    x = (np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3) / 255.0) ** 2.2
    light = x @ [0.2126, 0.7152, 0.0722]
    red = np.clip(x[..., 0] - x[..., 1] - x[..., 2], 0, 1)
    worst = []
    for what, limit in ((light, 0.10), (red, 0.10)):
        most, when = 0, 0
        for f in range(0, len(what) - FPS, 3):
            piece = what[f:f + FPS]
            swings = np.zeros((h, w), int)
            held = piece[0].copy()
            way = np.zeros((h, w), int)
            for now in piece[1:]:
                step = np.where(now - held > limit, 1, np.where(held - now > limit, -1, 0))
                swings += (step != 0) & (step != way)
                way = np.where(step != 0, step, way)
                held = np.where(step != 0, now, np.where(way > 0, np.maximum(held, now), np.where(way < 0, np.minimum(held, now), held)))
            # It counts where it covers a quarter of the picture.
            n = int(np.sort(swings.ravel())[-(w * h // 4)])
            if n > most:
                most, when = n, f / FPS
        worst.append((most, when))
    return worst


def main(film, score, out):
    out = Path(out)
    with TemporaryDirectory() as seq:
        n = 0
        black = Path(seq) / "black.jpg"
        ffmpeg("-f", "lavfi", "-i", "color=black:s=1920x1080", "-vf", "scale=out_range=pc,format=yuvj420p", "-frames:v", 1, black)
        for s in SHOTS:
            assert n == round(s["at"] * FPS), s
            for f in range(round(s["for"] * FPS)):
                (Path(seq) / f"{n:05d}.jpg").symlink_to(black if "film" not in s else (Path(film) / f"{s['film']}_{f:04d}.jpg").resolve(strict=True))
                n += 1
        ffmpeg("-framerate", FPS, "-i", f"{seq}/%05d.jpg", "-i", score, "-vf", f"hqdn3d=1.5:1.5:3:3,{LIGHTER}", "-c:v", "libx264", "-preset", "slow", "-crf", 21, "-c:a", "aac", "-b:a", "192k", "-t", n / FPS, "-movflags", "+faststart", out)
    small = out.with_name(out.stem + "_720p.mp4")
    with TemporaryDirectory() as d:
        for k in (1, 2):
            ffmpeg("-i", out, "-vf", "scale=1280:720,hqdn3d=2:2:5:5", "-c:v", "libx264", "-preset", "medium", "-b:v", "700k", "-pass", k, "-passlogfile", f"{d}/p", *(["-an", "-f", "null", "/dev/null"] if k == 1 else ["-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", small]))
    ffmpeg("-ss", COVER, "-i", out, "-frames:v", 1, "-q:v", 2, out.with_name(out.stem + "_cover.jpg"))
    for what, (most, when) in zip(("light and dark", "strong red"), flashing(str(out))):
        print(f"{what}: at most {most} changes in a second (at {when:.1f} s)")


if __name__ == "__main__":
    main(*sys.argv[1:4])
