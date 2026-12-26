# v375: "What's inside" in nooi Studio — the icon on a picked clip, everything found in it (video, picture, sound file; its own seconds
# only), several changes in one job with one price, the engine for real people, a refusal said plainly, versions of the clip,
# picked up after a reload. A real server; a stand-in engine, vision AI (one picture per request) and speech-to-text.
# Run: python3 tests/v375.py (SHOTS=/tmp/dir saves pictures)
import asyncio, hashlib, json, os, re, subprocess, tempfile, time, urllib.request, glob
from PIL import Image, ImageDraw
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT, KPORT = 8877, 8878; B = f"http://localhost:{PORT}"; SH = os.environ.get("SHOTS")
D = tempfile.mkdtemp(prefix="nooi-v375-")
for x in ("data", "media", "eng", "fr"): os.makedirs(D + "/" + x)
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:900]), flush=True)
    if not ok: fails.append(name)
ff = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
# a clip of 8 s: a person walks to the right in front of a place, a red ball beside; 440 Hz, with a "voice" in the middle
bg = Image.open(ROOT + "/public/ex357/" + sorted(os.listdir(ROOT + "/public/ex357"))[3]).convert("RGB").resize((960, 720)).crop((0, 90, 960, 630)); who = Image.open(ROOT + "/public/cast/amina/c-front.webp").convert("RGBA"); who.thumbnail((900, 470)); PW, PH = who.size
def frame(k, n):
    f = bg.copy(); x = int(40 + 360 * k / n); f.paste(who, (x, 540 - PH), who); d = ImageDraw.Draw(f); d.ellipse([780, 380, 900, 500], fill=(214, 40, 40), outline=(120, 16, 16), width=4); return f, [x / 960, (540 - PH) / 540, PW / 960, PH / 540]
