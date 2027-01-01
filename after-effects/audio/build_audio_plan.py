#!/usr/bin/env python3
"""The sound of a spec: cue sheets for people (cue_sheet.csv, cue_sheet.md) and a temp mix made by FFmpeg (mixdown.sh -> mix.wav).

  python3 audio/build_audio_plan.py examples/hybrid_demo.json [--synth-placeholders] [--run] [--dry-run] [--out audio]

--synth-placeholders  makes a stand-in for every sound and line that isn't there yet, so timing can be tried. Kept apart in audio/placeholders;
                      a real file in assets/ always wins. Voice lines become a hum of the right length, never a fake voice.
--run                 also runs the mix (needs ffmpeg).
The mix: each sound at its frame and level, pans that travel, risers that open up into the hit, the bed ducked under the voice, one loudness."""
from __future__ import annotations
import argparse, array, csv, io, math, random, shlex, shutil, subprocess, sys, wave
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
from spec import ROOT, asset, clock, load, sound_of  # noqa: E402

RATE = 48000
LENGTH = {"whoosh_fast": .45, "paper_tear": .5, "marker_pop": .14, "glass_shatter": 1.2, "ice_crack": .7, "sub_impact": 1.1, "chain_rattle": .9, "riser_whoosh": 1.0, "ui_click": .05}


# ---------------------------------------------------------------- stand-ins, the same on every run
def synth(tag: str, seconds: float) -> list[float]:
    """A plain stand-in for a tag: noise and sines, no recording."""
    r, n = random.Random(tag), int(seconds * RATE); out = [0.0] * n; low = 0.0; tau = 2 * math.pi
    hits = {"chain_rattle": 14, "glass_shatter": 26, "ice_crack": 7, "paper_tear": 40}.get(tag, 0)
    grains = sorted((r.random() ** 1.6 * seconds * .8, 900 + r.random() * 5200, .3 + .7 * r.random()) for _ in range(hits))
    for i in range(n):
        t = i / RATE; u = t / seconds; noise = r.uniform(-1, 1); v = 0.0
        if tag in ("whoosh_fast", "riser_whoosh"):
            rise = math.sin(math.pi * u) ** 2 if tag == "whoosh_fast" else u ** 2.2 * min(1, (1 - u) * 40)
            low += (.02 + .3 * (rise if tag == "whoosh_fast" else u)) * (noise - low); v = low * rise * 1.6
        elif tag == "sub_impact": v = math.sin(tau * (34 * t + 9 * (1 - math.exp(-14 * t)))) * math.exp(-4 * t) + noise * .5 * math.exp(-60 * t)
        elif tag == "marker_pop": v = math.sin(tau * (520 * t + 900 * t * t)) * math.exp(-34 * t)
        elif tag == "ui_click": v = (noise * .5 + math.sin(tau * 2100 * t)) * math.exp(-160 * t)
        elif tag == "voice": low += .03 * (noise - low); v = (math.sin(tau * 150 * t) * .5 + math.sin(tau * 300 * t) * .25 + low) * (.55 + .45 * math.sin(tau * 3.6 * t)) * min(1, t * 20, (seconds - t) * 20) * .5
        out[i] = v
    for at, f, much in grains:
        a = int(at * RATE); fade = {"paper_tear": 220, "chain_rattle": 45, "ice_crack": 60}.get(tag, 28)
        for i in range(a, min(n, a + int(RATE * .18))):
            t = (i - a) / RATE; wave_ = r.uniform(-1, 1) if tag == "paper_tear" else math.sin(tau * f * t) * .6 + math.sin(tau * f * 2.76 * t) * .3
            out[i] += wave_ * much * .5 * math.exp(-fade * t)
    top = max(1e-6, max(abs(v) for v in out)); return [v / top * .8 for v in out]


