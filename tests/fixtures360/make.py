#!/usr/bin/env python3
"""v360 fixtures (made on the fly, never committed as media): the 46 shots of tests/fixtures360/cuts.csv as separate 24 fps
WebM files, each frame carrying its GLOBAL frame index as a bar code (so a decoded export can be read back frame by frame),
two "matte" files that must never be appended, and Reference-Audio.wav — 38.666667 s at 48 kHz (1,856,000 samples), stereo,
a click at every cut so sync can be checked at the head, middle and tail.

python3 tests/fixtures360/make.py OUT_DIR  → OUT_DIR/<clip>.webm, OUT_DIR/Honey-Matte.webm, OUT_DIR/Valley-Matte.webm,
OUT_DIR/Reference-Audio.wav, OUT_DIR/Cuts.csv
"""
import csv, os, subprocess, sys, wave, struct, math
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
W, H, FPS, SR = 192, 108, 24, 48000
BITS = 12  # up to 4095 frames


def rows():
    with open(os.path.join(HERE, "cuts.csv"), newline="", encoding="utf-8-sig") as f:
        return [dict(r) for r in csv.DictReader(f)]


def frame(idx, shade):
    """a frame: the clip's colour, a bar code of the global frame index along the top (white = 1) and its inverse below"""
    a = np.zeros((H, W, 3), np.uint8); a[:] = shade
    bw = W // BITS
    for b in range(BITS):
        on = (idx >> (BITS - 1 - b)) & 1
        a[0:24, b * bw:(b + 1) * bw] = 255 if on else 0
        a[24:36, b * bw:(b + 1) * bw] = 0 if on else 255
    return a


def read_index(rgb):
    """the global frame index drawn by frame() — rgb is an H×W×3 array (any size; scaled to W×H first)"""
    import numpy as _np
    h, w = rgb.shape[:2]; bw = w / BITS; v = 0
    for b in range(BITS):
        x0, x1 = int(b * bw + bw * 0.3), int(b * bw + bw * 0.7)
        top = rgb[int(h * 0.05):int(h * 0.18), x0:x1].mean(); bot = rgb[int(h * 0.25):int(h * 0.31), x0:x1].mean()
        v = (v << 1) | (1 if top > bot else 0)
    return v


def write_clip(path, frames):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                          "-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-b:v", "300k", "-g", "1", "-r", str(FPS), path],
                         stdin=subprocess.PIPE)
    for fr in frames: p.stdin.write(fr.tobytes())
    p.stdin.close(); p.wait()
    if p.returncode: raise SystemExit("ffmpeg failed for " + path)


def main(out):
    os.makedirs(out, exist_ok=True)
    rs = rows()
    for i, r in enumerate(rs):
        a, b = int(r["in_frame"]), int(r["out_exclusive"])
        shade = ((i * 53) % 200 + 30, (i * 97) % 200 + 30, (i * 31) % 200 + 30)
        write_clip(os.path.join(out, r["clip"] + ".webm"), [frame(k, shade) for k in range(a, b)])
    for name in ("Honey-Matte", "Valley-Matte"):
        write_clip(os.path.join(out, name + ".webm"), [np.full((H, W, 3), 255 if k % 2 else 0, np.uint8) for k in range(24)])
    n = 1856000
    t = np.arange(n) / SR
    left = 0.08 * np.sin(2 * math.pi * 220 * t); right = 0.08 * np.sin(2 * math.pi * 330 * t)
    for r in rs:  # a short click at every cut (both channels)
        s = int(round(int(r["in_frame"]) * SR / FPS)); e = min(n, s + 240)
        left[s:e] += 0.6; right[s:e] += 0.6
    left[n - 4800:] += 0.3 * np.sin(2 * math.pi * 880 * t[n - 4800:])  # an audible tail
    pcm = (np.clip(np.stack([left, right], 1), -1, 1) * 32767).astype("<i2")
    with wave.open(os.path.join(out, "Reference-Audio.wav"), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    with open(os.path.join(HERE, "cuts.csv"), encoding="utf-8") as f: data = f.read()
    with open(os.path.join(out, "Cuts.csv"), "w", encoding="utf-8") as f: f.write("\ufeff" + data)
    return rs


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "/tmp/fixtures360")
