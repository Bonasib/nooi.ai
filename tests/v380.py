#!/usr/bin/env python3
"""v380: Edit Room — the editor's Light mode (/edit-room): tools, stacked edits, versions, export, projects, examples; the Light | Pro
switch and the examples in the full editor. Ports 8888 (site) / 8889 (stand-in AI engine).
Run: python3 tests/v380.py (SHOTS=/tmp/dir saves pictures; ONLY=server,en1440,ar1280,en390,ar390,tools,pro)"""
import asyncio, hashlib, json, os, re, subprocess, tempfile, time, urllib.request, urllib.error
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT, KP = 8888, 8889; B, K = f"http://localhost:{PORT}", f"http://localhost:{KP}"; SH = os.environ.get("SHOTS"); ONLY = os.environ.get("ONLY", "server,en1440,ar1280,en390,ar390,tools,pro").split(",")
D = tempfile.mkdtemp(prefix="nooi-v380-"); fails = []
for x in ("data", "media", "eng"): os.makedirs(D + "/" + x)
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
if SH: os.makedirs(SH, exist_ok=True)
def chk(n, ok, info=None):
    print(("✓ " if ok else "✗ ") + n + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:900]), flush=True)
    if not ok: fails.append(n)
ff = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
# 12 s: grey for 6 s, then green (a cut at 6 s), a moving box, a tone; "edited" copies with another colour
def film(out, c1, c2, sound=True): ff("-f", "lavfi", "-i", f"color={c1}:s=640x360:r=24:d=6", "-f", "lavfi", "-i", f"color={c2}:s=640x360:r=24:d=6", "-f", "lavfi", "-i", "sine=f=330:d=12", "-filter_complex", "[0][1]concat=n=2,drawbox=x=200:y=120:w=120:h=120:color=white:t=fill[v]", "-map", "[v]", *(["-map", "2:a", "-c:a", "libopus"] if sound else []), "-c:v", "libvpx-vp9", "-b:v", "600k", "-deadline", "realtime", "-cpu-used", "8", "-g", "12", out)
film(D + "/media/exsrc.webm", "gray", "green"); film(D + "/media/exred.webm", "red", "red", False); film(D + "/media/exblue.webm", "blue", "blue", False); ff("-i", D + "/media/exsrc.webm", "-frames:v", "1", D + "/media/exposter.jpg"); ff("-ss", "0", "-i", D + "/media/exsrc.webm", "-t", "1.7", "-c:v", "libvpx-vp9", "-an", D + "/media/tiny.webm"); ff("-ss", "0", "-i", D + "/media/exsrc.webm", "-t", "1", "-c:v", "libvpx-vp9", "-an", D + "/media/tiny1.webm")
json.dump([{"id": "one", "name": ["The square", "المربع"], "src": "exsrc.webm", "poster": "exposter.jpg", "dur": 12, "w": 640, "h": 360, "cuts": [6], "edits": [{"id": "e1", "tool": "light", "a": 1, "b": 5, "file": "exred.webm", "o": {"preset": "golden"}}, {"id": "e2", "tool": "angle", "a": 3, "b": 8, "file": "exblue.webm", "o": {"preset": "top"}, "note": ["a little higher", "أعلى قليلاً"]}]},
           {"id": "two", "name": ["Second", "الثاني"], "src": "exsrc.webm", "poster": "exposter.jpg", "dur": 12, "w": 640, "h": 360, "edits": [{"id": "e1", "tool": "place", "a": 2, "b": 6, "file": "exblue.webm", "note": ["a beach", "شاطئ"]}, {"id": "e2", "tool": "look", "a": 7, "b": 11, "o": {"mode": "free", "free": "noir"}}]}, {"id": "film", "name": ["Joined", "موصول"], "shots": [["shot", "wide"], ["shot", "close"]], "edits": [{"tool": "camera", "free": "in", "shot": 0, "from": 0, "to": 1}, {"tool": "look", "free": "noir", "shot": 1, "from": 0.5, "to": 1}]}, {"id": "lost", "name": ["Lost", "x"], "shots": [["shot", "none"]], "edits": [{"tool": "look", "free": "noir", "shot": 0}]}, {"id": "gone", "name": ["Gone", "x"], "src": "nothing.webm", "dur": 1, "w": 1, "h": 1, "edits": []}], open(D + "/ex.json", "w"))