def write_wav(path: Path, samples: list[float]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True); pcm = array.array("h", (int(max(-1, min(1, v)) * 32767) for v in samples))
    if sys.byteorder == "big": pcm.byteswap()
    with wave.open(str(path), "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(pcm.tobytes())


# ---------------------------------------------------------------- the cues, one list in time
def cues(spec: dict, root: Path, stand_ins: Path | None) -> list[dict]:
    """Every sound in the order it is heard; `path` is None when there is nothing to play."""
    fps, out = spec["fps"], []; hits = [s["start_frame"] + q["frame"] for s in spec["scenes"] for q in s.get("impacts", [])] + [c["frame"] for c in spec["sfx_cues"] if c["tag"] == "sub_impact"]
    for c in spec["sfx_cues"]:
        p, made = sound_of(c, "sfx", root), False
        if p is None and stand_ins:
            p, made = stand_ins / f"{c['tag']}.wav", True
            if not p.is_file(): write_wav(p, synth(c["tag"], LENGTH[c["tag"]]))
        out.append({"kind": "SFX", "id": c["id"], "frame": c["frame"], "name": c["tag"], "text": "", "gain": c.get("gain_db", 0), "pan": c.get("pan", 0), "pan_to": c.get("pan_to", c.get("pan", 0)), "path": p, "made": made, "want": c.get("file") or f"assets/sfx/{c['tag']}.wav", "opens": c["tag"] == "riser_whoosh" and any(0 < h - c["frame"] <= 2 * fps for h in hits)})
    for c in spec["vo_cues"]:
        p, made = sound_of(c, "vo", root), False
        if p is None and stand_ins:
            p, made = stand_ins / f"vo_{c['id']}_{c['duration_frames']}f.wav", True
            if not p.is_file(): write_wav(p, synth("voice", c["duration_frames"] / fps))
        out.append({"kind": "VO", "id": c["id"], "frame": c["frame"], "name": c.get("speaker", "voice"), "text": c["text"], "gain": c.get("gain_db", 0), "pan": 0, "pan_to": 0, "path": p, "made": made, "want": c.get("file") or f"assets/vo/{c['id']}.wav", "opens": False})
    return sorted(out, key=lambda c: (c["frame"], c["kind"]))


def sheets(spec: dict, rows: list[dict]) -> tuple[str, str]:
    """The cue sheet as CSV and as Markdown."""
    fps = spec["fps"]; buf = io.StringIO(); w = csv.writer(buf, lineterminator="\n"); w.writerow(["timecode", "frame", "seconds", "kind", "id", "sound", "words", "gain_db", "pan", "pan_to", "file", "state"])
    md = [f"# Cue sheet · {spec['title']}", "", f"{fps} fps · {clock(spec['duration_frames'], fps)} · {sum(r['kind'] == 'SFX' for r in rows)} sounds · {sum(r['kind'] == 'VO' for r in rows)} lines", "", "| Time | Kind | Sound | Words | Level | File |", "|---|---|---|---|---|---|"]
    for r in rows:
        state = "stand-in" if r["made"] else "ready" if r["path"] else "missing"
        w.writerow([clock(r["frame"], fps), r["frame"], f"{r['frame'] / fps:.3f}", r["kind"], r["id"], r["name"], r["text"], r["gain"], r["pan"], r["pan_to"], r["want"], state])
        pan = "" if not (r["pan"] or r["pan_to"]) else f", pan {r['pan']:g}" + (f" → {r['pan_to']:g}" if r["pan_to"] != r["pan"] else "")
        md.append(f"| {clock(r['frame'], fps)} | {r['kind']} | {r['name']} | {r['text'].replace('|', '/')} | {r['gain']:g} dB{pan} | `{r['want']}` ({state}) |")
    return buf.getvalue(), "\n".join(md) + "\n"


def mix(spec: dict, rows: list[dict], out: Path, root: Path) -> list[str]:
    """The FFmpeg command as a list of arguments (never a string for a shell)."""
    fps, seconds = spec["fps"], spec["duration_frames"] / spec["fps"]; cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y"]; graph: list[str] = []; bed: list[str] = []; voice: list[str] = []
    music = spec.get("music"); track = asset(music["file"], root) if music else None
    if track and track.is_file():
        cmd += ["-stream_loop", "-1", "-i", str(track)]; graph.append(f"[0:a]aformat=sample_rates={RATE}:channel_layouts=stereo,atrim=0:{seconds:.4f},volume={music.get('gain_db', -14)}dB,afade=t=out:st={max(0, seconds - 1.5):.3f}:d=1.5[m]"); bed.append("[m]")
    for r in rows:
        if r["path"] is None: continue
        i = cmd.count("-i"); cmd += ["-i", str(r["path"])]; name = f"s{i}"; chain = f"[{i}:a]aformat=sample_rates={RATE}:channel_layouts=stereo"
        if r["opens"]:   # a riser begins dull and opens into the hit
            n = LENGTH["riser_whoosh"]; graph += [f"{chain},asplit=2[{name}a][{name}b]", f"[{name}a]lowpass=f=420,volume='max(0,1-t/{n})':eval=frame[{name}l]", f"[{name}b]volume='min(1,t/{n})':eval=frame[{name}h]"]; chain = f"[{name}l][{name}h]amix=inputs=2:normalize=0"
        if r["pan"] or r["pan_to"]:   # equal power, travelling for half a second
            p = f"clip({r['pan']}+({r['pan_to']}-({r['pan']}))*min(1\\,t/0.5)\\,-1\\,1)"; chain += f",pan=mono|c0=0.5*c0+0.5*c1,aeval='val(0)*cos(({p}+1)*PI/4)*1.414|val(0)*sin(({p}+1)*PI/4)*1.414':c=stereo"
        graph.append(f"{chain},volume={r['gain']}dB,adelay={round(r['frame'] * 1000 / fps)}:all=1[{name}]"); (voice if r["kind"] == "VO" else bed).append(f"[{name}]")
    silent = f"anullsrc=r={RATE}:cl=stereo,atrim=0:{seconds:.4f}"
    for which, label in ((bed, "bed"), (voice, "vox")): graph += [f"{silent}[{label}0]", f"[{label}0]{''.join(which)}amix=inputs={len(which) + 1}:normalize=0:duration=first[{label}]"]
    lufs = spec.get("settings", {}).get("loudness_lufs", -14)
    graph += ["[vox]asplit=2[vox1][vox2]", "[bed][vox1]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=280[under]", f"[under][vox2]amix=inputs=2:normalize=0,alimiter=limit=0.95,loudnorm=I={lufs}:TP=-1:LRA=11,aresample={RATE},atrim=0:{seconds:.4f}[out]"]
    return cmd + ["-filter_complex", ";".join(graph), "-map", "[out]", "-c:a", "pcm_s16le", str(out)]


def loud(path: Path) -> float:
    """Loudness as EBU R128 measures it."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(r.rsplit("I:", 1)[1].split("LUFS")[0])


def level(path: Path, want: float) -> float:
    """One pass of loudnorm lands near; this takes the finished mix the rest of the way."""
    for _ in range(3):
        now = loud(path)
        if abs(now - want) < 0.5 or now < -60: return now
        part = path.with_name("part.wav"); subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(path), "-af", f"volume={want - now:.2f}dB,alimiter=limit=0.89:level=false", "-c:a", "pcm_s16le", str(part)], check=True); part.replace(path)
    return loud(path)


def main() -> int:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument("spec"); a.add_argument("--synth-placeholders", action="store_true"); a.add_argument("--run", action="store_true"); a.add_argument("--dry-run", action="store_true"); a.add_argument("--out", default=str(ROOT / "audio")); o = a.parse_args()
    spec, wrong = load(o.spec)
    if wrong: print("The spec has to be put right first (tools/validate_spec.py):\n  - " + "\n  - ".join(wrong[:20]), file=sys.stderr); return 1
    out = Path(o.out); rows = cues(spec, ROOT, out / "placeholders" if o.synth_placeholders and not o.dry_run else None); table, md = sheets(spec, rows); gone = [r for r in rows if r["path"] is None]
    if o.dry_run: print(md); print(f"{len(gone)} of {len(rows)} sounds have no file yet. Nothing was written."); return 0
    out.mkdir(parents=True, exist_ok=True); (out / "cue_sheet.csv").write_text(table, encoding="utf-8"); (out / "cue_sheet.md").write_text(md, encoding="utf-8")
    cmd = mix(spec, rows, out / "mix.wav", ROOT); script = out / "mixdown.sh"; script.write_text("#!/bin/sh\n# Made by build_audio_plan.py: run it again after the spec changes.\nset -e\n" + shlex.join(cmd) + "\n", encoding="utf-8"); script.chmod(0o755)
    print(f"{out / 'cue_sheet.csv'}\n{out / 'cue_sheet.md'}\n{script}"); print(f"{len(rows) - len(gone)} sounds in the mix" + (f", {len(gone)} without a file are left out (try --synth-placeholders)" if gone else ""))
    if o.run:
        if not shutil.which("ffmpeg"): print("ffmpeg isn't installed: the mix wasn't made", file=sys.stderr); return 1
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode: print("ffmpeg stopped:\n" + r.stderr[-1500:], file=sys.stderr); return 1
        print(f"{out / 'mix.wav'} · {level(out / 'mix.wav', spec.get('settings', {}).get('loudness_lufs', -14)):.1f} LUFS")
    return 0


if __name__ == "__main__": sys.exit(main())
