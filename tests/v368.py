# v368: the library of real sounds in nooi Studio (public/sfx368: groups, search in both languages, hear, add, a bed under the whole
# video, the agents' "add rain sound") and speech to text on our own server (providers/whisper368.js, a stand-in service here).
import asyncio, io, json, os, subprocess, sys, tempfile, threading, urllib.request, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8869; MP = 8870; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v368-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]))
    if not ok: fails.append(name)

# ---- the files themselves
L = json.load(open(ROOT + "/public/sfx368/index.json")); L = L if isinstance(L, list) else L["list"]; src = open(ROOT + "/public/sfx368/SOURCES.md").read()
chk("every sound has its file, both names, a length and its source", all(os.path.getsize(f"{ROOT}/public/sfx368/{s['id']}.mp3") > 800 and s["en"] and s["ar"] and s["d"] > 0 and s["id"] in src for s in L), len(L))
chk("no two sounds share a name", len({s["en"] for s in L}) == len(L) == len({s["ar"] for s in L}), [s["ar"] for s in L if [x["ar"] for x in L].count(s["ar"]) > 1])

# ---- the word times: each word of the text gets the moment the second model heard it
sys.dont_write_bytecode = True; import importlib.util
sp = importlib.util.spec_from_file_location("ws", ROOT + "/deploy/whisper-server.py"); sys.argv = ["x", "", "5320"]; ws = importlib.util.module_from_spec(sp); sp.loader.exec_module(ws)
w = ws.split_words("أولاً، اختر موسيقى!"); t = ws.lay(w, [(c, i) for c, i in zip("اولى اختر موسيقا", [1, 1.1, 1.2, 1.3, 1.4, 2, 2.1, 2.2, 2.3, 2.4, 3, 3.1, 3.2, 3.3, 3.4, 3.5])], (1, 3.8))
chk("Arabic words land on their own moments", len(w) == 3 and abs(t[0][0] - 1) < .1 and abs(t[1][0] - 2) < .1 and abs(t[2][0] - 3) < .1 and all(a[1] <= b[0] + 1e-6 for a, b in zip(t, t[1:])), t)
chk("nothing heard by the second model: the words share the time", (lambda z: z[0][0] == 0 and z[-1][1] <= 4.2 and all(a[0] <= b[0] for a, b in zip(z, z[1:])))(ws.lay(["one", "two", "three"], [], (0, 4))))

ST = {"wav": [], "polls": 0, "fail": False}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def out(self, o, c=200): b = json.dumps(o).encode(); self.send_response(c); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        with wave.open(io.BytesIO(self.rfile.read(int(self.headers["content-length"])))) as f: ST["wav"].append([self.path, f.getframerate(), f.getnchannels(), f.getsampwidth()])
        self.out({"id": "j1"})
    def do_GET(self):
        ST["polls"] += 1
        self.out({"state": "failed", "error": "x"} if ST["fail"] else {"state": "run", "progress": .5} if ST["polls"] % 2 else {"state": "done", "lang": "ar", "words": [{"s": .4, "e": .9, "text": "مرحبا"}, {"s": .9, "e": 1.4, "text": "بكم."}]})
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", MP), H).serve_forever, daemon=True).start()
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=220:d=3", "-ar", "44100", "-ac", "2", D + "/a.wav"], check=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x3355aa:s=320x240:d=7:r=12", "-c:v", "libvpx-vp9", "-b:v", "100k", D + "/clip.webm"], check=True)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVEN", "MINIMAX", "WHISPER"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false", WHISPER_URL=f"http://127.0.0.1:{MP}"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
def req(p, body=None, ct="application/json"):
    try: r = urllib.request.urlopen(urllib.request.Request(B + p, data=body, headers={"content-type": ct} if body else {}), timeout=60); return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
