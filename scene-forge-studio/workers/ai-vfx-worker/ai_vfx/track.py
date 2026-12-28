"""Which object, frame after frame.

`PromptTracker` (EfficientSAM): the mask of the frame before is carried by optical flow, a box and a few points are read from it, and the
network is asked again with them; the answer that agrees best with the carried mask is kept. It has no memory of how the object looks:
something hidden for longer than a moment, or crossing its twin, can be lost — those frames are reported as `uncertain`, and a point given
on a later frame puts it right. `Sam2Tracker` is SAM 2.1's own memory tracker, used when torch and sam2 are installed.
Both take `Prompts` and give {frame: mask 0…1}."""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Protocol

import cv2
import numpy as np

from .config import Settings
from .errors import WorkerError
from .imgops import Flow
from .models import EfficientSAM, need

Give = Callable[[int, np.ndarray], None]


@dataclass
class Prompts:
    """In fractions of the picture."""
    box: tuple[float, float, float, float] | None
    points: dict[int, list[tuple[float, float, bool]]] = field(default_factory=dict)

    @property
    def start(self) -> int:
        """The first frame where something to keep is shown."""
        keep = [f for f, ps in self.points.items() if any(k for *_, k in ps)]
        return min(keep) if keep else 0

    def at(self, f: int, w: int, h: int):
        return [(x * w, y * h, k) for x, y, k in self.points.get(f, [])], (tuple(v * s for v, s in zip(self.box, (w, h, w, h))) if self.box and f == self.start else None)


class Tracker(Protocol):
    name: str
    device: str
    uncertain: set[int]

    def run(self, folder: Path, load: Callable[[int], np.ndarray], count: int, prompts: Prompts, give: Give) -> None: ...


def iou(a: np.ndarray, b: np.ndarray) -> float:
    u = np.count_nonzero(a | b)
    return np.count_nonzero(a & b) / u if u else 1.0


def pick(answers, prior: np.ndarray | None, box=None, single=False):
    """Of the network's three answers: the one like the carried mask, else the one it is surest of (one tap means the whole thing)."""
    if prior is not None:
        return max(((m, s, iou(m > 0.5, prior)) for m, s in answers), key=lambda t: t[2] + 0.3 * t[1])
    best, mark = answers[0]
    if single:
        for m, s in answers[1:]:
            if s > mark - 0.1 and (m > 0.5).sum() > 1.2 * (best > 0.5).sum() and (m > 0.5).mean() < 0.45:
                best = m
    return best, mark, 1.0


def inner_points(m: np.ndarray, n=3) -> list[tuple[float, float, bool]]:
    """Points deep inside a mask, far from each other."""
    d = cv2.distanceTransform(np.pad(m.astype(np.uint8), 1), cv2.DIST_L2, 5)[1:-1, 1:-1]
    out = []
    top = d.max()
    for _ in range(n):
        y, x = np.unravel_index(int(d.argmax()), d.shape)
        if d[y, x] < max(1.5, 0.35 * top):
            break
        out.append((float(x), float(y), True))
        cv2.circle(d, (int(x), int(y)), int(2 * top) + 1, 0, -1)
    return out