N = 8 * 12; WHERE = {}
for i in range(N): f, b = frame(i, N); WHERE[i / 12] = b; f.save(f"{D}/fr/{i:03}.jpg", quality=92)
ff("-framerate", "12", "-i", D + "/fr/%03d.jpg", "-f", "lavfi", "-i", "sine=frequency=440:duration=8", "-af", "volume=-10dB", "-c:v", "libvpx-vp9", "-b:v", "2M", "-deadline", "realtime", "-c:a", "libopus", "-shortest", D + "/walk.webm")
frame(48, N)[0].save(D + "/photo.png"); Image.open(ROOT + "/public/cast/arjun/face.jpg").save(D + "/face.jpg")
ff("-f", "lavfi", "-i", "sine=frequency=262:duration=12", "-ar", "44100", D + "/song.wav")
TOK = "nooi_" + "s" * 32
acct = lambda: {"plan": "studio", "planUntil": 4102444800000, "credits": 90000, "ledger": [], "posts": {}, "accounts": {}, "jobs": {}, "tokens": [{"id": "tk", "name": "t", "hash": hashlib.sha256(TOK.encode()).hexdigest(), "last4": "ssss", "created": 1, "dailyCap": 10000000}]}
json.dump({"users": {"stu": acct()}}, open(D + "/data/db.json", "w"))
MOCK = r'''
import json, sys, re, time, urllib.parse, urllib.request, subprocess, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
P, DIR = int(sys.argv[1]), sys.argv[2]; st = {"reqs": [], "bad": [], "llm": [], "heard": 0, "flags": {}}; LOCK = threading.Lock(); EXT = {}
FF = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
def fetch(u, out): open(out, "wb").write(urllib.request.urlopen(u, timeout=30).read()); return out
def make(tid, model, inp):
    p = str(inp.get("prompt") or ""); out = DIR + "/" + tid; time.sleep(st["flags"].get("slow", 0))
    if re.match(r"elevenlabs/text-to", model): FF("-f", "lavfi", "-i", "sine=frequency=190:duration=1.4", "-af", "volume=2", out + ".mp3"); return ".mp3"
    if re.match(r"elevenlabs/sound-effect", model): FF("-f", "lavfi", "-i", "anoisesrc=d=4:c=pink:a=0.35", out + ".mp3"); return ".mp3"
    if model.startswith("ai-music"): FF("-f", "lavfi", "-i", "sine=frequency=880:duration=30", out + ".mp3"); return ".mp3"
    if model.startswith("bytedance/seedance-2") and inp.get("reference_video_urls"):
        if st["flags"].get("person"): raise Exception("person")
        v = fetch(inp["reference_video_urls"][0], out + "-r.mp4"); d = int(inp.get("duration") or 5)
        FF("-i", v, "-an", "-vf", f"colorchannelmixer=rr=1:gg=0.3:bb=0.3,tpad=stop_mode=clone:stop_duration=15,trim=duration={d},setpts=PTS-STARTPTS", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "20", "-pix_fmt", "yuv420p", out + ".mp4"); return ".mp4"
    if re.match(r"wan/2-7-videoedit|happyhorse/video-edit", model):
        v = fetch(inp["video_url"], out + "-r.mp4"); FF("-i", v, "-vf", "colorchannelmixer=rr=0.3:gg=0.3:bb=1", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "20", "-pix_fmt", "yuv420p", out + ".mp4"); return ".mp4"
    if model.startswith("nano-banana"):
        s = fetch((inp.get("image_input") or inp.get("image_urls"))[0], out + "-i.png"); FF("-i", s, "-vf", "colorchannelmixer=rr=0.3:gg=1:bb=0.3", out + ".png"); return ".png"
    raise Exception("unknown " + model)
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, o, code=200):
        b = json.dumps(o).encode(); self.send_response(code); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        u = urllib.parse.urlparse(self.path); q = urllib.parse.parse_qs(u.query)
        if u.path == "/stats": return self.send(st)
        if u.path == "/flag": st["flags"].update({k: float(v[0]) for k, v in q.items()}); return self.send(st["flags"])
        if u.path == "/health": return self.send({"ok": True, "model": "small"})
        if u.path.startswith("/j/"): return self.send({"state": "done", "lang": "en", "words": [{"s": 1.0, "e": 1.3, "text": "Welcome"}, {"s": 1.35, "e": 1.5, "text": "to"}, {"s": 1.5, "e": 1.7, "text": "my"}, {"s": 1.7, "e": 2.2, "text": "garden."}]})
        if u.path.startswith("/f/"):
            b = open(DIR + "/" + u.path[3:], "rb").read(); self.send_response(200); self.send_header("content-length", str(len(b))); self.end_headers(); return self.wfile.write(b)
        tid = (q.get("taskId") or [""])[0]
        if tid in st["bad"]: return self.send({"code": 200, "data": {"state": "fail", "failMsg": "The input video may contain a real person and can't be used." if st["flags"].get("person") else "engine error"}})
        if tid not in EXT: return self.send({"code": 200, "data": {"state": "generating"}})
        return self.send({"code": 200, "data": {"state": "success", "resultJson": json.dumps({"resultUrls": [f"http://localhost:{P}/f/{tid}{EXT[tid]}"]})}})
    def do_POST(self):
        n = int(self.headers.get("content-length") or 0); raw = self.rfile.read(n); u = urllib.parse.urlparse(self.path)
        if u.path == "/": st["heard"] += 1; return self.send({"id": "h%d" % st["heard"]})
        j = json.loads(raw or b"{}")
        if u.path.endswith("credit"): return self.send({"code": 200, "data": 5})
        if u.path == "/v1/messages":
            c = (j.get("messages") or [{}])[0].get("content"); parts = c if isinstance(c, list) else [{"type": "text", "text": str(c or "")}]; text = " ".join(x.get("text", "") for x in parts if x.get("type") == "text"); say = lambda o: self.send({"content": [{"type": "text", "text": o if isinstance(o, str) else json.dumps(o)}]})
            with LOCK: st["llm"].append(text[:6000])
            if "nooi's analysis team" in text:
                ar = "Arabic" in text; pic = '"boxes"' not in text; ts = [float(x) for x in re.findall(r"(?<![\d.])(\d+(?:\.\d+)?) ?s\b", text)][:12]; F = st["flags"].get("frames", 8); F = int(F); bx = lambda k: [round(0.042 + 0.375 * k / max(1, F - 1), 3), 0.13, %s, 0.86]
                items = [{"kind": "person", "name": "امرأة بثوب أزرق" if ar else "the woman in blue", "en": "a woman in blue clothes", "frames": [0] if pic else list(range(F)), "best": 0, "box": [0.23, 0.13, %s, 0.86] if pic else bx(0), "face": [0.33, 0.2, 0.12, 0.22] if pic else [0.14, 0.2, 0.12, 0.22], "boxes": [bx(k) for k in range(F)], "ideas": ["طبيبة شابة", "رجل ببدلة", "روبوت لامع"] if ar else ["a young doctor", "a man in a suit", "a shiny robot"]},
                         {"kind": "object", "name": "كرة حمراء" if ar else "the red ball", "en": "a red ball", "frames": [0] if pic else [2, 3, 4], "best": 0 if pic else 2, "box": [0.8, 0.69, 0.15, 0.25], "boxes": [[0.8, 0.69, 0.15, 0.25]] * 3, "ideas": ["كرة قدم"] if ar else ["a football", "a pumpkin"]},
                         {"kind": "place", "name": "حديقة" if ar else "the garden", "en": "a garden", "frames": [0] if pic else list(range(F)), "best": 0, "box": [0, 0, 1, 1]}]
                return say({"scene": "امرأة تمشي بجانب كرة حمراء." if ar else "A woman walks past a red ball.", "people": "drawn" if st["flags"].get("drawn") else "real", "items": items, "sounds": [{"id": "s1", "kind": "music", "name": "نغمة ثابتة" if ar else "a steady tone"}]})
            if "nooi's continuity supervisor" in text: n = len(re.findall(r"\n\d+\. ", text)) or 1; return say({"checks": [{"n": i + 1, "done": True, "other": False, "note": "Changed, nothing else moved"} for i in range(n)]})
            if "into natural English" in text: return say("a white cat")
            return say("{}")
        with LOCK: tid = "t%d" % (len(st["reqs"]) + 1); st["reqs"].append({"path": u.path, "body": j, "tid": tid})
        def work():
            try: EXT[tid] = make(tid, j.get("model", ""), j.get("input") or {})
            except Exception as e: st["bad"].append(tid); st.setdefault("err", []).append(str(e)[:200]); EXT[tid] = ".mp4"
        threading.Thread(target=work, daemon=True).start(); return self.send({"code": 200, "data": {"taskId": tid}})
ThreadingHTTPServer(("127.0.0.1", P), H).serve_forever()
''' .replace("%s, 0.86", f"{PW/960:.3f}, 0.86")
open(D + "/mock.py", "w").write(MOCK); mock = subprocess.Popen(["python3", D + "/mock.py", str(KPORT), D + "/eng"])
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "RENDER_", "MINIMAX", "WHISPER"))}
K = f"http://localhost:{KPORT}"
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false", FREE_PERIOD="false", KIE_API_KEY="k", KIE_BASE_URL=K, LLM_BASE_URL=K, LLM_API_KEY="llm", LLM_MODEL="mock", ENGINE134_POLL_MS="300", MIRROR_MEDIA="true", WHISPER_URL=K, AGAIN138_MS="50"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
for _ in range(60):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.3)
stats = lambda: json.loads(urllib.request.urlopen(K + "/stats").read()); flag = lambda q: urllib.request.urlopen(K + "/flag?" + q).read()
def api(p, body=None, tok=TOK):
    r = urllib.request.Request(B + p, data=json.dumps(body).encode() if body is not None else None, headers={"content-type": "application/json", "authorization": "Bearer " + tok})
    try: return json.loads(urllib.request.urlopen(r, timeout=120).read())
    except urllib.error.HTTPError as e: return {"_status": e.code, **json.loads(e.read() or b"{}")}
