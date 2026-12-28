"""The networks, each with one plain question to ask it. Pictures are RGB uint8 arrays."""
from __future__ import annotations

import os
from pathlib import Path

import cv2
import numpy as np

from .config import Settings
from .errors import WorkerError
from .weights import WEIGHTS

MEAN, STD = np.array([0.485, 0.456, 0.406], np.float32), np.array([0.229, 0.224, 0.225], np.float32)


def need(s: Settings, name: str) -> list[Path]:
    w = WEIGHTS[name]
    if not w.present(s.models_dir):
        raise WorkerError("model_missing", f"{w.label} isn't downloaded. Run: python download_models.py {name}", 503, 4)
    return w.paths(s.models_dir)


def providers(s: Settings) -> list[str]:
    import onnxruntime as ort
    have = ort.get_available_providers()
    if s.device == "cpu":
        return ["CPUExecutionProvider"]
    if "CUDAExecutionProvider" in have:
        return ["CUDAExecutionProvider", "CPUExecutionProvider"]
    if s.device == "gpu":
        raise WorkerError("no_gpu", "DEVICE=gpu, but onnxruntime has no GPU provider here (install onnxruntime-gpu)", 503, 4)
    return ["CPUExecutionProvider"]


class Net:
    def __init__(self, path: Path, s: Settings):
        import onnxruntime as ort
        o = ort.SessionOptions()
        o.intra_op_num_threads = s.threads or os.cpu_count() or 1
        o.log_severity_level = 3
        self.s = ort.InferenceSession(str(path), o, providers=providers(s))
        self.input = self.s.get_inputs()[0].name
        self.device = "gpu" if self.s.get_providers()[0].startswith("CUDA") else "cpu"
        if s.device == "gpu" and self.device != "gpu":
            raise WorkerError("no_gpu", "the GPU couldn't be used", 503, 4)

    def __call__(self, x: np.ndarray) -> np.ndarray:
        return self.s.run(None, {self.input: x})[0]


def _nchw(a: np.ndarray, mean, std) -> np.ndarray:
    return ((a.astype(np.float32) / 255 - mean) / std).transpose(2, 0, 1)[None]


class BiRefNet:
    """The main subject, whatever it is. 1024 × 1024, slow without a GPU."""
    name = "birefnet_lite"

    def __init__(self, s: Settings):
        self.net = Net(need(s, "birefnet")[0], s)
        self.device = self.net.device

    def matte(self, rgb: np.ndarray) -> np.ndarray:
        h, w = rgb.shape[:2]
        y = self.net(_nchw(cv2.resize(rgb, (1024, 1024), interpolation=cv2.INTER_AREA if max(h, w) > 1024 else cv2.INTER_LINEAR), MEAN, STD))[0, 0]
        return cv2.resize(1 / (1 + np.exp(-np.clip(y, -30, 30))), (w, h), interpolation=cv2.INTER_LINEAR)


class MODNet:
    """People only. Fast."""
    name = "modnet"

    def __init__(self, s: Settings):
        self.net = Net(need(s, "modnet")[0], s)
        self.device = self.net.device

    def matte(self, rgb: np.ndarray) -> np.ndarray:
        h, w = rgb.shape[:2]
        k = 512 / min(h, w)
        nh, nw = (max(32, round(v * k / 32) * 32) for v in (h, w))
        y = self.net(_nchw(cv2.resize(rgb, (nw, nh), interpolation=cv2.INTER_AREA), 0.5, 0.5))[0, 0]
        return cv2.resize(np.clip(y, 0, 1), (w, h), interpolation=cv2.INTER_LINEAR)


class Depth:
    """Relative nearness (bigger = nearer), without a unit."""
    name = "depth_anything_v2_small"

    def __init__(self, s: Settings):
        self.net = Net(need(s, "depth")[0], s)
        self.device = self.net.device

    def nearness(self, rgb: np.ndarray) -> np.ndarray:
        h, w = rgb.shape[:2]
        k = 518 / min(h, w)
        if max(h, w) * k > 1036:
            k = 1036 / max(h, w)
        nh, nw = (max(14, round(v * k / 14) * 14) for v in (h, w))
        y = self.net(_nchw(cv2.resize(rgb, (nw, nh), interpolation=cv2.INTER_CUBIC), MEAN, STD))[0]
        return cv2.resize(y, (w, h), interpolation=cv2.INTER_LINEAR)


class EfficientSAM:
    """Look at a picture once (`see`), then ask with points and a box as often as wanted (`ask`)."""
    name = "efficientsam_ti"
    N, S = 1024, 512           # the network's square · the size its answers are asked at

    def __init__(self, s: Settings):
        enc, dec = need(s, "efficientsam")
        self.enc, self.dec = Net(enc, s), Net(dec, s).s
        self.device = self.enc.device

    def see(self, rgb: np.ndarray) -> None:
        self.h, self.w = rgb.shape[:2]
        self.k = self.N / max(self.h, self.w)
        nh, nw = round(self.h * self.k), round(self.w * self.k)
        x = np.zeros((self.N, self.N, 3), np.float32)
        x[:nh, :nw] = cv2.resize(rgb, (nw, nh), interpolation=cv2.INTER_AREA if self.k < 1 else cv2.INTER_LINEAR).astype(np.float32) / 255
        self.emb = self.enc(x.transpose(2, 0, 1)[None])

    def ask(self, points: list[tuple[float, float, bool]], box=None) -> list[tuple[np.ndarray, float]]:
        """Points and box in pixels of the picture → its three answers: (how surely 0…1, the network's own mark), best mark first."""
        p = [(x, y, 1.0 if keep else 0.0) for x, y, keep in points]
        if box is not None:
            p = [(box[0], box[1], 2.0), (box[2], box[3], 3.0)] + p
        a = np.array(p, np.float32)
        m, iou = self.dec.run(None, {"image_embeddings": self.emb, "batched_point_coords": (a[:, :2] * self.k * self.S / self.N)[None, None], "batched_point_labels": a[:, 2][None, None],
                                     "orig_im_size": np.array([self.S, self.S], np.int64)})[:2]
        q = self.S / self.N
        cw, ch = max(1, round(self.w * self.k * q)), max(1, round(self.h * self.k * q))
        out = []
        for j in range(iou.shape[-1]):
            y = m[0, 0, j][:ch, :cw]
            y = cv2.resize(y, (self.w, self.h), interpolation=cv2.INTER_LINEAR)
            out.append((1 / (1 + np.exp(-np.clip(y, -20, 20))), float(iou[0, 0, j])))
        return sorted(out, key=lambda t: -t[1])