ff("-ss", "0", "-i", D + "/media/exsrc.webm", "-t", "3", "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", D + "/media/exwide.mp4"); ff("-ss", "7", "-i", D + "/media/exsrc.webm", "-t", "2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", D + "/media/exclose.mp4"); json.dump({"shot": {"wide": "exwide.mp4", "close": "exclose.mp4"}, "type": {"product": "exwide.mp4"}}, open(D + "/ex365.json", "w"))
MOCK = re.search(r"MOCK = r'''(.*?)'''", open(ROOT + "/tests/v375.py").read(), re.S).group(1).replace("%s, 0.86", "0.3, 0.86"); open(D + "/mock.py", "w").write(MOCK); mock = subprocess.Popen(["python3", D + "/mock.py", str(KP), D + "/eng"])
TOK, OTH = "nooi_" + "s" * 32, "nooi_" + "o" * 32
acct = lambda t: {"plan": "studio", "planUntil": 4102444800000, "credits": 90000, "ledger": [], "posts": {}, "accounts": {}, "jobs": {}, "tokens": [{"id": "tk", "name": "t", "hash": hashlib.sha256(t.encode()).hexdigest(), "last4": t[-4:], "created": 1, "dailyCap": 10000000, "access": "full"}]}
json.dump({"users": {"stu": acct(TOK), "oth": acct(OTH), "local": acct("nooi_" + "l" * 32)}}, open(D + "/data/db.json", "w"))
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "RENDER_", "MINIMAX", "WHISPER"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false", FREE_PERIOD="false", KIE_API_KEY="k", KIE_BASE_URL=K, LLM_BASE_URL=K, LLM_API_KEY="llm", LLM_MODEL="mock", ENGINE134_POLL_MS="300", EX380_FILE=D + "/ex.json", EX365_FILE=D + "/ex365.json", EX365_DELAY_MS="200"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
for _ in range(100):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.3)
def call(p, body=None, tok=None, method=None):
    r = urllib.request.Request(B + p if p[0] == "/" else p, data=None if body is None else json.dumps(body).encode(), method=method, headers={"content-type": "application/json", **({"authorization": "Bearer " + tok} if tok else {})})
    try: x = urllib.request.urlopen(r, timeout=90); b = x.read(); return x.status, (json.loads(b) if "json" in (x.headers.get("content-type") or "") else b.decode("utf8", "ignore"))
    except urllib.error.HTTPError as e: b = e.read(); return e.code, (json.loads(b) if b[:1] == b"{" else b.decode())
def wait(i, tok):
    for _ in range(300):
        j = call("/v1/jobs/" + i, tok=tok)[1]
        if j["status"] in ("done", "failed"): return j
        time.sleep(.4)
mf = lambda u: D + "/media/" + u.split("/media/")[1]
def px(f, t): b = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", f, "-frames:v", "1", "-vf", "crop=40:40:20:20,scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout; return tuple(b[:3])
dur = lambda f: float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], capture_output=True, text=True).stdout)
red, blue, grey, green = (lambda c: c[0] > 90 and c[1] < 80), (lambda c: c[2] > 90 and c[0] < 80), (lambda c: abs(c[0] - c[1]) < 25 and abs(c[1] - c[2]) < 25), (lambda c: c[1] > c[0] + 30 and c[1] > c[2] + 30)

