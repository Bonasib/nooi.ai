#!/usr/bin/env python3
"""python3 after-effects/tests/test_kit.py — the whole kit without After Effects: the spec, the build against a stand-in, the expressions, the sound."""
import csv, json, os, shutil, subprocess, sys, tempfile, wave
from pathlib import Path
KIT = Path(__file__).resolve().parent.parent; sys.path[:0] = [str(KIT / "tools"), str(KIT / "audio")]
from spec import load  # noqa: E402
from validate_spec import check  # noqa: E402
DEMO = KIT / "examples" / "hybrid_demo.json"; fails = []
def ok(c, what, more=""):
    print(("  ok   " if c else "  FAIL ") + what + ("" if c else f"  {str(more)[:400]}")); fails.extend([] if c else [what])
def run(*a, **k): return subprocess.run([str(x) for x in a], capture_output=True, text=True, **k)
def ae(spec, modes, **env): r = run("node", KIT / "tests/ae_mock.cjs", spec, json.dumps(modes), env={**os.environ, **env}); return json.loads(r.stdout) if r.returncode == 0 else r.stderr

spec, wrong = load(DEMO); ok(not wrong, "the demo fits the schema", wrong); r = check(spec); ok(not r["errors"] and not r["warnings"], "and has nothing to put right", r)
ok({s.get("style", spec["style_profile"]) for s in spec["scenes"]} == {"vox_editorial", "painterly_action_fx"}, "it uses both styles"); ok(len({c["tag"] for c in spec["sfx_cues"]}) == 9, "and all nine sounds")
def broken(change):
    s = json.loads(DEMO.read_text()); change(s)
    with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
        f.write(json.dumps(s)); f.flush(); s2, w = load(f.name); return w or check(s2)["errors"]
for what, change, word in [("scenes that overlap", lambda s: s["scenes"][1].update(start_frame=60), "overlap"), ("a path out of the folder", lambda s: s["scenes"][0]["elements"][4].update(asset="assets/../../secret.png"), "out of assets"), ("an absolute path", lambda s: s["scenes"][0]["elements"][4].update(asset="/etc/passwd"), "doesn't fit"), ("an unknown sound", lambda s: s["sfx_cues"][0].update(tag="boom"), "isn't one of"), ("a voice line nobody has", lambda s: s["scenes"][2]["elements"][3].update(vo="nobody"), "no voice line"), ("voices over each other", lambda s: s["vo_cues"][1].update(frame=500, duration_frames=40), "talk over"), ("an element after its scene", lambda s: s["scenes"][0]["elements"][0].update(start=95), "the scene has"), ("an impact past the scene", lambda s: s["scenes"][2]["impacts"][1].update(frame=164), "runs past"), ("a word that isn't known", lambda s: s.update(colour="red"), "isn't known")]:
    w = broken(change); ok(any(word in x for x in w), "stopped: " + what, w)
v = run(sys.executable, KIT / "tools/validate_spec.py", DEMO, "--dry-run"); ok(v.returncode == 0 and "WOULD BUILD" in v.stdout and "GO" in v.stdout, "the dry run says what would be built"); ok(run(sys.executable, KIT / "tools/validate_spec.py", DEMO, "--strict").returncode == 1, "--strict stops at missing files")

