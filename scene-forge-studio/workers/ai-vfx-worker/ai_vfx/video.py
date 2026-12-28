"""ffmpeg and ffprobe as programs. Every stored frame comes out once, in order: no frame is dropped or repeated to fit a rate."""
from __future__ import annotations

import json
import os
import subprocess
import tempfile
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

import cv2
import numpy as np

from .config import Settings
from .errors import WorkerError

# only real containers: a playlist (m3u8, concat) could make ffmpeg open other files or addresses
FORMATS = "mov,matroska,avi,mxf,mpegts,mpeg,ivf,gif,apng,png_pipe,jpeg_pipe,webp_pipe"
SAFE = ["-protocol_whitelist", "file,pipe", "-format_whitelist", FORMATS]
KINDS = {".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi", ".mxf", ".ts", ".mpg", ".mpeg", ".gif", ".png", ".jpg", ".jpeg", ".webp"}


@dataclass(frozen=True)
class Clip:
    path: Path
    width: int      # upright, as seen
    height: int
    fps: float


def probe(path: Path, s: Settings) -> Clip:
    if path.suffix.lower() not in KINDS:
        raise WorkerError("bad_input", f"{path.suffix or 'a file without a type'} isn't a video or picture this worker reads", 415)
    if path.stat().st_size > s.max_input_mb * 1_000_000:
        raise WorkerError("too_big", f"the file is over {s.max_input_mb} MB", 413)
    try:
        r = subprocess.run(["ffprobe", "-v", "error", *SAFE, "-select_streams", "V:0", "-show_entries",
                            "stream=width,height,avg_frame_rate,r_frame_rate,nb_frames,duration:stream_side_data=rotation:format=duration", "-of", "json", "file:" + str(path)],
                           capture_output=True, timeout=60)
        d = json.loads(r.stdout or b"{}")
    except (subprocess.TimeoutExpired, ValueError):
        d = {}
    if not d.get("streams") or not d["streams"][0].get("width"):
        raise WorkerError("bad_input", "the file has no picture that can be read", 415)
    v = d["streams"][0]
    w, h = int(v["width"]), int(v["height"])
    if any(abs(int(x.get("rotation", 0))) % 180 == 90 for x in v.get("side_data_list", [])):
        w, h = h, w
    if w * h > s.max_pixels or max(w, h) > 8192:
        raise WorkerError("too_big", f"{w}×{h} is over the limit", 413)
    if min(w, h) < 16:
        raise WorkerError("bad_input", f"{w}×{h} is too small")
    fps = 0.0
    for k in ("avg_frame_rate", "r_frame_rate"):
        try:
            fps = float(Fraction(v.get(k, "0")))
        except (ValueError, ZeroDivisionError):
            fps = 0.0
        if 0.1 <= fps <= 1000:
            break
    fps = fps or 1.0
    seconds = float(v.get("duration") or d.get("format", {}).get("duration") or 0)
    count = int(v.get("nb_frames") or 0) or int(seconds * fps)
    if count > s.max_frames * 1.02 + 2:      # (the exact count is checked while reading)
        raise WorkerError("too_long", f"about {count} frames; the limit is {s.max_frames}", 413)
    return Clip(path, w, h, fps)


def frames(clip: Clip, s: Settings):
    """The clip's pictures as RGB arrays (H, W, 3)."""
    log = tempfile.TemporaryFile()           # (a pipe nobody reads would stop ffmpeg once it is full)
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-nostdin", *SAFE, "-i", "file:" + str(clip.path), "-map", "0:V:0", "-fps_mode", "passthrough",
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"], stdout=subprocess.PIPE, stderr=log, bufsize=0)
    size, n = clip.width * clip.height * 3, 0
    try:
        while True:
            buf = bytearray(size)
            view, got = memoryview(buf), 0
            while got < size:
                k = p.stdout.readinto(view[got:])
                if not k:
                    break
                got += k
            if got == 0:
                break
            if got < size:
                raise WorkerError("bad_input", "the file ends in the middle of a frame")
            n += 1
            if n > s.max_frames:
                raise WorkerError("too_long", f"over {s.max_frames} frames", 413)
            yield np.frombuffer(buf, np.uint8).reshape(clip.height, clip.width, 3)
        if p.wait() or n == 0:
            log.seek(0)
            err = log.read(4000).decode("utf-8", "replace").strip()
            raise WorkerError("bad_input", "ffmpeg couldn't read the file: " + (err.splitlines()[-1][:200] if err else "no frames"))
    finally:
        if p.poll() is None:
            p.kill()
        p.stdout.close()
        p.wait()
        log.close()


def write_png(path: str | os.PathLike, a: np.ndarray) -> None:
    """Grey (8/16 bit) or RGBA. (cv2.imwrite can't be trusted with every file name, so the bytes are written here.)"""
    if a.ndim == 3:
        a = cv2.cvtColor(a, cv2.COLOR_RGBA2BGRA)
    ok, buf = cv2.imencode(".png", a, [cv2.IMWRITE_PNG_COMPRESSION, 3])
    if not ok:
        raise WorkerError("write_failed", "a PNG couldn't be written", 500, 3)
    with open(path, "wb") as f:
        f.write(buf)


def read_png(path: str | os.PathLike) -> np.ndarray:
    a = cv2.imdecode(np.fromfile(path, np.uint8), cv2.IMREAD_UNCHANGED)
    return cv2.cvtColor(a, cv2.COLOR_BGRA2RGBA) if a.ndim == 3 else a