def server():
    S = {"src": "/media/exsrc.webm"}; go = lambda room, a, b, words="", **m: call("/v1/jobs", {"kind": "video", "prompt": words, "title": "x", "cid": "c%f" % time.time(), "inputs": m.pop("inputs", {}), "meta": {"edit135": {**S, "from": a, "to": b, "room": room, **m.pop("ed", {})}, "noPhysics": True, **m}}, TOK); last = lambda: call(K + "/stats")[1]["reqs"][-1]["body"]
    q = call("/v1/edit135/quote", {**S, "from": 2, "to": 4}, TOK)[1]; chk("2 seconds are enough", q.get("secs") == 2 and q["from"] == 2 and not q["short"] and q["total"] > 0, q)
    chk("a video of 1.7 s can be edited, one of 1 s can't", call("/v1/edit135/quote", {"src": "/media/tiny.webm"}, TOK)[1]["short"] is False and call("/v1/edit135/quote", {"src": "/media/tiny1.webm"}, TOK)[1]["short"] is True)
    c0 = call("/v1/billing", tok=TOK)[1]["credits"]; s, j = go({"tool": "angle", "preset": "top"}, 2, 4); d = wait(j["id"], TOK) if s == 200 else j; r = last()
    chk("an angle needs no words; the engine is told where the camera is and what stays", s == 200 and d["status"] == "done" and "top-down view" in r["input"]["prompt"] and "exactly the same people" in r["input"]["prompt"], [s, d, r]); chk("charged the price shown", c0 - call("/v1/billing", tok=TOK)[1]["credits"] == q["total"], q)
    f = mf(d["url"]); chk("only those seconds change, the rest and the length stay", grey(px(f, 0.8)) and not grey(px(f, 3)) and green(px(f, 9)) and abs(dur(f) - 12) < .2, [px(f, .8), px(f, 3), px(f, 9), dur(f)])
    s, j2 = go({"tool": "light", "light": {"dir": "left", "color": "#ff2020", "power": 90, "soft": 10}}, 3, 5, "", ed={"under": [{"job": d["id"], "a": 2, "b": 4}], "eng": "real"}); d2 = wait(j2["id"], TOK) if s == 200 else j2; p = last()["input"]["prompt"]; f2 = mf(d2["url"]) if d2.get("url") else None
    chk("my light in words: side, colour, strength", "coming from the left" in p and "deep red" in p and "strong and bright" in p and "small, hard" in p, p); chk("an edit under it is laid in first", d2["status"] == "done" and not grey(px(f2, 2.4)) and grey(px(f2, 0.8)), [d2, f2 and px(f2, 2.4)])
    s, j = call("/v1/jobs", {"kind": "video", "prompt": "", "title": "Out", "meta": {"room380x": {**S, "layers": [{"src": "/media/exred.webm", "a": 1, "b": 5}, {"src": "/media/exblue.webm", "a": 3, "b": 8}]}}}, TOK); d = wait(j["id"], TOK) if s == 200 else j; f = mf(d["url"]) if d.get("url") else None
    chk("export: every edit in its own seconds, the last on top, the original's sound, free", s == 200 and d["status"] == "done" and not d.get("cost") and grey(px(f, .5)) and red(px(f, 2)) and blue(px(f, 4)) and blue(px(f, 7.5)) and green(px(f, 10)) and abs(dur(f) - 12) < .15 and "audio" in subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", f], capture_output=True, text=True).stdout, [d, f and [px(f, t) for t in (.5, 2, 4, 7.5, 10)]])
    for t in (.96, 1.05, 4.96, 7.92, 8.05): px(f, t)
    s, j = call("/v1/jobs", {"kind": "video", "prompt": "", "title": "Out", "meta": {"room380x": {**S, "layers": [{"src": "/media/exsrc.webm", "a": 1, "b": 5, "at": 0}, {"src": "/media/exclose.mp4", "a": 2, "b": 3.5, "at": 2}]}}}, TOK); d = wait(j["id"], TOK) if s == 200 else j; g = mf(d["url"]) if d.get("url") else None; chk("a layer that holds only its own seconds begins at them", bool(g) and grey(px(g, 1.9)) and green(px(g, 2.1)) and green(px(g, 3.4)) and grey(px(g, 3.6)), [d, g and [px(g, t) for t in (1.9, 2.1, 3.4, 3.6)]])
    chk("the seams fall on the frame", grey(px(f, .95)) and red(px(f, 1.05)) and blue(px(f, 7.9)) and green(px(f, 8.05)), [px(f, t) for t in (.95, 1.05, 7.9, 8.05)])
    chk("nothing to work from → refused, nothing charged", go({"tool": "person"}, 2, 4)[0] == 400 and go({"tool": "area"}, 2, 4, "red")[0] == 400 and go({"tool": "nope"}, 2, 4)[0] == 400); s, e = go({"tool": "person"}, 2, 4, "", inputs={"vRef1": B + "/media/exposter.jpg"}, refs130=[{"slot": "vRef1", "tag": "image1"}]); chk("a person's picture needs the right to use it", s == 400 and "right" in e["error"], [s, e])
    W = lambda room, words="": (lambda x: (wait(x[1]["id"], TOK), last()["input"]["prompt"])[1] if x[0] == 200 else str(x))(go(room, 2, 4, words))   # v382
    p = W({"tool": "angle", "cam": {"az": -90, "el": "low"}, "frame": "wide"}); chk("v382: a camera place set by hand, in words", "side view from the left" in p and "from a low height" in p and "Framed wide" in p, p)
    p = W({"tool": "camera", "preset": "dollyzoom", "pace": "slow", "reach": "big"}); chk("v382: a move with its pace and reach, in words", "dolly zoom" in p and "slowly and gently" in p and "long and clear" in p, p)
    p = W({"tool": "light", "dim": 80, "lights": [{"x": .9, "y": -.6, "color": "#ff9a3c", "power": 90, "soft": 10}, {"x": 0, "y": 0, "back": True, "color": "#4d86ff", "power": 20, "soft": 90}]}); chk("v382: lights of one's own, each in words", "above, on the right" in p and "behind the main person" in p and "blue" in p, p)
    s, j = go({"tool": "area", "box": [.7, .1, .2, .2]}, 2, 4, "make it red"); wait(j["id"], TOK) if s == 200 else 0; chk("an area is told by its place in the picture", s == 200 and "on the right" in last()["input"]["prompt"], [s, j])
    chk("only your own jobs as a layer", call("/v1/jobs", {"kind": "video", "prompt": "", "meta": {"room380x": {**S, "layers": [{"job": d["id"], "a": 0, "b": 2}]}}}, OTH)[0] == 400)
    s, r = call("/v1/room380/shots", S, TOK); chk("the cut at 6 s is found", s == 200 and len(r["cuts"]) == 1 and abs(r["cuts"][0] - 6) < .1, r)
    s, _ = call("/v1/room380/projects/rabc123", {"doc": {"id": "rabc123", "name": "A"}}, TOK, "PUT"); chk("projects are kept per account", s == 200 and len(call("/v1/room380/projects", tok=TOK)[1]["projects"]) == 1 and not call("/v1/room380/projects", tok=OTH)[1]["projects"] and call("/v1/room380/projects/x!", {"doc": {}}, TOK, "PUT")[0] in (400, 404)); call("/v1/room380/projects/rabc123", None, TOK, "DELETE"); chk("…and deleted", not call("/v1/room380/projects", tok=TOK)[1]["projects"])
    s, h = call("/edit-room"); chk("the page is served at /edit-room", s == 200 and "Edit Room" in h); x = call("/v1/room380/examples")[1]["examples"]
    for _ in range(80):   # (the joined film is made after the tools' tiles)
        if len(x) > 2: break
        time.sleep(.5); x = call("/v1/room380/examples")[1]["examples"]
    chk("examples: only the ones whose files are there", [e["id"] for e in x] == ["one", "two", "film"] and x[0]["edits"][0]["url"] == "/media/exred.webm", x)
    y = x[-1]; chk("an example of nooi's own clips: joined into one film, its edits in the shots' seconds, with sound", y["cuts"] == [3] and abs(y["dur"] - 5) < .1 and [(e["tool"], e["a"], e["b"], e["o"]["free"]) for e in y["edits"]] == [("camera", 0, 3, "in"), ("look", 4, y["dur"], "noir")] and grey(px(mf(y["src"]), 1)) and green(px(mf(y["src"]), 4)) and "audio" in subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", mf(y["src"])], capture_output=True, text=True).stdout, y)
    pr = lambda f: json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height", "-of", "json", f], capture_output=True, text=True).stdout)["streams"][0]
    v = pr(mf(y["src"])); chk("v381: a small clip is enlarged up to 2× for the example", [v["width"], v["height"]] == [y["w"], y["h"]] == [1280, 720], [v, y["w"], y["h"]])
    for _ in range(60):
        a = call("/v1/examples365")[1].get("room380")
        if a: break
        time.sleep(.5)
    chk("the tools' moving tiles are packed into one film", bool(a) and set(a["keys"]) == {"light", "angle", "place", "object"} and os.path.exists(mf(a["src"])), a)

COL = "()=>{const c=document.querySelector('[data-testid=final]'),d=c.getContext('2d').getImageData(20,20,1,1).data;return [d[0],d[1],d[2]]}"
BAD = "()=>{const bad=[],W=document.documentElement.clientWidth;for(const e of document.querySelectorAll('.rm *')){const r=e.getBoundingClientRect(),c=getComputedStyle(e);if(!r.width||c.visibility==='hidden'||e.closest('.rscroll,.rexs,.rcast,.rvers,svg,.reel,.rtc,[aria-hidden=true]'))continue;if(r.left<-1||r.right>W+1)bad.push('out '+(e.className||e.tagName)+' '+Math.round(r.left)+'-'+Math.round(r.right));if(e.matches('button,.ns-btn,h1,h2,label')&&c.overflow!=='visible'&&e.scrollWidth>e.clientWidth+2)bad.push('cut '+(e.textContent||'').slice(0,30))}if(document.documentElement.scrollWidth>W+1)bad.push('page scrolls sideways');return bad.slice(0,8)}"
SMALL = "()=>[...document.querySelectorAll('.rm button,.rm a,.rm input')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&!e.closest('.rtrack')&&!e.matches('.sn-c,.cmp,.lk,input[type=range],input[type=checkbox],[inputmode]')&&Math.min(r.width,r.height)<30}).map(e=>(e.dataset.testid||e.textContent||e.className).slice(0,30))"
async def light(b, lang, w, h):
    tag = f"{lang} {w}"; ph = w < 700; ctx = await b.new_context(viewport={"width": w, "height": h}, has_touch=ph, is_mobile=ph, device_scale_factor=2 if ph else 1); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:300])); E, T = pg.evaluate, (lambda i: pg.locator(f'[data-testid="{i}"]').first)
    async def shot(n):
        if SH: await pg.screenshot(path=f"{SH}/{lang}{w}-{n}.png")
    await pg.add_init_script("window.__nooiDevUser='local';window.__room380ms=300"); await pg.goto(f"{B}/edit-room?lang={lang}"); await T("ex-one").wait_for(timeout=20000); await pg.wait_for_function("()=>document.querySelector('[data-testid=final]')?.width>300", timeout=20000); await pg.wait_for_timeout(1500); await shot("1-home")
    chk(f"{tag}: opens on an example, right to left in Arabic", await E("()=>document.documentElement.dir") == ("rtl" if lang == "ar" else "ltr") and await T("ex-one").get_attribute("aria-pressed") == "true"); chk(f"{tag}: nothing runs out of the page or is cut", not (x := await E(BAD)), x); chk(f"{tag}: everything can be tapped", not (x := await E(SMALL)), x)
    async def at(t): await E(f"()=>{{__stage380.pause();__stage380.seek({t})}}"); await pg.wait_for_function("()=>{const s=__stage380;return !s.main.seeking&&s.main.readyState>=2&&[...s.vids.values()].every(v=>!v.seeking)}", timeout=15000); await pg.wait_for_timeout(500); return await E(COL)
    c = [await at(t) for t in (.5, 2, 4, 7, 10)]; chk(f"{tag}: the result shows each edit in its seconds, the upper one on top", grey(c[0]) and red(c[1]) and blue(c[2]) and blue(c[3]) and green(c[4]), c)
    await E("()=>{__stage380.seek(2.4);__stage380.play()}"); await pg.wait_for_timeout(1900); t, c = await E("()=>__stage380.t"), await E(COL); await E("()=>__stage380.pause()"); chk(f"{tag}: it plays and changes over while playing", 3.3 < t < 6 and blue(c), [t, c])
    await T("tool-angle").click(); await T("settings").wait_for(); await pg.wait_for_timeout(500); await shot("2-example-edit"); chk(f"{tag}: tapping a tool in an example shows that edit's settings", await T("p-top").get_attribute("aria-checked") == "true" and await T("note").input_value() == ("أعلى قليلاً" if lang == "ar" else "a little higher")); chk(f"{tag}: the settings fit", not (x := await E(BAD)), x)
    # an example with a free edit: drawn here at once, another choice too
    await T("ex-two").click(); await pg.wait_for_function("()=>window.__stage380.like", timeout=20000); c = [await at(t) for t in (6.5, 9, 11.5)]; chk(f"{tag}: a free edit is drawn in its seconds only", green(c[0]) and grey(c[1]) and green(c[2]), c)
    await T("bar-look").click(); await T("f-vivid").wait_for(timeout=15000); await pg.wait_for_function("()=>document.querySelectorAll('.reel.fr img').length>10", timeout=30000); await pg.wait_for_timeout(300); await shot("2b-free"); await T("f-vivid").click(); c = await at(9); chk(f"{tag}: another choice shows at once", green(c), c); chk(f"{tag}: the free choices fit", not (x := await E(BAD)), x)
    await T("back").click(); await at(1); await T("tool-light").click(); await T("f-moonlight").click(timeout=15000); await pg.wait_for_timeout(500); await shot("2c-light"); l = await E("()=>__room380.rs.get().room.edits.at(-1)"); chk(f"{tag}: a free light can be tried on an example", l["tool"] == "light" and l["o"]["free"] == "moonlight" and l["cur"] == "free", l)
    await T("ex-one").click(); await T("tool-angle").click(); await T("settings").wait_for()
    # a video of one's own, with this edit's settings carried over; results come back as webm copies (this browser has no H.264)
    await pg.route("**/v1/jobs/r38*", lambda r: r.fulfill(json={"id": r.request.url.split("/")[-1], "kind": "video", "status": "done", "url": "/media/exred.webm", "progress": 1})); sent = []; n = [0]
    async def jobs(r):
        if r.request.method != "POST": return await r.continue_()
        sent.append(r.request.post_data_json); n[0] += 1; await r.fulfill(json={"id": f"r38{n[0]}", "status": "rendering", "kind": "video"})
    await pg.route("**/v1/jobs", jobs)
    async with pg.expect_file_chooser() as fc: await T("use-edit").click()
    await (await fc.value).set_files(D + "/media/exsrc.webm"); await T("bar-angle").wait_for(timeout=20000); await pg.wait_for_function("()=>__room380.rs.get().room.cuts.length===1&&!__room380.rs.get().room.example", timeout=15000)
    chk(f"{tag}: my video opens with the edit I liked ready on it", await T("p-top").get_attribute("aria-checked") == "true" and await E("()=>__room380.rs.get().room.edits.length") == 1)
    await T("t-to").fill("2.5"); await T("t-to").press("Enter"); await pg.wait_for_timeout(200); v = await E("()=>{const e=__room380.rs.get().room.edits[0];return[e.a,e.b]}"); chk(f"{tag}: an edit is never under 2 seconds", v[1] - v[0] >= 2 - 1e-6 and v[1] == 2.5, v)
    await pg.wait_for_function("()=>!document.querySelector('[data-testid=make]').disabled", timeout=10000); await T("more").scroll_into_view_if_needed(); await shot("3-ready"); await T("more").click(timeout=6000); await T("make").click(); await pg.wait_for_function("()=>__room380.rs.get().room.edits[0].vers.filter(v=>v.state==='done').length===2", timeout=15000); m = sent[0]["meta"]["edit135"]
    chk(f"{tag}: two versions asked for, with the tool, its preset and the seconds", len(sent) == 2 and m["room"]["tool"] == "angle" and m["room"]["preset"] == "top" and m["to"] == 2.5 and sent[0]["cid"] != sent[1]["cid"], sent); await pg.wait_for_timeout(500); chk(f"{tag}: the new version is what plays", red(await at(1.5)) and grey(await at(4)))
    # painting an area over it
    await at(1); await T("back").click(); await T("tool-area").click(); await T("paint").scroll_into_view_if_needed(); bx = await T("paint").bounding_box(); await pg.mouse.move(bx["x"] + bx["width"] * .6, bx["y"] + bx["height"] * .3); await pg.mouse.down(); await pg.mouse.move(bx["x"] + bx["width"] * .8, bx["y"] + bx["height"] * .5, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(200); await shot("4-area")
    o = await E("()=>__room380.rs.get().room.edits.at(-1).o.box"); chk(f"{tag}: painting marks the area", o and .5 < o[0] < .62 and .72 < o[0] + o[2] < .9, o); chk(f"{tag}: it waits for the words", await T("make").is_disabled()); await T("note").fill("make it gold"); await pg.wait_for_function("()=>!document.querySelector('[data-testid=make]').disabled", timeout=8000); sent.clear(); await T("make").click(); await pg.wait_for_function("()=>__room380.rs.get().room.edits.at(-1).vers.some(v=>v.state==='done')", timeout=15000); chk(f"{tag}: the edit under it goes along", len(sent) and len(sent[0]["meta"]["edit135"]["under"]) == 1, sent)
    await shot("4b-made")
    if not ph:
        a0 = await E("()=>__room380.rs.get().room.edits.at(-1).a"); bb = await T("bar-area").bounding_box(); await pg.mouse.move(bb["x"] + 40, bb["y"] + 12); await pg.mouse.down(); await pg.mouse.move(bb["x"] + 130, bb["y"] + 12, steps=6); await pg.mouse.up(); chk(f"{tag}: a bar is moved by dragging", await E("()=>__room380.rs.get().room.edits.at(-1).a") > a0 + .3)
    await T("remove").click(); chk(f"{tag}: removed, with a way back", await E("()=>__room380.rs.get().room.edits.length") == 1); await pg.locator(".rtoast button").last.click(); chk(f"{tag}: undone", await E("()=>__room380.rs.get().room.edits.length") == 2)
    await pg.wait_for_timeout(1500); await pg.reload(); await pg.wait_for_function("()=>window.__room380&&__room380.rs.get().room&&!__room380.rs.get().room.example", timeout=15000); chk(f"{tag}: it is there after a reload", await E("()=>__room380.rs.get().room.edits.length") == 2); await pg.wait_for_timeout(1200); await shot("5-mine"); chk(f"{tag}: still nothing cut", not (x := await E(BAD)), x)
    # free edits on one's own video: a look, a closer frame aimed by a tap, the film made here, and an AI edit over them
    await T("back").click() if await T("back").count() else None; await at(7.2); await T("tool-look").click(); await T("f-noir").click(timeout=15000); c = await at(8); chk(f"{tag}: a free look on my video", grey(c), c)
    await T("back").click(); await at(3.2); await T("tool-angle").click(); await T("f-detail").click(timeout=15000); await at(4); await E("()=>__room380.rs.set({view:'final'})"); await pg.wait_for_timeout(300); fb = await T("final").bounding_box(); await T("final").scroll_into_view_if_needed(); await T("final").click(position={"x": fb["width"] * .85, "y": fb["height"] * .5}); e = await E("()=>__room380.rs.get().room.edits.at(-1)"); chk(f"{tag}: a tap on the picture aims the closer frame", e["o"]["at"][0] > .55, e["o"]); await pg.wait_for_timeout(300); await shot("7-aim")
    if w == 1440:
        await T("back").click(); await at(7.5); await T("tool-area").click(); await T("paint").scroll_into_view_if_needed(); bx = await T("paint").bounding_box(); await pg.mouse.move(bx["x"] + 60, bx["y"] + 60); await pg.mouse.down(); await pg.mouse.move(bx["x"] + 140, bx["y"] + 120, steps=4); await pg.mouse.up(); await T("note").fill("make it gold"); await pg.wait_for_function("()=>!document.querySelector('[data-testid=make]').disabled", timeout=8000); sent.clear(); await T("make").click(); await pg.wait_for_function("()=>__room380.rs.get().room.edits.at(-1).vers.some(v=>v.state==='done')", timeout=90000); u = sent[0]["meta"]["edit135"]["under"]; chk(f"{tag}: an AI edit over a free one gets those seconds drawn with it", len(u) == 1 and u[0]["at"] == u[0]["a"] > 6 and grey(px(mf(u[0]["src"]), .8)) and dur(mf(u[0]["src"])) < 7, u); await T("remove").click()
        await T("export").click(); await T("download").wait_for(timeout=120000)
        async with pg.expect_download() as dl: await T("download").click()
        f = D + "/out.webm"; await (await dl.value).save_as(f); chk(f"{tag}: export with free edits, made on the device, with sound", grey(px(f, 8)) and green(px(f, 11.7)) and abs(dur(f) - 12) < .2 and "audio" in subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", f], capture_output=True, text=True).stdout, [px(f, 8), px(f, 11.7), dur(f)]); await T("dlg-close").click()
    for vw in ("compare", "final"): await E(f"()=>__room380.rs.set({{view:'{vw}'}})"); await pg.wait_for_timeout(400); await shot("6-" + vw)
    if w == 1440:
        await T("mode-pro").click(); await pg.wait_for_url("**/studio/**", timeout=20000); await pg.wait_for_function("()=>window.__studio&&window.__studio.editor.project.tracks.some(t=>t.clips.length)", timeout=25000); cl = await E("()=>window.__studio.editor.project.tracks.filter(t=>t.kind==='video').at(-1).clips.map(c=>[+c.start.toFixed(2),+c.dur.toFixed(2),c.asset])"); chk(f"{tag}: Pro opens the same edit on the timeline", len(cl) >= 2 and cl[0][0] == 0 and abs(sum(x[1] for x in cl) - 12) < .1, cl)
    chk(f"{tag}: no errors on the page", not errs, errs); await ctx.close()

# v382: the tools' panels — a light of one's own, strength, framing, a camera place, ideas and characters; no light cuts holes in a face
async def tools(b):
    for lang, w, h in (("en", 1440, 900), ("ar", 390, 844), ("en", 768, 1024)):
        tag = f"tools {lang} {w}"; ph = w < 700; ctx = await b.new_context(viewport={"width": w, "height": h}, has_touch=ph, is_mobile=ph, device_scale_factor=2 if ph else 1); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:300])); E, T = pg.evaluate, (lambda i: pg.locator(f'[data-testid="{i}"]').first); O = lambda: E("()=>{const x=__room380.rs.get();return x.room.edits.find(e=>e.id===x.sel).o}")
        async def fits(n):
            await pg.wait_for_timeout(300)
            if SH: await pg.screenshot(path=f"{SH}/t-{lang}{w}-{n}.png")
            chk(f"{tag}: {n} fits", not (x := (await E(BAD)) + (await E(SMALL))), x)
        await pg.add_init_script("window.__nooiDevUser='local';window.__room380ms=300"); await pg.goto(f"{B}/edit-room?lang={lang}"); await T("ex-two").click(timeout=20000); await pg.wait_for_function("()=>window.__stage380.like", timeout=20000); await E("()=>{__stage380.pause();__stage380.seek(1)}")
        shut = []; pg.on("filechooser", lambda f: shut.append(1))
        for t in ("person", "object", "place", "camera", "angle", "area", "light", "look", "upscale", "fps"):
            if await T("back").count(): await T("back").click()
            await T("tool-" + t).click(); await T("settings").wait_for(); await fits(t)
        chk(f"{tag}: every tool opens its settings on an example, none asks for a file", not shut, shut)
        # the light
        await T("back").click(); await E("()=>{const c=document.createElement('canvas');c.width=640;c.height=360;const g=c.getContext('2d');g.fillStyle='#9a9a9a';g.fillRect(0,0,640,360);__stage380.frame=()=>createImageBitmap(c)}"); await T("tool-light").click(); await pg.wait_for_function("()=>document.querySelectorAll('.reel.fr img').length>=22", timeout=60000)
        j = await E("""async()=>{const out={};for(const b of document.querySelectorAll('[data-testid^="f-"]')){const im=b.querySelector('img');await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const g=c.getContext('2d');g.drawImage(im,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let m=0,hi=0;const L=(x,y)=>{const i=(y*c.width+x)*4;return d[i]*.3+d[i+1]*.59+d[i+2]*.11};for(let y=4;y<c.height-8;y+=2)for(let x=4;x<c.width-8;x+=2){m=Math.max(m,Math.abs(L(x,y)-L(x+4,y)),Math.abs(L(x,y)-L(x,y+4)));hi=Math.max(hi,L(x,y))}out[b.dataset.testid.slice(2)]=[Math.round(m),Math.round(hi)]}return out}""")
        chk(f"{tag}: no light draws a hard edge on an even picture, and each one lights it", len(j) >= 22 and all(v[0] <= (45 if k == "noirBlinds" else 20) and v[1] > 30 for k, v in j.items()), j)
        await T("f-threePoint").click(); k = pg.locator('[data-testid="r-k"]').first; await k.fill("40"); await T("flip").check(); o = await O(); chk(f"{tag}: a light's strength and side", o["k"] == 40 and o["flip"] is True, o)
        n0 = await pg.locator(".rset [data-testid^=f-]").count(); await pg.locator(".rchips.one button").nth(1).click(); n1 = await pg.locator(".rset [data-testid^=f-]").count(); chk(f"{tag}: groups narrow the choices", 0 < n1 < n0, [n0, n1])
        await pg.locator(".rset .rseg button").nth(3).click(); await T("lamp-0").wait_for(); await T("side-right").click(); o = await O(); chk(f"{tag}: my own light, put on the right", o["free"] == "custom" and o["lights"][0]["x"] > .5, o)
        await T("add-lamp").click(); await T("lamp-1").scroll_into_view_if_needed(); bb = await pg.locator(".ball").bounding_box(); l = await T("lamp-1").bounding_box(); await pg.mouse.move(l["x"] + l["width"] / 2, l["y"] + l["height"] / 2); await pg.mouse.down(); await pg.mouse.move(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] * .1, steps=6); await pg.mouse.up(); o = await O(); chk(f"{tag}: a second light dragged to the top of the ball", len(o["lights"]) == 2 and abs(o["lights"][1]["x"]) < .15 and o["lights"][1]["y"] < -.6, o["lights"])
        await T("side-back").click(); await T("lamp-1").focus(); await pg.keyboard.press("ArrowRight"); o = await O(); chk(f"{tag}: behind, and moved with the keys", o["lights"][1]["back"] is True and o["lights"][1]["x"] > .05, o["lights"]); await fits("my light")
        await T("plamp-0").scroll_into_view_if_needed(); f = await T("final").bounding_box(); l = await T("plamp-0").bounding_box(); await pg.mouse.move(l["x"] + l["width"] / 2, l["y"] + l["height"] / 2); await pg.mouse.down(); await pg.mouse.move(f["x"] + f["width"] * .2, f["y"] + f["height"] * .3, steps=6); await pg.mouse.up(); o = await O(); chk(f"{tag}: and dragged on the picture itself", o["lights"][0]["x"] < -.3, o["lights"])
        # the camera place, its movement, ideas, characters
        await T("back").click(); await T("tool-angle").click(); await pg.locator(".rset .rseg button").nth(1).click(); await T("dial").focus(); await pg.keyboard.press("ArrowRight"); await pg.locator(".rset .rseg").nth(1).locator("button").nth(3).click(); await pg.locator(".rset .rseg").nth(2).locator("button").nth(2).click(); o = await O(); chk(f"{tag}: a camera place set by hand", o["cam"] == {"az": 45, "el": "high"} and o["frame"] == "close" and not o.get("preset"), o); await fits("angle AI")
        await T("back").click(); await T("tool-camera").click(); await pg.locator(".rset .rseg button").nth(1).click(); await T("p-follow").click(); await pg.locator(".rset .rseg").nth(1).locator("button").nth(0).click(); await pg.locator(".rset .rseg").nth(2).locator("button").nth(2).click(); o = await O(); chk(f"{tag}: a move with its pace and reach", [o["preset"], o["pace"], o["reach"]] == ["follow", "slow", "big"], o)
        await T("back").click(); await T("tool-object").click(); await pg.locator("[data-testid^=i-]").first.click(); o = await O(); chk(f"{tag}: a ready idea fills the words", len(o["note"]) > 10 and (any("\u0600" <= c <= "\u06ff" for c in o["note"]) == (lang == "ar")), o)
        await T("back").click(); await T("tool-person").click(); c = pg.locator("[data-testid^=c-]"); await c.first.wait_for(timeout=15000); await c.nth(1).click(); o = await O(); chk(f"{tag}: one of nooi's characters in their place", len(o["pics"]) == 1 and "cast273-" in o["pics"][0], o); await fits("person")
        chk(f"{tag}: no errors", not errs, errs); await ctx.close()