ok(run("node", KIT / "tests/es3.cjs", env={**os.environ, "NODE_PATH": str(KIT.parent / "node_modules")}).returncode == 0, "the build script is plain ExtendScript, without its two traps")
a = ae(DEMO, ["dry", "update", "mine", "update", "update", "version", "version"]); ok(isinstance(a, list) and all(x["report"]["ok"] and x["undo"] == 0 for x in a), "it builds", a if isinstance(a, str) else [x["report"]["text"] for x in a if not x["report"]["ok"]])
if isinstance(a, list):
    dry, one, two, three, v1, v2 = a; ok(not dry["state"]["items"] and len(dry["report"]["missing"]) == 16, "the dry run touches nothing and lists what is missing", dry["report"]["missing"])
    strip = lambda s: {c: [l for l in L if l["name"] != "MINE"] for c, L in s["layers"].items()}
    ok(one["state"]["items"] == two["state"]["items"] == three["state"]["items"], "run again: the same items, nothing twice"); ok(strip(one["state"]) == strip(two["state"]) == strip(three["state"]), "the same layers, keys and expressions")
    M = "hybrid_demo_MASTER"; ok(any(l["name"] == "MINE" for l in three["state"]["layers"][M]) and ["my marker"] == [m[1] for m in three["state"]["markers"][M] if m[1] == "my marker"], "what was added by hand stays")
    ok([c for c in v2["state"]["layers"] if c.startswith(M)] == [M, M + "_v001", M + "_v002"], "a version is new and the old one stays", list(v2["state"]["layers"]))
    L = {l["name"]: l for l in one["state"]["layers"][M]}; marks = one["state"]["markers"][M]; ok(sum(m[1].startswith("SFX") for m in marks) == 16 and sum(m[1].startswith("VO") for m in marks) == 4 and sum(m[1].startswith("IMPACT") for m in marks) == 4, "every cue and impact is a marker", len(marks)); ok(all(abs(next(m[0] for m in marks if m[1] == "SFX " + c["tag"] and abs(m[0] - c["frame"]) < 1) - c["frame"]) <= .5 for c in spec["sfx_cues"]), "on its frame")
    ok(L["SCENE drop"]["parent"] == "CAM drop" and any("IMPACT" in e for e in L["CAM drop"]["expr"]), "a camera null shakes at impacts"); hold = L["SCENE drop"]["remap"]; ok(any(abs(q["v"] - p["v"]) < 1e-6 and round((q["t"] - p["t"]) * 30) == 3 for p, q in zip(hold, hold[1:])), "the picture freezes for three frames at the axe", hold); ok(all(q["v"] >= p["v"] for p, q in zip(hold, hold[1:])), "and never runs backwards"); ok(round(L["SCENE hook"]["out"] * 30) == 99, "a scene is still seen while the next one whips in")
    C = {l["name"]: l for l in one["state"]["layers"]["hybrid_demo_card"]}; ok(C["photo (placeholder)"]["matte"] == "photo matte", "a cutout is seen through torn paper"); ok(any("posterizeTime(12)" in e for e in C["sheet"]["expr"]), "paper moves on twelves")
x = ae(DEMO, ["update"], LACKS="ADBE VR Chromatic Aberrations,ADBE Tile", FONTS="Oswald-Bold"); ok(isinstance(x, list) and x[0]["report"]["ok"] and any("Chromatic" in n for n in x[0]["report"]["notes"]) and any("PlayfairDisplay" in n for n in x[0]["report"]["notes"]), "a missing effect or font is reported, not fatal", x); x = ae(DEMO, ["update"], AE="22.6"); ok(x[0]["report"]["ok"] is False and "2023" in x[0]["report"]["text"], "an older After Effects is told so")
with tempfile.TemporaryDirectory() as d:   # a copy of the kit with real files in it
    K = Path(d) / "kit"; shutil.copytree(KIT, K, ignore=shutil.ignore_patterns("*.wav", "placeholders", "preview")); (K / "assets/images/hero.png").write_bytes(b"x"); s = json.loads(DEMO.read_text()); s["scenes"][0]["elements"][0]["type"] = "nothing"; (K / "bad.json").write_text(json.dumps(s)); (K / "broken.json").write_text('{"a": 1,}')
    b = run(sys.executable, K / "audio/build_audio_plan.py", K / "examples/hybrid_demo.json", "--synth-placeholders", "--run"); ok(b.returncode == 0, "the sound is mixed", b.stderr); shutil.copy(K / "audio/placeholders/whoosh_fast.wav", K / "assets/sfx/whoosh_fast.wav"); (K / "tests").mkdir(exist_ok=True)
    def ae2(f): r = run("node", K / "tests/ae_mock.cjs", K / f, '["update","update"]'); return json.loads(r.stdout) if not r.returncode else r.stderr
    y = ae2("examples/hybrid_demo.json"); ok(isinstance(y, list) and y[1]["report"]["ok"] and y[0]["state"]["items"] == y[1]["state"]["items"] and any(l["name"] == "SFX s3 whoosh_fast" and "ADBE Aud Stereo Mixer" in l["fx"] for l in y[1]["state"]["layers"]["hybrid_demo_MASTER"]), "files that are there are brought in once, with their pan", y if isinstance(y, str) else ""); ok("no element type" in ae2("bad.json")[0]["report"]["text"] and "line 1" in ae2("broken.json")[0]["report"]["text"], "a wrong spec is refused in words")
    rows = list(csv.DictReader((K / "audio/cue_sheet.csv").open())); ok(len(rows) == 20 and rows[0]["timecode"] == "00:00:00:12" and [int(q["frame"]) for q in rows] == sorted(int(q["frame"]) for q in rows), "the cue sheet has all of them in order")
    w = wave.open(str(K / "audio/mix.wav")); n = w.getnframes(); import array; pcm = array.array("h", w.readframes(n)); ok(abs(n / w.getframerate() - 30) < .05, "the mix is as long as the film", n)
    def rms(a, b, ch): q = pcm[int(a * 48000) * 2 + ch:int(b * 48000) * 2:2]; return (sum(v * v for v in q) / max(1, len(q))) ** .5
    ok(rms(2.88, 3.02, 1) > 1.3 * rms(2.88, 3.02, 0) and rms(3.17, 3.3, 0) > 1.15 * rms(3.17, 3.3, 1), "the whip-pan's whoosh travels from right to left", [rms(2.88, 3.02, 0), rms(2.88, 3.02, 1), rms(3.17, 3.3, 0), rms(3.17, 3.3, 1)]); ok(rms(10.03, 10.2, 0) > 6 * rms(9.7, 9.95, 0), "the axe is heard on its frame"); ok("LUFS" in b.stdout and abs(float(b.stdout.split("·")[-1].split()[0]) + 14) < 1, "at the loudness that was asked for", b.stdout)
    sh = (K / "audio/mixdown.sh").read_text(); ok("sidechaincompress" in sh and "lowpass" in sh and "loudnorm" in sh, "the script ducks, opens the riser and levels"); p = run(sys.executable, K / "tools/preview_animatic.py", K / "examples/hybrid_demo.json", "--height", "180"); ok(p.returncode == 0 and "with sound" in p.stdout, "the animatic is made without After Effects", p.stderr)
