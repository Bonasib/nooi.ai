"""One job, start to end: the clip's frames in small → what the network says of each → smoothed over time → the edge laid on the
full-resolution frame → numbered PNGs in a temporary folder, renamed to the asked name when every frame is there."""
from __future__ import annotations

import json
import logging
import os
import shutil
from pathlib import Path
from typing import Callable

import cv2
import numpy as np

from . import video
from .config import Settings
from .errors import WorkerError
from .imgops import Flow, foreground, guided, steady
from .paths import input_file, output_dir
from .schemas import DepthJob, MaskJob
from .track import Prompts, PromptTracker, Sam2Tracker

log = logging.getLogger("ai-vfx")
WORK = 1024                      # the long side of the frames the networks see
Say = Callable[..., None]


def run(job: MaskJob | DepthJob, s: Settings, say: Say, tmp: Path | None = None) -> dict:
    """`say(stage=…, progress=0…1, …)` as it goes. Whatever happens, the temporary folder is gone afterwards."""
    clip = video.probe(input_file(s.data_dir, job.input), s)
    out = output_dir(s.data_dir, job.out_dir)
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = tmp or out.parent / f".{out.name[:80]}.tmp-{os.getpid()}"
    say(stage="frames", progress=0, width=clip.width, height=clip.height, fps=clip.fps)
    try:
        (tmp / "f").mkdir(parents=True)
        (tmp / "raw").mkdir()
        (tmp / "out").mkdir()
        # the networks' own copy of the clip
        k = min(1.0, WORK / max(clip.width, clip.height))
        size = (max(2, round(clip.width * k)), max(2, round(clip.height * k)))
        count = 0
        if shutil.disk_usage(tmp).free < 500_000_000:
            raise WorkerError("disk_full", "less than 500 MB are free on the disk", 507, 3)
        for rgb in video.frames(clip, s):
            small = cv2.resize(rgb, size, interpolation=cv2.INTER_AREA) if k < 1 else rgb
            (tmp / "f" / f"{count:05d}.jpg").write_bytes(cv2.imencode(".jpg", cv2.cvtColor(small, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 97])[1])
            count += 1
        say(stage="model", progress=0.03, frames=count)
        load = lambda f: cv2.cvtColor(cv2.imdecode(np.fromfile(tmp / "f" / f"{f:05d}.jpg", np.uint8), cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB)  # noqa: E731
        info = (_mask if isinstance(job, MaskJob) else _depth)(job, s, say, tmp, clip, count, load)
        name = "mask" if isinstance(job, MaskJob) else "depth"
        made = len(list((tmp / "out").iterdir()))
        if made != count:
            raise WorkerError("not_exact", f"{made} pictures for {count} frames", 500, 3)
        done = {"pattern": f"{name}_%05d.png", "first": 0, "frames": count, "fps": clip.fps, "width": clip.width, "height": clip.height, "mocked": s.mock, **info}
        (tmp / "out" / "manifest.json").write_text(json.dumps({**done, "request": job.model_dump(mode="json")}, ensure_ascii=False, indent=1), "utf-8")
        if out.exists():
            out.rmdir()          # (empty, or it fails: somebody else wrote there meanwhile)
        os.rename(tmp / "out", out)
        say(stage=None, progress=1, **done)
        return done
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---- masks
def _mask(job: MaskJob, s: Settings, say: Say, tmp: Path, clip: video.Clip, count: int, load) -> dict:
    raw = lambda f: tmp / "raw" / f"{f:05d}.png"  # noqa: E731
    keep = lambda f, m: video.write_png(raw(f), (np.clip(m, 0, 1) * 65535 + 0.5).astype(np.uint16))  # noqa: E731
    get = lambda f: video.read_png(raw(f)).astype(np.float32) / 65535  # noqa: E731
    n, unsure = 0, []

    def give(f, m):
        nonlocal n
        n += 1
        keep(f, m)
        say(stage="model", progress=0.03 + 0.72 * min(1, n / total))

    total = count
    if s.mock:
        log.warning("LOCAL_MOCK=1: the masks are a drawn ellipse, not a model's work")
        model, device = "mock", "none"
        h, w = load(0).shape[:2]
        for f in range(count):
            m = np.zeros((h, w), np.float32)
            cv2.ellipse(m, (w // 2, h // 2), (w // 4, h // 3), 0, 0, 360, 1, -1)
            give(f, cv2.GaussianBlur(m, (0, 0), 2))
    elif job.method == "matting":
        from .models import BiRefNet, MODNet, U2Net, matting_model
        net = {"birefnet": BiRefNet, "u2net": U2Net, "modnet": MODNet}[matting_model(s, job.model)](s)
        model, device = net.name, net.device
        keys = sorted({*range(0, count, job.every), count - 1})
        total = len(keys)
        for f in keys:
            give(f, net.matte(load(f)))
        if job.every > 1:
            _between(keys, load, get, keep)
    else:
        p = Prompts(job.box, {})
        for q in job.points:
            p.points.setdefault(q.frame, []).append((*q.at, q.keep))
        if job.model == "sam2" or (job.method == "track" and job.model == "auto" and Sam2Tracker.ready(s)):
            t = Sam2Tracker(s)
        else:
            t = PromptTracker(s, follow=job.method == "track")
        model, device = t.name, t.device
        t.run(tmp / "f", load, count, p, give)
        unsure = sorted(t.uncertain)
    say(stage="edges", progress=0.75, model=model, device=device)

    flow, long = Flow(), max(clip.width, clip.height)
    small = lambda f: flow.small(load(f))  # noqa: E731
    masks: dict[int, np.ndarray] = {}
    look = {}
    for f, rgb in enumerate(video.frames(clip, s)):
        for g in (f - 1, f, f + 1):
            if 0 <= g < count and g not in masks:
                masks[g], look[g] = get(g), small(g)
        for old in [g for g in masks if g < f - 1]:
            del masks[old], look[old]
        m = masks[f]
        if job.smooth and count > 1:
            m = steady(*(m if g == f else flow.warp(masks[g], look[g], look[f]) if g in masks else None for g in (f - 1, f, f + 1)))
        if m.shape != (clip.height, clip.width):
            m = cv2.resize(m, (clip.width, clip.height), interpolation=cv2.INTER_CUBIC if long > WORK else cv2.INTER_AREA)
        m = np.clip(m, 0, 1).astype(np.float32)
        if job.refine:
            m = guided(rgb, m, max(4, round(long / 240)))
        if job.feather:
            m = cv2.GaussianBlur(m, (0, 0), job.feather / 2)
        a = (np.clip(m, 0, 1) * 255 + 0.5).astype(np.uint8)
        if job.output == "rgba":
            a = np.dstack([foreground(rgb, a.astype(np.float32) / 255) if job.decontaminate else rgb, a])
        video.write_png(tmp / "out" / f"mask_{f:05d}.png", a)
        say(stage="edges", progress=0.75 + 0.25 * (f + 1) / count)
    return {"model": model, "device": device, "method": job.method, "output": job.output, "uncertain": unsure}


def _between(keys, load, get, keep):
    """The frames the network didn't look at: the masks before and after, each carried step by step by the flow, mixed by distance."""
    flow = Flow()
    for a, b in zip(keys, keys[1:]):
        if b - a < 2:
            continue
        look = {f: flow.small(load(f)) for f in range(a, b + 1)}
        fore, back = {a: get(a)}, {b: get(b)}
        for f in range(a + 1, b):
            fore[f] = flow.warp(fore[f - 1], look[f - 1], look[f])[0]
        for f in range(b - 1, a, -1):
            back[f] = flow.warp(back[f + 1], look[f + 1], look[f])[0]
            t = (f - a) / (b - a)
            keep(f, fore[f] * (1 - t) + back[f] * t)


# ---- depth
def _depth(job: DepthJob, s: Settings, say: Say, tmp: Path, clip: video.Clip, count: int, load) -> dict:
    if s.mock:
        log.warning("LOCAL_MOCK=1: the depth is a drawn ramp, not a model's work")
        model, device = "mock", "none"
        see = lambda rgb: np.repeat(np.linspace(0, 1, rgb.shape[0], dtype=np.float32)[:, None], rgb.shape[1], 1)  # noqa: E731
    else:
        from .models import Depth
        net = Depth(s)
        model, device, see = net.name, net.device, net.nearness
    # The network's scale is free in every picture. Each frame is fitted (scale, shift) to the one before, moved to its place, so the
    # clip doesn't pump; then the whole clip gets one black and one white.
    flow, before, lo, hi = Flow(), None, [], []
    for f in range(count):
        rgb = load(f)
        d, look = see(rgb), flow.small(rgb)
        if before is not None:
            was, trust = flow.warp(before[0], before[1], look)
            ok = trust[::4, ::4] > 0.6
            x, y = d[::4, ::4][ok], was[::4, ::4][ok]
            if len(x) > 200 and x.std() > 1e-3:
                k = float(np.clip(((x - x.mean()) * (y - y.mean())).mean() / x.var(), 0.5, 2))
                k = 1 + (k - 1) * 0.98                         # (a little less each time, so a small error can't add up)
                d = d * k + float(np.median(y - x * k)) * 0.98
        np.save(tmp / "raw" / f"{f:05d}.npy", d.astype(np.float32))
        lo.append(np.percentile(d, 0.5))
        hi.append(np.percentile(d, 99.5))
        before = (d.astype(np.float32), look)
        say(stage="model", progress=0.03 + 0.77 * (f + 1) / count, model=model, device=device)
    black, white = float(min(lo)), float(max(hi))
    top = 65535 if job.bits == 16 else 255
    for f in range(count):
        d = np.clip((np.load(tmp / "raw" / f"{f:05d}.npy") - black) / max(1e-6, white - black), 0, 1)
        d = np.clip(cv2.resize(d, (clip.width, clip.height), interpolation=cv2.INTER_CUBIC), 0, 1)
        video.write_png(tmp / "out" / f"depth_{f:05d}.png", (d * top + 0.5).astype(np.uint16 if job.bits == 16 else np.uint8))
        say(stage="edges", progress=0.8 + 0.2 * (f + 1) / count)
    return {"model": model, "device": device, "bits": job.bits, "uncertain": []}