def upload():
    b = b"--zz\r\ncontent-disposition: form-data; name=\"file\"; filename=\"a.wav\"\r\ncontent-type: audio/wav\r\n\r\n" + open(D + "/a.wav", "rb").read() + os.urandom(2) + b"\r\n--zz--\r\n"; return req("/v1/uploads", b, "multipart/form-data; boundary=zz")[1]["url"]

ALL = "()=>window.__studio.editor.project.tracks.flatMap(t=>t.clips.map(c=>({k:t.kind,s:+c.start.toFixed(2),d:+c.dur.toFixed(2),v:c.volume,n:(window.__studio.editor.project.assets[c.asset]||{}).name||''})))"
async def page(pw, lang, vw, vh, phone):
    ar = lang == "ar"; tag = f"{lang} {vw}: "; b = await pw.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"]); c = await b.new_context(viewport={"width": vw, "height": vh}, locale=lang, has_touch=phone, is_mobile=phone); pg = await c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    await pg.goto(B + "/studio/?new=1&lang=" + lang); await pg.wait_for_function("window.__studio&&window.__studio.editor", timeout=40000)
    await pg.evaluate("()=>window.__studio.ui.set({rail:'media',panelOpen:true})"); await pg.wait_for_selector("[data-testid=file-input]", state="attached", timeout=15000)
    await pg.set_input_files("[data-testid=file-input]", D + "/clip.webm"); await pg.wait_for_function("Object.values(window.__studio.editor.project.assets).some(a=>a.duration>6)", timeout=30000)
    await pg.evaluate("()=>{window.__studio.ui.set({panelOpen:false});const a=Object.values(window.__studio.editor.project.assets)[0];window.__studio.actions.addAsset(a)}"); await pg.wait_for_function("window.__studio.editor.project.tracks.some(t=>t.clips.length)", timeout=15000)
    await pg.evaluate("()=>{window.__studio.ui.set({rail:'audio',panelOpen:true,sub:{audio:'sfx'}});}"); await pg.wait_for_timeout(500)
    await pg.wait_for_selector("[data-testid^=snd-add-]", timeout=10000)
    s = await pg.evaluate("()=>{const r=document.querySelector('[data-testid=snd368]');return{raw:/snd\\.|undefined|\\{\\{/.test(r.innerText),n:r.querySelectorAll('[data-testid^=snd-add-]').length,g:r.querySelectorAll('[data-testid^=snd-g-]').length,over:r.scrollWidth-r.clientWidth,small:[...r.querySelectorAll('button')].filter(b=>b.offsetHeight<26).length}}")
    chk(tag + "the library shows its groups and sounds, nothing past the panel", not s["raw"] and s["n"] > 5 and s["g"] == len({x["g"] for x in L}) and s["over"] <= 1 and s["small"] == 0, s)
    if os.environ.get("SHOTS"): await pg.screenshot(path=f"{os.environ['SHOTS']}/lib-{lang}.png")
    await pg.fill("[data-testid=snd-search]", "مطر" if ar else "rain"); await pg.wait_for_timeout(300)
    ids = await pg.evaluate("()=>[...document.querySelectorAll('[data-testid^=snd-add-]')].map(x=>x.dataset.testid.slice(8))"); chk(tag + "searching rain finds rain", bool(ids) and "rain" in ids[0], ids)
    loop = next(i for i in ids if next(x for x in L if x["id"] == i).get("loop"))
    await pg.click(f"[data-testid=snd-play-{loop}]"); await pg.wait_for_function("id=>document.querySelector('[data-testid=snd-play-'+id+']').getAttribute('aria-pressed')==='true'", arg=loop, timeout=8000); await pg.click(f"[data-testid=snd-play-{loop}]"); await pg.wait_for_timeout(200)
    chk(tag + "a tap plays it, another stops it", await pg.get_attribute(f"[data-testid=snd-play-{loop}]", "aria-pressed") == "false")
    await pg.click(f"[data-testid=snd-all-{loop}]"); await pg.wait_for_function("Object.keys(window.__studio.editor.project.assets).length>1", timeout=15000); await pg.wait_for_timeout(500); z = await pg.evaluate(ALL)
    chk(tag + "under the whole video: from the start to its end", len(z) == 2 and z[1]["s"] == 0 and abs(z[1]["d"] - z[0]["d"]) < .15, z)
    await pg.evaluate("()=>window.__studio.ui.set({rail:'audio',panelOpen:true,sub:{audio:'sfx'}})"); await pg.wait_for_selector("[data-testid=snd-search]", timeout=8000)   # (a phone shows the added clip's tools)
    await pg.fill("[data-testid=snd-search]", "باب" if ar else "door"); await pg.wait_for_timeout(300); one = (await pg.evaluate("()=>[...document.querySelectorAll('[data-testid^=snd-add-]')].map(x=>x.dataset.testid.slice(8))"))[0]
    await pg.click(f"[data-testid=snd-add-{one}]"); await pg.wait_for_timeout(1200); z = await pg.evaluate(ALL); want = next(x for x in L if x["id"] == one)["d"]
    chk(tag + "+ adds a door at the playhead, its own length", len(z) == 3 and any(abs(x["d"] - want) < .25 for x in z), [z, one, want])
    said = ["أضف صوت مطر", "أضف صوت خطوات على الثلج في البداية", "أضف صوت ضحكة في النهاية"] if ar else ["add rain sound", "add the sound of footsteps on snow at the start", "add a laugh sound at the end"]
    r = await pg.evaluate("async said=>{const out=[];for(const q of said){const n=window.__studio.editor.project.tracks.flatMap(t=>t.clips).length;const u=window.__studio.mate.understandAll(q);const cs=u.cards||u;for(const c of cs)await c.run();await new Promise(r=>setTimeout(r,900));const all=window.__studio.editor.project.tracks.flatMap(t=>t.clips);out.push({q,t:cs.map(c=>c.title),missed:u.missed,new:all.slice(0).length-n})}return out}", said) if await pg.evaluate("()=>!!window.__studio.mate") else None
    chk(tag + "the agents add a real sound from words, one card each", bool(r) and all(len(x["t"]) == 1 and x["new"] == 1 and not (x["missed"] or []) for x in r), r)
    if r: z = await pg.evaluate(ALL); chk(tag + "rain goes under the whole video, softly", any(x["s"] == 0 and x["v"] == .5 and x["d"] > 6.5 for x in z), z)
    chk(tag + "no script errors", not errs, errs); await b.close()