class PromptTracker:
    def __init__(self, s: Settings, follow=True):
        self.sam, self.follow = EfficientSAM(s), follow
        self.name, self.device = self.sam.name, self.sam.device
        self.uncertain: set[int] = set()

    def run(self, folder, load, count, prompts, give):
        first = prompts.start
        if first >= count:
            raise WorkerError("bad_points", f"the point is on frame {first}, the clip has {count} frames (0…{count - 1})")
        seed = self._first(load(first), first, prompts)
        if not (seed > 0.5).any():
            raise WorkerError("nothing_there", f"nothing was found at the points / box on frame {first}")
        give(first, seed)
        for way in (range(first + 1, count), range(first - 1, -1, -1)):
            mask, before = seed, load(first)
            for f in way:
                rgb = load(f)
                mask = self._next(rgb, before, mask, f, prompts)
                give(f, mask)
                before = rgb

    def _first(self, rgb, f, prompts):
        h, w = rgb.shape[:2]
        self.sam.see(rgb)
        pts, box = prompts.at(f, w, h)
        m, _, _ = pick(self.sam.ask(pts, box), None, box, single=not box and len(pts) == 1)
        return self._clean(m, None, pts)

    def _next(self, rgb, before, mask, f, prompts):
        h, w = rgb.shape[:2]
        pts, _ = prompts.at(f, w, h)
        if not self.follow:                                  # segment: the same place is asked about in every frame
            p0, box = prompts.at(prompts.start, w, h)
            self.sam.see(rgb)
            m, mark, like = pick(self.sam.ask(p0 + pts, box), mask > 0.5)
            if like < 0.4:
                self.uncertain.add(f)
            return self._clean(m, None, p0)
        flow = self.__dict__.setdefault("flow", Flow())
        carried, trust = flow.warp(mask.astype(np.float32), flow.small(before), flow.small(rgb))
        prior = carried > 0.5
        if prior.sum() < max(12, 2e-5 * w * h) and not any(k for *_, k in pts):
            self.uncertain.add(f)                            # gone from the picture
            return np.where(prior, carried, 0).astype(np.float32)
        self.sam.see(rgb)
        ask, box = list(pts), None
        if prior.any():
            ys, xs = np.nonzero(prior)
            mx, my = 0.03 * (xs.max() - xs.min()) + 2, 0.03 * (ys.max() - ys.min()) + 2
            box = (max(0, xs.min() - mx), max(0, ys.min() - my), min(w - 1, xs.max() + mx), min(h - 1, ys.max() + my))
            ask += inner_points(prior)
        if any(k for *_, k in pts):                          # the user shows the object again here: their word counts, not the carried mask
            m, mark, _ = pick(self.sam.ask(pts), None, single=len(pts) == 1)
            return self._clean(m, None, pts)
        answers = self.sam.ask(ask, box)
        if box is not None:
            answers += self.sam.ask([], box)
        m, mark, like = pick(answers, prior)
        grown = (m > 0.5).sum() / max(1, prior.sum())
        if like < 0.55 or not 0.5 < grown < 2:               # not the same thing any more: the carried mask is the better guess
            self.uncertain.add(f)
            return np.where(carried > 0.1, carried, 0).astype(np.float32)
        return self._clean(m, prior, pts)

    @staticmethod
    def _clean(m: np.ndarray, prior, pts) -> np.ndarray:
        """Crumbs away (only pieces that touch the carried mask, hold a point, or are big stay) and pinholes closed (an eye, a button)."""
        on = (m > 0.5).astype(np.uint8)
        nots = {(min(m.shape[1] - 1, int(x)), min(m.shape[0] - 1, int(y))) for x, y, k in pts if not k}
        n, lab, st, _ = cv2.connectedComponentsWithStats(1 - on, connectivity=4)
        H, W = m.shape
        for i in range(1, n):
            x, y, w, h, a = st[i]
            if a < 0.03 * on.sum() and x > 0 and y > 0 and x + w < W and y + h < H and not any(lab[q, p] == i for p, q in nots):
                hole = cv2.dilate((lab == i).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
                m = np.where(hole, 1, m)
                on[lab == i] = 1
        n, lab, st, _ = cv2.connectedComponentsWithStats(on, connectivity=8)
        if n <= 2:
            return m.astype(np.float32)
        big = st[1:, cv2.CC_STAT_AREA].max()
        held = {int(lab[min(m.shape[0] - 1, int(y)), min(m.shape[1] - 1, int(x))]) for x, y, k in pts if k}
        keep = np.zeros(n, bool)
        for i in range(1, n):
            a = st[i, cv2.CC_STAT_AREA]
            keep[i] = i in held or a > 0.15 * big or (prior is not None and a > 0.01 * big and prior[lab == i].mean() > 0.5)
        drop = (on > 0) & ~keep[lab]
        return np.where(cv2.dilate(drop.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) & ~keep[lab], 0, m).astype(np.float32)


class Sam2Tracker:
    name = "sam2.1_hiera_tiny"

    def __init__(self, s: Settings):
        path = need(s, "sam2")[0]
        try:
            import torch
            from sam2.build_sam import build_sam2_video_predictor
        except ImportError as e:
            raise WorkerError("model_missing", f"SAM 2 needs PyTorch: pip install torch torchvision sam2 ({e.name} isn't installed)", 503, 4) from e
        self.torch, self.uncertain = torch, set()
        gpu = torch.cuda.is_available() and s.device != "cpu"
        if s.device == "gpu" and not gpu:
            raise WorkerError("no_gpu", "PyTorch sees no GPU here", 503, 4)
        self.device = "gpu" if gpu else "cpu"
        if s.threads:
            torch.set_num_threads(s.threads)
        self.p = build_sam2_video_predictor("configs/sam2.1/sam2.1_hiera_t.yaml", str(path), device="cuda" if gpu else "cpu")

    @staticmethod
    def ready(s: Settings) -> bool:
        from importlib.util import find_spec
        from .weights import WEIGHTS
        return WEIGHTS["sam2"].present(s.models_dir) and bool(find_spec("sam2") and find_spec("torch"))

    def run(self, folder, load, count, prompts, give):
        h, w = load(0).shape[:2]
        if prompts.start >= count or max(prompts.points, default=0) >= count:
            raise WorkerError("bad_points", f"a point is after the clip's last frame ({count - 1})")
        with self.torch.inference_mode():
            st = self.p.init_state(str(folder), offload_video_to_cpu=True, offload_state_to_cpu=self.device == "cpu")
            for f in sorted({prompts.start, *prompts.points}):
                pts, box = prompts.at(f, w, h)
                self.p.add_new_points_or_box(st, frame_idx=f, obj_id=1, box=None if box is None else np.array(box, np.float32),
                                             points=np.array([p[:2] for p in pts], np.float32) if pts else None, labels=np.array([int(p[2]) for p in pts], np.int32) if pts else None)
            for back in (False, True):
                if back and prompts.start == 0:
                    break
                for f, _, y in self.p.propagate_in_video(st, start_frame_idx=prompts.start, reverse=back):
                    m = self.torch.sigmoid(y[0, 0].float()).cpu().numpy()
                    if not (m > 0.5).any():
                        self.uncertain.add(f)
                    give(f, m)
