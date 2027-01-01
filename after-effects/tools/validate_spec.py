#!/usr/bin/env python3
"""Pre-flight check of a project spec: its shape, times that collide, files that aren't there, and the pacing rules. Changes nothing.

  python3 tools/validate_spec.py examples/hybrid_demo.json [--dry-run] [--strict] [--json]

--dry-run also lists what After Effects would build. --strict counts missing files and warnings as errors. Exit code 0: go, 1: stop."""
from __future__ import annotations
import argparse, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from spec import ROOT, asset, clock, load, sound_of  # noqa: E402

NEEDS = {"text": ["text"], "arrow": ["points"], "slash_arc": ["points"], "card": ["symbol"]}
HARD = {"sub_impact", "glass_shatter", "ice_crack"}


def twice(ids: list[str]) -> list[str]: return sorted({i for i in ids if ids.count(i) > 1})


def check(spec: dict, root: Path = ROOT) -> dict[str, list[str]]:
    """What must be put right (errors), what is worth a look (warnings) and files that aren't there (missing)."""
    bad: list[str] = []; look: list[str] = []; gone: list[str] = []
    fps, total, scenes = spec["fps"], spec["duration_frames"], sorted(spec["scenes"], key=lambda s: s["start_frame"])
    bad += [f"the scene id \"{i}\" is used twice" for i in twice([s["id"] for s in scenes])]
    for kind in ("sfx_cues", "vo_cues"): bad += [f"{kind}: the id \"{i}\" is used twice" for i in twice([c["id"] for c in spec[kind]])]
    # scenes follow each other on the master
    if scenes[0]["start_frame"] > 0: look.append(f"the film begins empty: nothing before {clock(scenes[0]['start_frame'], fps)}")
    for a, b in zip(scenes, scenes[1:]):
        end = a["start_frame"] + a["duration_frames"]
        if b["start_frame"] < end: bad.append(f"scenes {a['id']} and {b['id']} overlap by {end - b['start_frame']} frames")
        if b["start_frame"] > end: look.append(f"{b['start_frame'] - end} empty frames between {a['id']} and {b['id']}")
    voices = {v["id"]: v for v in spec["vo_cues"]}; news = [0]
    for s in scenes:
        n, at = s["duration_frames"], f"scene {s['id']}"
        if s["start_frame"] + n > total: bad.append(f"{at} ends after the film ({s['start_frame'] + n} of {total} frames)")
        bad += [f"{at}: the element id \"{i}\" is used twice" for i in twice([e["id"] for e in s["elements"]])]
        news.append(s["start_frame"])
        for e in s["elements"]:
            a, z, here = e.get("start", 0), e.get("end", n), f"{at} · {e['id']}"
            news.append(s["start_frame"] + a)
            if a >= n: bad.append(f"{here} starts at frame {a}, the scene has {n}")
            if z <= a: bad.append(f"{here} ends (frame {z}) before it starts (frame {a})")
            elif z > n: bad.append(f"{here} ends at frame {z}, the scene has {n}")
            bad += [f"{here}: a {e['type']} needs \"{k}\"" for k in NEEDS.get(e["type"], []) if k not in e]
            if e.get("asset"):
                p = asset(e["asset"], root)
                if p is None: bad.append(f"{here}: {e['asset']} leads out of assets/")
                elif not p.is_file(): gone.append(f"{e['asset']} ({here})")
            if e["type"] == "text" and "text" in e:
                need = (0.35 + len(e["text"].split()) / 3.4) * fps
                if min(z, n) - a < need: look.append(f"{here}: \"{e['text']}\" is seen {(min(z, n) - a) / fps:.1f} s and needs about {need / fps:.1f} s")
            if e.get("vo"):
                v = voices.get(e["vo"])
                if v is None: bad.append(f"{here}: there is no voice line \"{e['vo']}\"")
                elif abs(v["frame"] - s["start_frame"] - a) > fps // 3: look.append(f"{here} and its line {v['id']} are {abs(v['frame'] - s['start_frame'] - a)} frames apart")
        for q in s.get("impacts", []):
            news.append(s["start_frame"] + q["frame"])
            if q["frame"] + q.get("freeze_frames", 0) >= n: bad.append(f"{at} · impact {q['id']} (with its freeze) runs past the scene")
            f = s["start_frame"] + q["frame"]
            if q.get("strength", 0.7) >= 0.8 and not any(c["tag"] in HARD and abs(c["frame"] - f) <= 2 for c in spec["sfx_cues"]): look.append(f"{at} · impact {q['id']} isn't heard: no hit within 2 frames of {f}")
        cam = s.get("camera", {})
        if cam.get("frames", 0) >= n: bad.append(f"{at}: the camera's move is as long as the scene")
    for kind, name in (("sfx_cues", "sfx"), ("vo_cues", "vo")):
        for c in spec[kind]:
            if c["frame"] >= total: bad.append(f"{kind} {c['id']} is after the end of the film")
            if c.get("file") and asset(c["file"], root) is None: bad.append(f"{kind} {c['id']}: {c['file']} leads out of assets/")
            elif sound_of(c, name, root) is None: gone.append((c.get("file") or f"assets/{name}/{c['tag'] if name == 'sfx' else c['id']}.wav") + f" ({name} {c['id']})")
    lines = sorted(spec["vo_cues"], key=lambda v: v["frame"])
    for a, b in zip(lines, lines[1:]):
        if a["frame"] + a["duration_frames"] > b["frame"]: bad.append(f"the voice lines {a['id']} and {b['id']} talk over each other")
    for v in lines:
        if v["frame"] + v["duration_frames"] > total: bad.append(f"the voice line {v['id']} is cut off by the end")
    if spec.get("music") and not ((p := asset(spec["music"]["file"], root)) and p.is_file()): gone.append(f"{spec['music']['file']} (music)")
    # pacing: a hook in three seconds, something new every seven at most
    first = min((s["start_frame"] + e.get("start", 0) for s in scenes for e in s["elements"] if e["type"] == "text"), default=None)
    if first is None or first > 3 * fps: look.append("nothing is said in the first three seconds: the hook is missing")
    news = sorted({*news, total})
    for a, b in zip(news, news[1:]):
        if b - a > 7 * fps: look.append(f"nothing new for {(b - a) / fps:.1f} s from {clock(a, fps)}")
    return {"errors": bad, "warnings": look, "missing": sorted(set(gone))}


