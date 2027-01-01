#!/usr/bin/env python3
"""A quick animatic without After Effects: every scene, word, highlighter and hit at its real frame, with the temp mix if it is there.
It shows timing, not looks.

  python3 tools/preview_animatic.py examples/hybrid_demo.json [--out preview/animatic.mp4] [--height 360] [--font file.ttf]"""
from __future__ import annotations
import argparse, shutil, subprocess, sys, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from spec import ROOT, clock, load  # noqa: E402

LOOK = {"vox_editorial": ("#FAF7EE", "#16140F", "#F7D534"), "painterly_action_fx": ("#0E2A33", "#FFF4D6", "#36D6E7")}


def find_font() -> str | None:
    if not shutil.which("fc-match"): return None
    return subprocess.run(["fc-match", "-f", "%{file}", "sans:bold"], capture_output=True, text=True).stdout or None


def graph(spec: dict, w: int, h: int, tmp: Path, font: str | None) -> str:
    fps, out, n = spec["fps"], [], 0
    def when(a: int, b: int) -> str: return f"enable='between(n,{a},{b - 1})'"
    def words(text: str, x: str, y: str, size: int, color: str, a: int, b: int) -> None:
        nonlocal n; f = tmp / f"{n}.txt"; n += 1; f.write_text(text, encoding="utf-8")
        out.append(f"drawtext=textfile='{f}'" + (f":fontfile='{font}'" if font else "") + f":expansion=none:fontsize={max(8, size)}:fontcolor={color.replace('#', '0x')}:x={x}:y={y}:{when(a, b)}")
    for s in spec["scenes"]:
        style = s.get("style", spec["style_profile"]); bg, ink, accent = LOOK[style]; p = spec.get("palettes", {}).get(style, {}); bg, ink, accent = p.get("background", bg), p.get("ink", ink), p.get("accent", accent); a, z = s["start_frame"], s["start_frame"] + s["duration_frames"]
        out.append(f"drawbox=0:0:iw:ih:{bg.replace('#', '0x')}:fill:{when(a, z)}")
        for e in sorted(s["elements"], key=lambda e: {"cutout": 0, "torn_paper": 0, "card": 1, "highlighter": 2}.get(e["type"], 3)):
            f, t = a + e.get("start", 0), a + e.get("end", s["duration_frames"]); x, y, ew, eh = e.get("x", .5), e.get("y", .5), e.get("w", .3), e.get("h", .2)
            if e["type"] in ("cutout", "torn_paper", "card", "highlighter"): out.append(f"drawbox={int((x - ew / 2) * w)}:{int((y - eh / 2) * h)}:{int(ew * w)}:{int(eh * h)}:{(accent if e['type'] in ('highlighter', 'card') else '#9A9A90').replace('#', '0x')}@{0.9 if e['type'] == 'highlighter' else 0.45}:fill:{when(f, t)}")
            if e["type"] in ("text", "card"):
                al = e.get("align", "center"); words(e.get("text") or e.get("symbol", ""), {"left": f"{int(x * w)}", "right": f"{int(x * w)}-tw"}.get(al, f"{int(x * w)}-tw/2"), f"{int(y * h)}-th/2", int(e.get("size", .1) * h * .8), ink, f, t)
        for q in s.get("impacts", []): out.append(f"drawbox=0:0:iw:ih:white@{0.3 + 0.6 * q.get('strength', .7):.2f}:fill:{when(a + q['frame'], a + q['frame'] + 3)}"); words(q["type"].upper().replace("_", " "), "(w-tw)/2", f"{int(h * .04)}", int(h * .05), accent, a + q["frame"], min(z, a + q["frame"] + fps))
        words(f"{s['id']}  {clock(a, fps)}", "8", f"{h - int(h * .06)}", int(h * .04), ink, a, z)
    return ",".join(out + ["format=yuv420p"])


def main() -> int:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument("spec"); a.add_argument("--out", default=str(ROOT / "preview" / "animatic.mp4")); a.add_argument("--height", type=int, default=360); a.add_argument("--font"); o = a.parse_args()
    spec, wrong = load(o.spec)
    if wrong: print("\n".join(wrong), file=sys.stderr); return 1
    if not shutil.which("ffmpeg"): print("ffmpeg isn't installed", file=sys.stderr); return 1
    h = o.height // 2 * 2; w = round(h * spec["width"] / spec["height"] / 2) * 2; out = Path(o.out); out.parent.mkdir(parents=True, exist_ok=True); mix = ROOT / "audio" / "mix.wav"; secs = spec["duration_frames"] / spec["fps"]
    with tempfile.TemporaryDirectory() as d:
        g = Path(d) / "graph.txt"; g.write_text(graph(spec, w, h, Path(d), o.font or find_font()), encoding="utf-8")
        r = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"color=black:s={w}x{h}:r={spec['fps']}:d={secs}", *(["-i", str(mix)] if mix.is_file() else []), "-filter_script:v", str(g), "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", *(["-c:a", "aac", "-b:a", "160k"] if mix.is_file() else []), "-t", str(secs), str(out)], capture_output=True, text=True)
    if r.returncode: print("ffmpeg stopped:\n" + r.stderr[-1500:], file=sys.stderr); return 1
    print(f"{out}  ({w}x{h}, {secs:g} s, {'with' if mix.is_file() else 'without'} sound)"); return 0


if __name__ == "__main__": sys.exit(main())