e = run("node", "-e", r'''
const fs=require("fs"),vm=require("vm"),s=fs.readFileSync(process.argv[1],"utf8"),X={};for(const m of s.matchAll(/\/\/ @expr (\w+)\n([\s\S]*?)\n\/\/ @end/g))X[m[1]]=m[2];
const keys=(t)=>{const m=[[1,"IMPACT a",{strength:"1"}],[2,"SFX ui_click",{}]];return{numKeys:m.length,key:(i)=>({time:m[i-1][0],comment:m[i-1][1],parameters:m[i-1][2]})}};
const env=(o)=>Object.assign({Math,parseFloat,isNaN,time:0,value:0,inPoint:0,index:1,numKeys:0,thisComp:{width:1920,height:1080,frameDuration:1/30,marker:keys(),layer:()=>({transform:{position:Object.assign([1000,540],{velocity:[3000,0]})}})},transform:{position:{velocity:[3000,0]}},posterizeTime(){},seedRandom(){},noise:()=>.5},o);
const run=(n,o)=>vm.runInNewContext(X[n],env(o));const bad=[];const ok=(c,w)=>c||bad.push(w);
ok(run("elastic_in",{value:[100,100],time:0})[1]===0,"elastic begins at nothing");ok(Math.abs(run("elastic_in",{value:[100,100],time:3})[0]-100)<.01,"elastic settles");ok([...Array(60)].some((_,i)=>run("elastic_in",{value:[100,100],time:i/60})[0]>103),"elastic goes past");
const k={numKeys:1,key:()=>({time:1,index:1}),nearestKey:()=>({index:1}),velocityAtTime:()=>200,value:50};ok(run("overshoot",{...k,time:.5})===50,"overshoot waits for its key");ok(Math.abs(run("overshoot",{...k,time:1.1})-50)>3,"overshoot");ok(Math.abs(run("overshoot",{...k,time:4})-50)<.01,"overshoot settles");
ok(run("marker_pulse",{value:100,time:1.9})===100&&run("marker_pulse",{value:100,time:2.01})>106,"pulse");ok(run("velocity_kick",{value:[100,100]})[0]>120,"kick");ok(run("velocity_blur",{})>30&&run("velocity_blur",{})<=140,"blur");ok(Math.abs(run("paper_boil",{value:0}))<=.61,"boil");
ok(Object.keys(X).length===8,"eight blocks");process.stdout.write(JSON.stringify(bad))''', KIT / "ae/expressions_library.js"); ok(e.stdout == "[]", "the expressions do what they say", e.stdout + e.stderr)
ok(not any("/home/" in p.read_text() or "C:\\" in p.read_text() for p in [*KIT.glob("ae/*.js*"), *KIT.glob("tools/*.py"), *KIT.glob("audio/*.py"), *KIT.glob("examples/*")]), "no machine's own paths")
print(f"{'ALL OK' if not fails else str(len(fails)) + ' failed: ' + str(fails)}"); sys.exit(bool(fails))