def plan(spec: dict) -> list[str]:
    """What the build makes, comp by comp."""
    out = [f"{spec['id']}_MASTER · {spec['width']}x{spec['height']} · {spec['fps']} fps · {clock(spec['duration_frames'], spec['fps'])}"]
    for s in spec["scenes"]:
        kinds: dict[str, int] = {}
        for e in s["elements"]: kinds[e["type"]] = kinds.get(e["type"], 0) + 1
        out.append(f"  {clock(s['start_frame'], spec['fps'])}  {spec['id']}_{s['id']} · {s.get('style', spec['style_profile'])} · {s.get('camera', {}).get('move', 'static')} · " + ", ".join(f"{n} {k}" for k, n in kinds.items()) + "".join(f" · {q['type']} at {q['frame']}" for q in s.get("impacts", [])))
    return out + [f"  markers: {len(spec['sfx_cues'])} sounds, {len(spec['vo_cues'])} voice lines, {sum(len(s.get('impacts', [])) for s in spec['scenes'])} impacts"]


def main() -> int:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("spec"); a.add_argument("--dry-run", action="store_true"); a.add_argument("--strict", action="store_true"); a.add_argument("--json", action="store_true"); o = a.parse_args()
    spec, wrong = load(o.spec)
    r = {"errors": wrong, "warnings": [], "missing": []} if wrong else check(spec)
    ok = not r["errors"] and not (o.strict and (r["warnings"] or r["missing"]))
    if o.json: print(json.dumps({"ok": ok, **r}, ensure_ascii=False, indent=2)); return 0 if ok else 1
    if o.dry_run and not wrong: print("WOULD BUILD\n" + "\n".join(plan(spec)) + "\n")
    for k, title in (("errors", "ERRORS"), ("warnings", "WORTH A LOOK"), ("missing", "FILES THAT AREN'T THERE (the build goes on with placeholders)")):
        if r[k]: print(f"{title} ({len(r[k])})\n" + "\n".join("  - " + x for x in r[k]) + "\n")
    print("PRE-FLIGHT: " + ("GO" if ok else "STOP")); return 0 if ok else 1


if __name__ == "__main__": sys.exit(main())
