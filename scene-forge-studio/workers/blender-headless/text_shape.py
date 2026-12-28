"""Words → outlines. Blender's own text object places one glyph per character, so Arabic came out as separate letters in the wrong
order. HarfBuzz shapes each line here (joined letters, ligatures, kerning, any script), and Skia merges the overlapping glyphs of a
line into one clean outline that Blender can fill, extrude and bevel."""
from __future__ import annotations

import os
import unicodedata
from functools import lru_cache
from pathlib import Path

import pathops
import uharfbuzz as hb
from fontTools.pens.basePen import BasePen
from fontTools.pens.transformPen import TransformPen

# The worker's own fonts, tried in turn for the letters a font doesn't have. SCENE_FONTS (":"-separated files) comes first.
FALLBACK = [
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf", "/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf", "/usr/share/fonts/truetype/noto/NotoKufiArabic-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
]


def fonts(own: Path | None) -> list[str]:
    out = [str(own)] if own else []
    out += [f for f in os.environ.get("SCENE_FONTS", "").split(":") if f] + FALLBACK
    return [f for f in dict.fromkeys(out) if Path(f).is_file()]


@lru_cache(maxsize=32)
def _font(path: str) -> tuple[hb.Font, int]:
    face = hb.Face(hb.Blob.from_file_path(path))
    return hb.Font(face), face.upem


def runs(line: str) -> list[tuple[str, bool]]:
    """The line's pieces in the order they are seen, left to right, each with its direction (a short form of Unicode's bidi rules:
    numbers read left to right inside Arabic, spaces and marks between two pieces of one direction go with them)."""
    kinds = []
    for c in line:
        b = unicodedata.bidirectional(c)
        kinds.append("R" if b in ("R", "AL") else "L" if b == "L" else "N" if b in ("EN", "AN") else "M" if b == "NSM" else "-")
    base = next((k for k in kinds if k in "RL"), "L")
    for i, k in enumerate(kinds):   # a combining mark goes with its letter
        if k == "M":
            kinds[i] = kinds[i - 1] if i else base
    # a separator inside a number (3.5, 1,000, 10:30) belongs to it
    for i in range(1, len(line) - 1):
        if kinds[i] == "-" and line[i] in ".,:/%" and kinds[i - 1] == kinds[i + 1] == "N":
            kinds[i] = "N"
    last = base
    level = []
    for k in kinds:                 # numbers are left to right; after Arabic they are a piece of their own, after Latin they go with it
        if k in "RL":
            last = k
        level.append("L" if k == "N" and last == "L" else k)
    i = 0
    while i < len(level):           # neutrals: between two equal directions theirs, else the line's
        if level[i] != "-":
            i += 1
            continue
        j = i
        while j < len(level) and level[j] == "-":
            j += 1
        a = level[i - 1] if i else base
        b = level[j] if j < len(level) else base
        a, b = ("R" if a == "N" else a), ("R" if b == "N" else b)
        level[i:j] = [a if a == b else base] * (j - i)
        i = j
    out: list[list] = []
    for c, k in zip(line, level):
        if out and out[-1][1] == k:
            out[-1][0] += c
        else:
            out.append([c, k])
    if base == "R":
        out.reverse()
    else:                           # an Arabic phrase with its numbers inside a Latin line is turned as a whole
        i = 0
        while i < len(out):
            if out[i][1] == "L":
                i += 1
                continue
            j = i
            while j < len(out) and out[j][1] != "L":
                j += 1
            out[i:j] = reversed(out[i:j])
            i = j
    return [(t, k == "R") for t, k in out]


class _Splines(BasePen):
    """Closed cubic splines: [[(point, left handle, right handle), …], …]"""

    def __init__(self):
        super().__init__(None)
        self.out: list[list[list[tuple[float, float]]]] = []

    def _moveTo(self, p):
        self.out.append([[p, p, p]])

    def _lineTo(self, p):
        a = self.out[-1][-1]
        a[2] = _mix(a[0], p, 1 / 3)
        self.out[-1].append([p, _mix(a[0], p, 2 / 3), p])

    def _curveToOne(self, c1, c2, p):
        self.out[-1][-1][2] = c1
        self.out[-1].append([p, c2, p])

    def _closePath(self):
        s = self.out[-1]
        if len(s) > 1 and max(abs(s[0][0][0] - s[-1][0][0]), abs(s[0][0][1] - s[-1][0][1])) < 1e-6:
            s[0][1] = s.pop()[1]
        elif len(s) > 1:
            a, b = s[-1], s[0]
            a[2], b[1] = _mix(a[0], b[0], 1 / 3), _mix(a[0], b[0], 2 / 3)

    _endPath = _closePath


def _mix(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def outline(value: str, size: float, own: Path | None = None) -> tuple[list, list[str]]:
    """The text's splines, each line centred, the whole block centred on 0,0 — and what to tell the caller (letters no font has)."""
    have, notes, missing = fonts(own), [], set()
    if not have:
        raise RuntimeError("no font is installed for text (set SCENE_FONTS or give the text a font)")
    pen = _Splines()
    for n, line in enumerate(value.replace("\r", "").split("\n")):
        path, x = pathops.Path(), 0.0
        for text, rtl in runs(line):
            best = None
            for f in have:
                font, upem = _font(f)
                buf = hb.Buffer()
                buf.add_str(text)
                buf.guess_segment_properties()
                buf.direction = "rtl" if rtl else "ltr"
                hb.shape(font, buf)
                lost = sum(1 for g in buf.glyph_infos if g.codepoint == 0)
                if best is None or lost < best[0]:
                    best = (lost, font, upem, buf)
                if not lost:
                    break
            lost, font, upem, buf = best
            if lost:
                missing.add(text.strip())
            k = size / upem
            for g, p in zip(buf.glyph_infos, buf.glyph_positions):
                font.draw_glyph_with_pen(g.codepoint, TransformPen(path.getPen(), (k, 0, 0, k, x + p.x_offset * k, p.y_offset * k)))
                x += p.x_advance * k
        path.simplify(fix_winding=True, keep_starting_points=False)
        path.draw(TransformPen(pen, (1, 0, 0, 1, -x / 2, -n * 1.25 * size)))
    pts = [q for s in pen.out for q in s]
    if pts:
        ys = [p[0][1] for p in pts]
        dy = (min(ys) + max(ys)) / 2
        for q in pts:
            q[:] = [(a, b - dy) for a, b in q]
    if missing:
        notes.append("no font here has every letter of: " + ", ".join(sorted(missing))[:200])
    return [s for s in pen.out if len(s) > 1], notes
