"""Plain image maths: optical flow, warping, the guided filter, the foreground's own colour."""
from __future__ import annotations

import cv2
import numpy as np


class Flow:
    """Dense optical flow (DIS) between two grey pictures, worked out small and scaled up."""
    SIDE = 512

    def __init__(self):
        self.dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)

    def small(self, rgb: np.ndarray) -> np.ndarray:
        g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
        k = min(1.0, self.SIDE / max(g.shape))
        return cv2.resize(g, (max(16, round(g.shape[1] * k)), max(16, round(g.shape[0] * k))), interpolation=cv2.INTER_AREA)

    def warp(self, value: np.ndarray, of: np.ndarray, to: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """`value` belongs to picture `of` (from small()); moved to where things are in picture `to` → (value, trust 0…1)."""
        f = self.dis.calc(to, of, None)                       # for each pixel of `to`: where it was in `of`
        sh, sw = to.shape
        gx, gy = np.meshgrid(np.arange(sw, dtype=np.float32), np.arange(sh, dtype=np.float32))
        mx, my = gx + f[..., 0], gy + f[..., 1]
        back = cv2.remap(of, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        err = cv2.blur(cv2.absdiff(back, to).astype(np.float32), (5, 5))
        trust = np.clip(1.5 - err / 16, 0, 1) * ((mx >= 0) & (my >= 0) & (mx <= sw - 1) & (my <= sh - 1))
        h, w = value.shape[:2]
        if (h, w) != (sh, sw):
            kx, ky = w / sw, h / sh
            mx = (cv2.resize(mx, (w, h)) + 0.5) * kx - 0.5
            my = (cv2.resize(my, (w, h)) + 0.5) * ky - 0.5
            trust = cv2.resize(trust.astype(np.float32), (w, h))
        return cv2.remap(value, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), trust.astype(np.float32)


def steady(prev, now: np.ndarray, after) -> np.ndarray:
    """Three frames' masks at this frame's place (prev / after are (mask, trust) or None): what only one frame says goes away."""
    side = [now if x is None else x[0] * x[1] + now * (1 - x[1]) for x in (prev, after)]
    mid = np.maximum(np.minimum(side[0], now), np.minimum(np.maximum(side[0], now), side[1]))      # the median of three
    return 0.5 * mid + 0.25 * np.clip(side[0], mid - 0.25, mid + 0.25) + 0.25 * np.clip(side[1], mid - 0.25, mid + 0.25)


def guided(rgb: np.ndarray, a: np.ndarray, r: int, eps: float = 1e-4, sub: int = 2) -> np.ndarray:
    """He et al.'s guided filter with the colour picture as the guide (coefficients at 1/sub, applied at full size): the mask's edge
    moves onto the picture's edge. Only near the edge — inside and outside stay as they were."""
    h, w = a.shape
    I = rgb.astype(np.float32) / 255
    sw, sh, sr = max(8, w // sub), max(8, h // sub), max(1, r // sub)
    i, p = cv2.resize(I, (sw, sh), interpolation=cv2.INTER_AREA), cv2.resize(a, (sw, sh), interpolation=cv2.INTER_AREA)
    box = lambda x: cv2.blur(x, (2 * sr + 1, 2 * sr + 1))  # noqa: E731
    mi, mp = box(i), box(p)
    cov_ip = box(i * p[..., None]) - mi * mp[..., None]
    c = {(u, v): box(i[..., u] * i[..., v]) - mi[..., u] * mi[..., v] + (eps if u == v else 0) for u in range(3) for v in range(u, 3)}
    rr, rg, rb, gg, gb, bb = (c[k] for k in ((0, 0), (0, 1), (0, 2), (1, 1), (1, 2), (2, 2)))
    A, B, C, D, E, F = gg * bb - gb * gb, rb * gb - rg * bb, rg * gb - rb * gg, rr * bb - rb * rb, rg * rb - rr * gb, rr * gg - rg * rg
    det = np.maximum(rr * A + rg * B + rb * C, 1e-12)
    x, y, z = cov_ip[..., 0], cov_ip[..., 1], cov_ip[..., 2]
    k = np.dstack([(A * x + B * y + C * z) / det, (B * x + D * y + E * z) / det, (C * x + E * y + F * z) / det])
    b = mp - (k * mi).sum(2)
    k, b = cv2.resize(box(k), (w, h)), cv2.resize(box(b), (w, h))
    q = np.clip(((k * I).sum(2) + b - 0.04) / 0.92, 0, 1)
    band = cv2.blur(((a > 0.02) & (a < 0.98)).astype(np.float32), (2 * r + 1, 2 * r + 1))
    band = np.clip(band * 8, 0, 1)
    return q * band + a * (1 - band)


def foreground(rgb: np.ndarray, a: np.ndarray) -> np.ndarray:
    """The subject's own colour where the edge is half see-through (Germer et al.'s / Forte's blur-fusion estimate, two passes), so the
    old background doesn't shine through as a halo."""
    I = rgb.astype(np.float32) / 255
    al = a[..., None].astype(np.float32)
    F, B = I, I
    for r in (max(8, max(a.shape) // 40), 3):
        k = (2 * r + 1, 2 * r + 1)
        ba, bb = cv2.blur(a, k)[..., None], cv2.blur(1 - a, k)[..., None]
        f, b = cv2.blur(F * al, k) / (ba + 1e-5), cv2.blur(B * (1 - al), k) / (bb + 1e-5)
        F = np.clip(f + al * (I - al * f - (1 - al) * b), 0, 1)
        B = np.clip(b + (1 - al) * (I - al * f - (1 - al) * b), 0, 1)
    F = np.where(al > 0.995, I, F)
    return (F * 255 + 0.5).astype(np.uint8)