async def main():
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=2); break
        except Exception: await asyncio.sleep(.25)
    c = req("/v1/captions169?dur=70")[1]; chk("captions are on with our own server, free, 15 minutes at a time", c["ready"] and c["cost"] == 0 and c["perMin"] == 0 and c["maxMin"] == 15, c)
    k, r = req("/v1/captions169", json.dumps({"url": upload(), "lang": "ar"}).encode()); chk("the words come back with their times", k == 200 and [x["w"] for x in r["words"]] == ["مرحبا", "بكم."] and r["words"][1]["s"] == .9 and r["lang"] == "ar", r)
    chk("it was sent as 16 kHz, one channel, with the language", ST["wav"] and ST["wav"][0] == ["/?lang=ar", 16000, 1, 2], ST["wav"])
    ST["fail"] = True; k, r = req("/v1/captions169", json.dumps({"url": upload()}).encode()); chk("when it can't, a clear line in both languages", k >= 400 and "nothing was charged" in r["error"] and r.get("errorAr"), [k, r])
    async with async_playwright() as pw:
        await page(pw, "en", 1440, 900, False); await page(pw, "ar", 390, 800, True)
try: asyncio.run(main())
finally: srv.kill()
print("ALL OK" if not fails else "FAILS: " + "; ".join(fails)); sys.exit(1 if fails else 0)