def probe(f): return json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", f], capture_output=True, text=True).stdout)
def pix(f, t=None):   # the mean colour at a moment
    o = D + "/px.png"; ff(*(["-ss", str(t)] if t is not None else []), "-i", f, "-frames:v", "1", "-vf", "scale=1:1:flags=area", o); return Image.open(o).convert("RGB").getpixel((0, 0))
def tone(f, a, b, hz): r = subprocess.run(["ffmpeg", "-v", "info", "-ss", str(a), "-t", str(b - a), "-i", f, "-af", f"bandpass=f={hz}:width_type=h:w=60,volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr; return float(re.search(r"mean_volume: ([-\d.]+)", r).group(1))
model = lambda x: x["body"].get("model"); inp = lambda x: x["body"].get("input") or {}
M = lambda u: D + "/media/" + u.split("/media/")[-1]
P = "window.__studio.editor.project"
CL = "()=>{const p=window.__studio.editor.project;return p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='media').map(c=>({id:c.id,asset:c.asset,in:c.in,dur:c.dur,start:c.start,vers:(c.vers375||[]).length,src:p.assets[c.asset].src,kind:p.assets[c.asset].kind}))}"
OUT = """()=>{const w=document.querySelector('[data-testid=inside]');if(!w)return null;const R=w.getBoundingClientRect(),bad=[];for(const e of w.querySelectorAll('button,input,textarea,select,b,small,p,label')){const r=e.getBoundingClientRect();if(!r.width||e.closest('.strip,.who,.picks,.in375s,.vers'))continue;if(r.left<R.left-1||r.right>R.right+1)bad.push(e.className+'|'+e.textContent.slice(0,30))}
 return {page:document.documentElement.scrollWidth-innerWidth,bad,noname:[...w.querySelectorAll('button,input,select,textarea')].filter(x=>x.offsetParent&&!(x.textContent.trim()||x.getAttribute('aria-label')||x.closest('label')||x.type==='file')).length,keys:[...w.querySelectorAll('*')].filter(e=>!e.children.length&&/^(in|rp|ai)\\.[a-zA-Z.]+$/.test(e.textContent.trim())).map(e=>e.textContent)}}"""
async def one(pw, lang, w, h, phone):
    b = await pw.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"]); c = await b.new_context(viewport={"width": w, "height": h}, locale=lang, has_touch=phone, is_mobile=phone, device_scale_factor=2 if phone else 1); pg = await c.new_page(); errs = []; tag = f"[{lang} {w}] "; ar = lang == "ar"
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    shot = lambda n: pg.screenshot(path=f"{SH}/{lang}{w}-{n}.png") if SH else asyncio.sleep(0)
    async def fresh(f):
        await pg.goto(f"{B}/studio/?new=1&lang={lang}"); await pg.wait_for_function("window.__studio&&window.__studio.editor.project", timeout=60000); await pg.wait_for_timeout(500)
        await pg.evaluate("()=>window.__studio.ui.set({rail:'media',panelOpen:true})"); await pg.set_input_files("input[type=file][accept*=image]", D + "/" + f)
        await pg.wait_for_function("(n)=>Object.values(window.__studio.editor.project.assets).some(a=>a.name.startsWith(n)&&(a.w||a.kind==='audio')&&(a.duration||a.kind==='image'))", arg=f.split(".")[0], timeout=60000); await pg.wait_for_timeout(1500)
        await pg.evaluate("()=>{const S=window.__studio,a=Object.values(S.editor.project.assets)[0];S.editor.run('t',p=>{p.width=1920;p.height=1080});S.actions.addAsset(a,0);S.editor.select([S.editor.project.tracks.flatMap(t=>t.clips)[0].id])}"); await pg.wait_for_timeout(500)
    async def opened(): await pg.wait_for_selector("[data-testid=inside] .body", timeout=90000); await pg.wait_for_timeout(500)
    tap = lambda s: pg.tap(s) if phone else pg.click(s)
    # ------------ a video, trimmed to seconds 2–6
    await fresh("walk.webm"); await pg.evaluate("()=>window.__studio.editor.run('trim',p=>{const c=p.tracks.flatMap(t=>t.clips)[0];c.in=2;c.dur=4})"); await pg.wait_for_timeout(300)
    ic = pg.locator("[data-testid=inside-open]"); box = await ic.bounding_box() if await ic.count() else None; cb = await pg.locator(".tl .clip,.lane .clip").first.bounding_box()
    if phone: await pg.evaluate("()=>window.__studio.ui.set({panelOpen:false})"); await pg.wait_for_timeout(300); box = await ic.bounding_box()
    hit = await pg.evaluate("()=>{const e=document.querySelector('[data-testid=inside-open]');const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}")
    chk(tag + "a picked clip has the icon on it, it can be tapped", bool(box) and box["width"] >= 28 and hit, [box, cb, hit]); await shot("1-icon")
    n0 = len(stats()["llm"]); heard0 = stats()["heard"]; await tap("[data-testid=inside-open]"); await pg.wait_for_selector("[data-testid=inside]"); await opened(); await shot("2-open")
    rows = await pg.locator("[data-testid=inside] .rw .nm b").all_text_contents(); chk(tag + "everything in it: the person, the ball, the place, the words said, the tone", len(rows) == 5 and any(("امرأة" if ar else "woman") in r for r in rows) and any("garden." in r for r in rows) and any(("نغمة" if ar else "tone") in r for r in rows), rows)
    cut = [f for f in glob.glob(D + "/media/*p375-2000-6000.mp4")]; chk(tag + "only its own four seconds were sent to be looked at", cut and abs(float(probe(cut[0])["format"]["duration"]) - 4) < .15, [cut, os.listdir(D + "/media")[:20]]); chk(tag + "said aloud: heard on our own server, once", stats()["heard"] == heard0 + 1 or lang == "ar", stats()["heard"])
    bx = await pg.locator("[data-testid=in-stage] .bx").count(); strip = pg.locator("[data-testid=inside] .strip button"); ns = await strip.count(); chk(tag + "outlined on the frame, with the moments of the clip", bx >= 1 and ns >= 3, [bx, ns])
    per = pg.locator("[data-testid=in-stage] .bx", has_text="امرأة" if ar else "woman").first; b0 = await per.bounding_box(); await strip.nth(ns - 1).click(); await pg.wait_for_timeout(300); b1 = await per.bounding_box(); chk(tag + "the outline follows the person from moment to moment", b0 and b1 and b1["x"] > b0["x"] + 20, [b0, b1])
    await strip.nth(0).click(); await per.click(position={"x": 20, "y": 40}); await pg.wait_for_selector("[data-testid=in-to]"); await pg.wait_for_timeout(500); o = await pg.evaluate(OUT); chk(tag + "nothing cut off, every control named, no raw key", o and o["page"] <= 0 and not o["bad"] and not o["noname"] and not o["keys"], o); await shot("3-person")
    # the person changed, the ball taken out, another voice for the line: one job, one price
    await tap("[data-testid=in-m-edit]"); await pg.fill("[data-testid=in-to]", "معطف أبيض طويل" if ar else "a long white coat"); await pg.locator(".rw", has_text="كرة حمراء" if ar else "the red ball").locator(".tp").click(); await pg.wait_for_selector(".rw.open [data-testid=in-m-remove]"); await pg.locator(".rw.open [data-testid=in-m-remove]").click()
    ln = pg.locator(".rw", has_text="garden."); await ln.locator(".tp").click(); await pg.select_option("[data-testid=in-voice]", index=2); await pg.wait_for_function("()=>{const e=document.querySelector('[data-testid=in-go]');return e&&!e.disabled}", timeout=15000)
    go = await pg.text_content("[data-testid=in-go]"); pk = await pg.locator("[data-testid=inside] .pk").count(); seg = await pg.locator("[data-testid=inside] footer [aria-pressed=true],[data-testid=inside] footer [aria-checked=true]").all_text_contents(); o = await pg.evaluate(OUT); chk(tag + "three changes, one button; the video shows real people, so their engine is chosen", pk == 3 and "3" in go and any(("حقيقيون" if ar else "Real people") in s for s in seg) and not o["bad"], [go, pk, seg, o]); await shot("4-changes")
    r0 = len(stats()["reqs"]); await tap("[data-testid=in-go]"); await pg.wait_for_selector("[data-testid=in-busy]", timeout=15000); await shot("5-busy"); await tap("[data-testid=in-close]"); chk(tag + "closed while it is made: the icon on the clip shows it", await pg.locator("[data-testid=inside-open].run").count() == 1)
    await pg.wait_for_function("()=>(window.__studio.editor.project.tracks.flatMap(t=>t.clips)[0].vers375||[]).length===2", timeout=240000); L = (await pg.evaluate(CL))[0]; rq = stats()["reqs"][r0:]; ed = [x for x in rq if model(x) == "wan/2-7-videoedit"]; words = inp(ed[0]).get("prompt", "") if ed else ""
    chk(tag + "one edit with both changes in its words, at the engine for real people; the voice made on its own", len(ed) == 1 and "white" in words and "red ball" in words and "video_url" in inp(ed[0]) and not [x for x in rq if str(model(x)).startswith("bytedance")] and len([x for x in rq if "elevenlabs" in str(model(x))]) >= 1, [[model(x) for x in rq], words[:500]])
    f = M(L["src"]); chk(tag + "the clip plays its new version from its own start, same length and place", abs(L["in"]) < .02 and abs(L["dur"] - 4) < .12 and L["start"] == 0 and L["kind"] == "video", L); q = pix(f, 2); chk(tag + "the new picture, with the sound", q[2] > q[0] + 20 and any(s["codec_type"] == "audio" for s in probe(f)["streams"]), [q, probe(f)]); lo = [tone(f, 1.1, 2.0, 190), tone(f, 3, 3.9, 190)]; chk(tag + "the new voice sits where the line was", lo[0] > lo[1] + 15, lo)
    # open again: before / after, checks, back to the original
    await pg.wait_for_timeout(600); await pg.evaluate("()=>{const e=window.__studio.editor;e.select([e.project.tracks.flatMap(t=>t.clips)[0].id])}"); await pg.wait_for_timeout(300); await tap("[data-testid=inside-open]"); await pg.wait_for_selector("[data-testid=in-compare]", timeout=20000); await pg.wait_for_timeout(1500); ck = await pg.locator("[data-testid=inside] .ck li").count(); await shot("6-after"); o = await pg.evaluate(OUT); chk(tag + "before and after, with the supervisor's checks", ck == 2 and await pg.locator("[data-testid=in-ver-1][aria-pressed=true]").count() == 1 and not o["bad"], [ck, o])
    await tap("[data-testid=in-back]"); await pg.wait_for_timeout(400); L2 = (await pg.evaluate(CL))[0]; chk(tag + "back to the original: the same seconds as before", abs(L2["in"] - 2) < .02 and L2["asset"] != L["asset"] and L2["vers"] == 2, L2); await tap("[data-testid=in-ver-1]"); await pg.wait_for_timeout(300); chk(tag + "and forward again", (await pg.evaluate(CL))[0]["asset"] == L["asset"])
    await tap("[data-testid=in-ver-0]"); await opened()
    if not phone and not ar:
        # the other engine refuses real people: said plainly, nothing charged, the clip untouched
        for _ in range(3): 
            x = pg.locator("[data-testid=inside] .pk .x"); 
            if await x.count(): await x.first.click()
        flag("person=1"); await pg.locator(".rw", has_text="the red ball").locator(".tp").click(); await pg.fill("[data-testid=in-to]", "a football"); await pg.locator("[data-testid=inside] footer button", has_text="Closest to the original").click(); await pg.wait_for_function("()=>!document.querySelector('[data-testid=in-go]').disabled", timeout=15000); r0 = len(stats()["reqs"]); await pg.click("[data-testid=in-go]"); await pg.wait_for_selector("[data-testid=in-fail]", timeout=120000); t = await pg.text_content("[data-testid=in-fail]"); await shot("7-refused")
        chk(tag + "Seedance refuses filmed people: which engine takes them, nothing charged, never sent elsewhere by itself", "Real people" in t and "Nothing was charged" in t and {model(x) for x in stats()["reqs"][r0:]} <= {"bytedance/seedance-2"} and (await pg.evaluate(CL))[0]["vers"] == 2, [t, [model(x) for x in stats()["reqs"][r0:]]]); flag("person=0")
        # something marked, something added, a face from a photo (the right to use it is asked), two versions
        await pg.locator("[data-testid=inside] .pk .x").first.click(); await pg.click("[data-testid=in-add]"); s = await pg.locator("[data-testid=in-stage]").bounding_box(); await pg.mouse.move(s["x"] + s["width"] * .5, s["y"] + s["height"] * .1); await pg.mouse.down(); await pg.mouse.move(s["x"] + s["width"] * .7, s["y"] + s["height"] * .3, steps=4); await pg.mouse.up(); await pg.wait_for_selector("[data-testid=in-to]"); await pg.fill("[data-testid=in-to]", "a small bird flying"); await shot("8-added")
        await pg.locator(".rw", has_text="the woman").first.locator(".tp").click(); await pg.click("[data-testid=in-m-face]"); await pg.set_input_files("[data-testid=in-pic]", D + "/face.jpg"); await pg.wait_for_selector(".rw.open .got img", timeout=20000); await pg.wait_for_timeout(900); d0 = await pg.locator("[data-testid=in-go]").is_disabled(); await pg.check("[data-testid=in-ok]"); await pg.locator("[data-testid=inside] footer .o.v button", has_text="2").click(); await pg.locator("[data-testid=inside] footer button", has_text="Real people").click(); await pg.wait_for_function("()=>!document.querySelector('[data-testid=in-go]').disabled", timeout=15000); await shot("9-face"); r0 = len(stats()["reqs"]); await pg.click("[data-testid=in-go]")
        await pg.wait_for_function("()=>(window.__studio.editor.project.tracks.flatMap(t=>t.clips)[0].vers375||[]).length===4", timeout=240000); ed = [x for x in stats()["reqs"][r0:] if "edit" in str(model(x))]; chk(tag + "a new thing and a new face: the right to the photo asked first; two versions of the same edit, the photo sent as the reference", d0 and len(ed) == 2 and all(isinstance(inp(x).get("reference_image"), str) or len(inp(x).get("reference_image") or []) >= 1 for x in ed) and "small bird" in inp(ed[0])["prompt"] and "face" in inp(ed[0])["prompt"], [d0, [(model(x), inp(x)) for x in ed]])
        # undo takes the version out of the clip
        n = (await pg.evaluate(CL))[0]["vers"]; await pg.keyboard.press("Escape"); await pg.evaluate("window.__studio.editor.undo()"); chk(tag + "Escape closes it; undo takes the last version back out", await pg.locator("[data-testid=inside]").count() == 0 and (await pg.evaluate(CL))[0]["vers"] == n - 1)
        cards = await pg.evaluate("['what is in this clip','حلل المقطع','ماذا يوجد في هذا الفيديو','استبدل ما في المقطع','analyse this picture','add a title'].map(q=>window.__studio.mate.understandAll(q).cards.map(c=>c.title).join('+'))"); chk(tag + "the agents know it in both languages", len(set(cards[:5])) == 1 and cards[0] and cards[5] != cards[0], cards)
    elif phone:
        await pg.keyboard.press("Escape"); lab = await pg.evaluate("()=>[...document.querySelectorAll('.clipbar button')].slice(0,3).map(b=>b.textContent)"); chk(tag + "it is the first tool of the phone's clip bar", any("ما بداخله" in x for x in lab), lab)
    # ------------ a picture
    await fresh("photo.png"); await tap("[data-testid=insp-inside]") if not phone else await tap("[data-testid=inside-open]"); await opened(); rows = await pg.locator("[data-testid=inside] .rw").count(); st0 = await pg.locator("[data-testid=inside] .strip").count(); bx = await pg.locator("[data-testid=in-stage] .bx").count(); await pg.locator(".rw", has_text="كرة حمراء" if ar else "the red ball").locator(".tp").click(); await pg.locator(".rw.open .idea .chip").first.click(); await pg.wait_for_function("()=>{const e=document.querySelector('[data-testid=in-go]');return e&&!e.disabled}", timeout=15000); await shot("A-picture"); r0 = len(stats()["reqs"]); await tap("[data-testid=in-go]"); await pg.wait_for_function("()=>(window.__studio.editor.project.tracks.flatMap(t=>t.clips)[0].vers375||[]).length===2", timeout=120000); L = (await pg.evaluate(CL))[0]; q = pix(M(L["src"])); chk(tag + "a picture: its things, one picture job, the new picture in place", rows == 3 and bx == 3 and st0 == 0 and [model(x) for x in stats()["reqs"][r0:]][0].startswith("nano-banana") and L["kind"] == "image" and q[1] > q[0] + 20, [rows, bx, st0, L, q])
    # ------------ a sound file: a reload while it is made
    await fresh("song.wav"); await tap("[data-testid=inside-open]"); await opened(); await shot("B-sound"); kinds = await pg.locator("[data-testid=inside] .rw").count(); await pg.locator("[data-testid=inside] .rw .tp").first.click(); await pg.wait_for_selector("[data-testid=in-to]"); await pg.fill("[data-testid=in-to]", "calm piano"); await pg.wait_for_function("()=>!document.querySelector('[data-testid=in-go]').disabled", timeout=15000); flag("slow=6"); await tap("[data-testid=in-go]"); await pg.wait_for_selector("[data-testid=in-busy]"); await pg.wait_for_timeout(1500)
    await pg.evaluate("()=>window.__studio.save&&window.__studio.save()"); await pg.wait_for_timeout(2500); await pg.goto(f"{B}/studio/?lang={lang}"); ok = True
    try: await pg.wait_for_function("()=>window.__studio&&window.__studio.editor.project&&window.__studio.editor.project.tracks.flatMap(t=>t.clips).some(c=>(c.vers375||[]).length===2)", timeout=120000)
    except Exception: ok = False
    flag("slow=0"); L = await pg.evaluate(CL); f = M(L[0]["src"]) if ok else None; chk(tag + "a sound file: the page reloaded while it was made, the new sound still lands on its clip", ok and L[0]["kind"] == "audio" and L[0]["vers"] == 2 and tone(f, 3, 8, 880) > tone(f, 3, 8, 262), [kinds, L, ok and [tone(f, 3, 8, 880), tone(f, 3, 8, 262)]])
    chk(tag + "no page errors", not errs, errs[:3]); await b.close()
def server_only():
    # a customer: the price first, charged once, an unknown file refused, a part too long refused
    r = api("/v1/inside375", {"src": "https://example.com/x.mp4"}); chk("an address outside this site is refused", r.get("_status") in (400, 403, 404), r)
    import uuid
    bd = uuid.uuid4().hex; body = (f'--{bd}\r\nContent-Disposition: form-data; name="file"; filename="walk.webm"\r\nContent-Type: video/webm\r\n\r\n').encode() + open(D + "/walk.webm", "rb").read() + f"\r\n--{bd}--\r\n".encode()
    rq = urllib.request.Request(B + "/v1/uploads", data=body, headers={"content-type": "multipart/form-data; boundary=" + bd, "authorization": "Bearer " + TOK}); u = json.loads(urllib.request.urlopen(rq).read()); src = "/media/" + (u.get("url") or u["urls"][0]).split("/media/")[-1]
    s = api("/v1/inside375", {"src": src, "part": [2, 6], "lang": "en"}); per = next((i for i in s.get("items", []) if i["kind"] == "person"), {}); chk("a customer's look: free, tracks in the part's own seconds, ideas", s.get("part") == [2, 6] and s.get("people") == "real" and len(per.get("track", [])) >= 3 and max(t[0] for t in per["track"]) <= 4.05 and len(per.get("ideas", [])) == 3 and not [f for f in s if f == "why"], s)
    ch = [{"id": per.get("id"), "to": "a knight"}]; body = {"src": src, "part": [2, 6], "in375": 1, "changes": ch, "lang": "en"}; q1 = api("/v1/replace136/quote", {**body, "eng": "best"}); q2 = api("/v1/replace136/quote", {**body, "eng": "real"}); chk("each engine has its price", q1.get("total", 0) > 0 and q2.get("total", 0) > 0 and q1["total"] != q2["total"], [q1.get("total"), q2.get("total"), q1.get("_status")])
    bad = api("/v1/jobs", {"kind": "video", "meta": {"replace136": {**body, "eng": "real", "changes": [{"id": per.get("id"), "face": True, "pic": "/media/" + per["thumb"].split("/media/")[-1]}]}}}); chk("a face without the right to it is refused before anything is charged", bad.get("_status") == 400 and "right" in bad.get("error", ""), bad)
    before = api("/v1/billing").get("credits"); j = api("/v1/jobs", {"kind": "video", "meta": {"replace136": {**body, "eng": "real"}}}); t0 = time.time(); r = {}
    while time.time() - t0 < 120: 
        r = api("/v1/jobs/" + j.get("id", "x")); 
        if r.get("status") in ("done", "failed"): break
        time.sleep(.5)
    after = api("/v1/billing").get("credits"); chk("made, and charged exactly the price shown", r.get("status") == "done" and before - after == q2["total"], [r.get("status"), r.get("error"), before, after, q2.get("total")])
async def main():
    async with async_playwright() as pw:
        for r in (("en", 1440, 900, False), ("ar", 390, 844, True), ("ar", 1280, 800, False)):
            if os.environ.get("ONLY", f"{r[0]}{r[1]}") == f"{r[0]}{r[1]}" and (r[1] != 1280 or os.environ.get("ONLY")): await one(pw, *r)
try: server_only(); os.environ.get("ONLY") == "server" or asyncio.run(main())
finally:
    srv.terminate(); mock.terminate()
    if fails: print(open(D + "/srv.log").read()[-2500:]); 
print("v375:", "ALL OK" if not fails else fails); raise SystemExit(1 if fails else 0)