async def pro(b):
    for lang, w, h in (("en", 1440, 900), ("en", 1054, 761), ("ar", 1280, 800), ("en", 390, 844)):
        tag = f"Pro {lang} {w}"; ph = w < 700; ctx = await b.new_context(viewport={"width": w, "height": h}, has_touch=ph, is_mobile=ph); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:300])); T = lambda i: pg.locator(f'[data-testid="{i}"]').first
        await pg.add_init_script("window.__nooiDevUser='local'"); await pg.goto(f"{B}/studio/?new=1&lang={lang}"); await T("mode").wait_for(timeout=25000); await pg.wait_for_function("()=>window.__studio&&window.__boot360&&document.querySelector('.rex')", timeout=25000); await pg.wait_for_timeout(700)
        if SH: await pg.screenshot(path=f"{SH}/pro-{lang}{w}.png")
        r = await pg.evaluate("()=>{const t=document.querySelector('.topbar').getBoundingClientRect(),bad=[...document.querySelectorAll('.topbar button,.topbar a,.topbar input,.topbar label')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.top<t.top-1||r.bottom>t.bottom+1||r.left<-1||r.right>innerWidth+1)}).map(e=>e.dataset.testid||e.className);return bad}"); chk(f"{tag}: the header is one row with Light | Pro in it", not r, r)
        await T("ex-one").click(); await pg.wait_for_function("()=>window.__studio.editor.project.tracks.filter(t=>t.kind==='video').at(-1).clips.length===4", timeout=10000); cl = await pg.evaluate("()=>window.__studio.editor.project.tracks.filter(t=>t.kind==='video').at(-1).clips.map(c=>[c.start,c.dur,c.asset,!!c.orig359])"); chk(f"{tag}: an example opens as its own project, each edit a piece", cl == [[0, 1, "rm0", False], [1, 2, "rm1", True], [3, 5, "rm2", True], [8, 4, "rm0", False]], cl)
        if w == 1054:
            await T("hub").click(); await pg.wait_for_timeout(300); p, q = await pg.locator(".pop.hub").bounding_box(), await T("hub").bounding_box(); chk(f"{tag}: the AI Hub opens at its button", abs(p["x"] - q["x"]) < 60 and abs(p["y"] + p["height"] - q["y"]) < 40 or abs(p["y"] - q["y"] - q["height"]) < 40, [p, q]); await pg.keyboard.press("Escape")
        if w == 1440: await T("mode-light").click(); await pg.wait_for_url("**/edit-room**", timeout=20000); chk(f"{tag}: Light opens Edit Room", True)
        chk(f"{tag}: no errors", not errs, errs); await ctx.close()

async def ui():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required", "--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        for k, a in {"en1440": ("en", 1440, 900), "ar1280": ("ar", 1280, 800), "en390": ("en", 390, 844), "ar390": ("ar", 390, 844)}.items():
            if k in ONLY: 
                try: await light(b, *a)
                except Exception as e: chk(k + " finished", False, str(e)[:700])
        if "tools" in ONLY:
            try: await tools(b)
            except Exception as e: chk("tools finished", False, str(e)[:900])
        if "pro" in ONLY:
            try: await pro(b)
            except Exception as e: chk("pro finished", False, str(e)[:700])
        await b.close()
try:
    if "server" in ONLY: server()
    if ONLY != ["server"]: asyncio.run(ui())
finally:
    srv.terminate(); mock.terminate()
print("\n" + (f"✗ v380: {len(fails)} failed: " + "; ".join(fails) if fails else "✓ v380 all passed")); raise SystemExit(1 if fails else 0)
