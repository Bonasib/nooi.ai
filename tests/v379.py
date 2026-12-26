#!/usr/bin/env python3
"""v379: a whole video understood (MiniMax watches it and hears who says what), translated knowing the scene and the dialect, dubbed in the
speakers' own voices on MiniMax or in the customer's saved voice, and by itself for every uploaded video in several languages; what YouTube
asks for in one file; what happens inside a clip in nooi Studio. Ports 8886 (site) / 8887 (stand-in MiniMax and text AI).
Run: python3 tests/v379.py (SHOTS=/tmp/dir saves pictures; ONLY=server,page,studio)"""
import asyncio, base64, hashlib, io, json, os, re, subprocess, tempfile, threading, time, urllib.request, urllib.error, zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT, MP = 8886, 8887; B = f"http://localhost:{PORT}"; SH = os.environ.get("SHOTS"); ONLY = (os.environ.get("ONLY") or "server,page,studio").split(",")
D = tempfile.mkdtemp(prefix="nooi-v379-"); fails = []
for x in ("data", "media"): os.makedirs(D + "/" + x)
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:1200]), flush=True)
    if not ok: fails.append(name)
ff = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
pic = lambda n: next(q for q in (ROOT + "/public/cast/" + n + "/" + f for f in ("v-front.webp", "photo.webp", "face.webp", "p-front.webp", "photo.jpg", "face.jpg")) if os.path.exists(q))
VF = "[0:v]scale=640:640:force_original_aspect_ratio=increase,crop=480:540[a];[1:v]scale=640:640:force_original_aspect_ratio=increase,crop=480:540[b];[a][b]hstack,format=yuv420p[v]"
def film(name, secs): ff("-loop", "1", "-framerate", "12", "-t", str(secs), "-i", pic("amina"), "-loop", "1", "-framerate", "12", "-t", str(secs), "-i", pic("daniel"), "-f", "lavfi", "-t", str(secs), "-i", "aevalsrc='0.4*sin(2*PI*200*t)':s=44100", "-filter_complex", VF, "-map", "[v]", "-map", "2:a", "-c:v", "libvpx-vp9", "-b:v", "500k", "-deadline", "realtime", "-cpu-used", "8", "-c:a", "libopus", D + "/" + name)
film("My channel.webm", 24); film("Second video.webm", 8)
SEG = [("S1", .5, 6, "Welcome back to the workshop, I'm Amina."), ("S2", 6.5, 12, "Today I'm fixing her old camera."), ("S1", 12.5, 18, "He says it can't be saved."), ("S2", 18.5, 24, "Look, it works again!")]
ST = {"watch": [], "hear": [], "tts": [], "clone": [], "drop": [], "tr": [], "llm": 0, "lang": "en", "nohear": False, "nowatch": False, "design": 0}
SAW = {"summary": "Two friends repair an old camera at a workbench.", "place": "a small workshop", "tone": "friendly", "language": "en", "people": [{"id": "p1", "look": "woman in a light scarf, on the left", "role": "host", "name": "Amina", "gender": "female", "age": "young"}, {"id": "p2", "look": "man in a dark shirt, on the right", "role": "repairer", "name": "", "gender": "male", "age": "middle"}],
       "scenes": [{"s": 0, "e": 6.2, "what": "Amina greets the viewer and points at the camera."}, {"s": 6.2, "e": 18, "what": "The repairer opens the camera while she watches."}, {"s": "00:18", "e": 99, "what": "The camera lights up and both laugh."}, {"s": 5, "e": 4, "what": "bad"}],
       "speakers": {"0": {"person": "p1", "gender": "female", "seen": True}, "1": {"person": "p2", "gender": "male", "seen": True}, "7": {"person": "p1"}}, "lines": [{"i": 0, "person": "p1"}, {"i": 1, "person": "p2"}, {"i": 2, "person": "p1"}, {"i": 3, "person": "p2"}]}
ARS = {**SAW, "summary": "صديقان يصلحان كاميرا قديمة على طاولة العمل.", "people": [{**SAW["people"][0], "look": "امرأة بوشاح فاتح على اليسار", "role": "المقدّمة", "name": "أمينة"}, {**SAW["people"][1], "look": "رجل بقميص داكن على اليمين", "role": "المصلّح"}], "scenes": [{"s": 0, "e": 6.2, "what": "أمينة تحيّي المشاهد وتشير إلى الكاميرا."}, {"s": 6.2, "e": 18, "what": "المصلّح يفتح الكاميرا وهي تراقبه."}, {"s": 18, "e": 24, "what": "تضيء الكاميرا فيضحكان."}]}
AUD = subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=f=300:d=2", "-f", "mp3", "-"], capture_output=True).stdout
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def j(self, o, c=200): b = json.dumps(o, ensure_ascii=False).encode(); self.send_response(c); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self): self.j({}, 404)
    def do_POST(self):
        b = self.rfile.read(int(self.headers.get("content-length") or 0)); ok = {"base_resp": {"status_code": 0, "status_msg": "success"}}; p = self.path
        if p == "/mm/v1/chat/completions":
            q = json.loads(b); v = q["messages"][0]["content"]; open(D + "/seen.mp4", "wb").write(base64.b64decode(v[0]["video_url"]["url"].split(",")[1])); ST["watch"].append({"model": q["model"], "fps": v[0]["video_url"]["fps"], "text": v[1]["text"], "think": q["thinking"], "auth": self.headers.get("authorization")})
            return self.j({"error": {"message": "server error"}}, 500) if ST["nowatch"] else self.j({**ok, "choices": [{"message": {"content": "<think>hm</think>```json\n" + json.dumps(ARS if "Answer in Arabic" in v[1]["text"] else SAW) + "\n```"}}]})
        if p == "/mm/v1/speech_to_text":
            ST["hear"].append({"lang": self.headers.get("language"), "model": b"asr-1.0" in b, "who": b"verbose_json" in b}); time.sleep(.2)
            return self.j({"type": "error", "error": {"message": "busy"}}, 500) if ST["nohear"] else self.j({"text": "x", "duration": 24, "n_speakers": 2, "segments": [{"id": i, "start": s, "end": e, "speaker": w, "text": t} for i, (w, s, e, t) in enumerate(SEG)]})
        if p == "/mm/v1/t2a_v2": ST["tts"].append(json.loads(b)); return self.j({**ok, "data": {"audio": AUD.hex()}})
        if p == "/mm/v1/files/upload": return self.j({**ok, "file": {"file_id": 900 + len(ST["clone"]), "bytes": len(b)}})
        if p == "/mm/v1/voice_clone": ST["clone"].append(json.loads(b)); return self.j(ok)
        if p == "/mm/v1/delete_voice": ST["drop"].append(json.loads(b)["voice_id"]); return self.j(ok)
        if p == "/mm/v1/voice_design": ST["design"] += 1; return self.j({**ok, "voice_id": "najdi" + str(ST["design"]) + "abc", "trial_audio": AUD.hex()})
        if p == "/mm/v1/get_voice": return self.j({**ok, "system_voice": []})
        if p.startswith("/llm/"):
            q = json.loads(b)["messages"][-1]["content"]; q = q if isinstance(q, str) else " ".join(x.get("text", "") for x in q); ST["llm"] += 1
            if "dubbing translator" in q:
                ST["tr"].append(q); i = q.index("LINES: "); it = json.loads(q[i + 7: q.index("\nReturn", i)]); ar = "into Arabic" in q
                out = {"lines": [{"i": x["i"], "text": ("هلق شوف هذي الجملة " if ar else "Bonjour ") + str(x["i"]), "emotion": "warm"} for x in it], "speakers": {"0": "male", "1": "female"}}
            elif "published on YouTube" in q: ls = re.findall(r"\b([a-z]{2}) = ", q); out = {"posts": {l: {"title": "إصلاح كاميرا قديمة" if l == "ar" else "Réparer un vieil appareil", "description": "وصف قصير." if l == "ar" else "Une courte description.", "tags": ["#camera", "old lens"]} for l in ls}}
            elif "Quality check" in q: out = {"items": [{"i": i, "back": "x", "score": .95} for i in range(4)]}
            else: out = {}
            return self.j({"choices": [{"message": {"role": "assistant", "content": json.dumps(out, ensure_ascii=False)}}]})
        self.j({}, 404)
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", MP), H).serve_forever, daemon=True).start()
TOK = "nooi_" + "s" * 32; t = {"id": "tk", "name": "t", "hash": hashlib.sha256(TOK.encode()).hexdigest(), "last4": "ssss", "created": 1, "dailyCap": 100000}
json.dump({"users": {"stu": {"plan": "studio", "planUntil": 4102444800000, "credits": 5000, "ledger": [], "posts": {}, "accounts": {}, "jobs": {}, "tokens": [t], "voices327": [{"id": "cv_mine01", "vid": "nooiSaved01", "name": "My voice", "engine": "minimax", "gender": "female", "at": 1}],
    "loc": {"old1": {"id": "old1", "type": "dub", "title": "Stopped", "status": "running", "progress": .3, "cost": 40, "created": 1, "targets": ["fr"], "out": {"fr": {"status": "running"}}, "steps": [{"k": "voice", "st": "run"}], "opts": {}, "lines": []}}}}}, open(D + "/data/db.json", "w"))
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVEN", "DASHSCOPE_", "MINIMAX", "WHISPER", "LIPSYNC_", "CAMB"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false", MINIMAX_API_KEY="mm", MINIMAX_BASE_URL=f"http://localhost:{MP}/mm",
    LOCAL_LLM_URL=f"http://localhost:{MP}/llm", LOCAL_LLM_MODEL="t"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
def req(path, body=None, method=None, file=None, tok=TOK):
    h = {"content-type": "application/json", **({"authorization": "Bearer " + tok} if tok else {})}; data = json.dumps(body).encode() if body is not None else None
    if file: bd = "----v"; data = (f"--{bd}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{os.path.basename(file)}\"\r\nContent-Type: video/webm\r\n\r\n").encode() + open(file, "rb").read() + f"\r\n--{bd}--\r\n".encode(); h["content-type"] = "multipart/form-data; boundary=" + bd
    try:
        with urllib.request.urlopen(urllib.request.Request(B + path, data=data, method=method or ("POST" if data is not None else "GET"), headers=h), timeout=120) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
for _ in range(80):
    try: req("/v1/health"); break
    except Exception: time.sleep(.25)
def done(i, tok=TOK, sec=120):
    for _ in range(sec * 3):
        r = req("/v1/localize/" + i, tok=tok)[1]
        if r["status"] in ("complete", "failed"): return r
        time.sleep(.33)
    return r
cr = lambda: req("/v1/billing")[1]["credits"]
probe = lambda f, w="format=duration": subprocess.run(["ffprobe", "-v", "error", "-show_entries", w, "-of", "csv=p=0", f], capture_output=True, text=True).stdout.strip()
def server():
    time.sleep(4.5); r = req("/v1/localize/old1")[1]; chk("a dub stopped by an update: failed, its credits back", r["status"] == "failed" and cr() == 5040, [r["status"], cr()])
    url = req("/v1/uploads", file=D + "/My channel.webm")[1]["url"]; u = re.sub(r"^https?://[^/]+", "", url); c0 = cr()
    q = req("/v1/localize/quote", {"dur": 24, "targets": ["ar"], "opts": {}})[1]; n0 = q["engines"][0]; q2 = req("/v1/localize/quote", {"dur": 24, "targets": ["ar"], "opts": {"voice": "clone", "consent": True, "speakers": 2}})[1]["engines"][0]
    chk("own voices on MiniMax: offered, priced per voice; not without consent", n0["ok"] and q2["ok"] and q2["parts"]["clone"] > 0 and q2["parts"]["clone"] % 2 == 0 and not req("/v1/localize/quote", {"dur": 24, "targets": ["ar"], "opts": {"voice": "clone"}})[1]["engines"][0]["ok"], [n0, q2])
    # the whole video understood, Najdi, natural voices
    s, r = req("/v1/localize", {"src": u, "title": "My channel", "dur": 24, "targets": ["ar"], "opts": {"dialects": {"ar": "najdi"}}}); r = done(r["id"]); W, HR = ST["watch"][-1], ST["hear"][-1]
    chk("dubbed", r["status"] == "complete" and r["out"]["ar"]["status"] == "done", r); chk("MiniMax hears who says what", HR["model"] and HR["who"] and [l["spk"] for l in r["lines"]] == [0, 1, 0, 1], [HR, r["lines"]])
    chk("MiniMax watches the whole video, silent and small, with the words and voices written beside it", W["model"] == "MiniMax-M3" and abs(float(probe(D + "/seen.mp4")) - 24) < 1.2 and "audio" not in probe(D + "/seen.mp4", "stream=codec_type") and "voice 1 | Today I'm fixing" in W["text"] and W["think"] == {"type": "disabled"} and W["auth"] == "Bearer mm", W)
    w = r["watch"]; chk("what happened, who, when: kept and shown, wrong scenes dropped", w["summary"].startswith("Two friends") and len(w["scenes"]) == 3 and w["scenes"][2]["s"] == 18 and w["scenes"][2]["e"] <= 24.2 and w["speakers"]["1"]["person"] == "p2" and "7" not in w["speakers"], w)
    T = ST["tr"][-1]; chk("the translator knows the scene, who speaks and the dialect", "The repairer opens the camera" in T and "voice 0: Amina, host" in T and "Najdi" in T and "from English" in T, T[:2200])
    chk("a neighbour dialect's word is put right (هلق → الحين)", r["out"]["ar"]["lines"][0]["text"].startswith("الحين"), r["out"]["ar"]["lines"][0])
    v = [x["voice_setting"]["voice_id"] for x in ST["tts"][-4:]]; gs = r["out"]["ar"]["voices"]; chk("a native voice of the dialect for each: the woman a woman's voice, the man a man's (seen in the video, not guessed)", all(x.startswith("najdi") for x in v) and len(set(v)) == 2 and gs == {"0": "Noura", "1": "Fahad"}, [v, gs])
    chk("price as shown", c0 - cr() == n0["credits"], [c0 - cr(), n0["credits"]]); chk("title and description in the language", r["post"]["ar"]["title"] == "إصلاح كاميرا قديمة" and r["post"]["ar"]["tags"] == ["camera", "old lens"], r["post"])
    s, z = req(f"/v1/localize/{r['id']}/pack379", {}); f = zipfile.ZipFile(D + z["url"]); chk("one file for YouTube: sound as long as the video, subtitles, title, how to", f.testzip() is None and {"Arabic/sound-ar.m4a", "Arabic/subtitles-ar.srt", "Arabic/title-ar.txt", "READ ME.txt"} == set(f.namelist()), f.namelist())
    open(D + "/s.m4a", "wb").write(f.read("Arabic/sound-ar.m4a")); chk("the sound has the video's length", abs(float(probe(D + "/s.m4a")) - 24) < .3, probe(D + "/s.m4a")); chk("not for someone else", req(f"/v1/localize/{r['id']}/pack379", {}, tok=None)[0] == 404)
    # the speakers' own voices
    c0 = cr(); r = done(req("/v1/localize", {"src": u, "title": "t", "dur": 24, "targets": ["fr"], "opts": {"voice": "clone", "consent": True, "speakers": 2}})[1]["id"]); ids = [x["voice_id"] for x in ST["clone"]]
    chk("each speaker's own voice made on MiniMax, used, then deleted", len(ids) == 2 and all(i.startswith("nooi") for i in ids) and [x["voice_setting"]["voice_id"] for x in ST["tts"][-4:]] .count(ids[0]) == 2 and sorted(ST["drop"]) == sorted(ids) and r["out"]["fr"]["voices"] == {"0": "own voice", "1": "own voice"}, [ids, ST["drop"], r["out"]["fr"].get("voices"), r["out"]["fr"].get("error")])
    p2 = req("/v1/localize/quote", {"dur": 24, "targets": ["fr"], "opts": {"voice": "clone", "consent": True, "speakers": 2}})[1]["engines"][0]; chk("charged what was shown", c0 - cr() == p2["credits"], [c0 - cr(), p2["credits"]])
    n = len(ST["clone"]); c0 = cr(); r = done(req("/v1/localize", {"src": u, "title": "t", "dur": 24, "targets": ["fr"], "opts": {"voice": "clone", "consent": True}})[1]["id"]); vs = r["out"]["fr"]["voices"]; chk("one voice paid → the main speaker's kept, the other gets a natural one, and it says so", len(ST["clone"]) == n + 1 and list(vs.values()).count("own voice") == 1 and r["note"] == "others", [vs, r["note"]])
    # the saved voice
    r = done(req("/v1/localize", {"src": u, "title": "t", "dur": 24, "targets": ["fr"], "opts": {"voice": "mine", "cv": "cv_mine01"}})[1]["id"]); u4 = [x["voice_setting"]["voice_id"] for x in ST["tts"][-4:]]; chk("my saved voice speaks for one of them, nothing cloned again", u4.count("nooiSaved01") == 2 and len(ST["clone"]) == n + 1 and "My voice" in r["out"]["fr"]["voices"].values(), [u4, r["out"]["fr"]])
    # when watching or hearing fails, the dub is still made
    ST["nowatch"] = True; r = done(req("/v1/localize", {"src": u, "title": "t", "dur": 24, "targets": ["fr"], "opts": {}})[1]["id"]); chk("couldn't watch → still dubbed", r["status"] == "complete" and r["watch"] is None and next(x["st"] for x in r["steps"] if x["k"] == "watch") == "skip", r["steps"]); ST["nowatch"] = False
    ST["nohear"] = True; c0 = cr(); r = done(req("/v1/localize", {"src": u, "title": "t", "dur": 24, "targets": ["fr"], "opts": {}})[1]["id"]); chk("couldn't hear at all → failed, nothing charged", r["status"] == "failed" and cr() == c0, [r["status"], r["error"], cr() - c0]); ST["nohear"] = False
    # by itself
    chk("automatic: off at first, needs a language", req("/v1/localize/auto379")[1]["on"] is False and req("/v1/localize/auto379", {"on": True, "langs": []}, "PUT")[0] == 400)
    s, a = req("/v1/localize/auto379", {"on": True, "langs": ["ar", "en", "fr"], "cap": 30, "opts": {"dialects": {"ar": "najdi"}, "qa": False}}, "PUT"); chk("switched on, kept on the account", s == 200 and a["on"] and req("/v1/localize/auto379")[1]["langs"] == ["ar", "en", "fr"], a)
    s, k = req("/v1/localize/auto379/run", {"src": u, "title": "One"}); chk("over the limit → the price is asked first, nothing starts", k.get("ask") and k["total"] > 30, k)
    c0 = cr(); s, r = req("/v1/localize/auto379/run", {"src": u, "title": "One", "yes": True}); s2, r2 = req("/v1/localize/auto379/run", {"src": u, "title": "Two", "yes": True}); s3, r3 = req("/v1/localize/auto379/run", {"src": u, "title": "Three", "yes": True}); chk("three videos at once: two made, the third waits", [r["status"], r2["status"], r3["status"]] == ["running", "running", "queued"], [r, r2, r3])
    r, r3 = done(r["id"]), done(r3["id"]); chk("every language made by itself; the one it is already in is left out", r["status"] == "complete" and r["auto"] and r["targets"] == ["ar", "fr"] and r3["status"] == "complete", [r["status"], r["targets"], r3["status"], r3["error"]]); done(r2["id"])
    chk("the left-out language isn't charged", (c0 - cr()) < 3 * k["total"], [c0 - cr(), k["total"]]); req("/v1/localize/auto379", {"on": False, "langs": ["ar"]}, "PUT"); chk("off → nothing by itself", req("/v1/localize/auto379/run", {"src": u})[0] == 400)
SCAN = """()=>{const W=innerWidth,b=[];document.querySelectorAll('#main .edgrid *').forEach(e=>{const r=e.getBoundingClientRect();if(!r.width||getComputedStyle(e).visibility==='hidden')return;let p=e.parentElement,h=0;while(p&&p.id!=='main'){const o=getComputedStyle(p).overflowX;if(o==='auto'||o==='scroll'||o==='hidden'){h=1;break}p=p.parentElement}if(!h&&(r.right>W+1||r.left<-1))b.push(e.className||e.tagName)});return[document.documentElement.scrollWidth>W+1,b.slice(0,6)]}"""
async def page():
    n = len(ST["watch"])
    async with async_playwright() as p:
        for lang, w, h, th in (("en", 1366, 900, "dark"), ("ar", 390, 844, "light")):
            br = await p.chromium.launch(); cx = await br.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700, device_scale_factor=2 if w < 700 else 1); pg = await cx.new_page(); er = []; pg.on("pageerror", lambda e: er.append(str(e)[:300])); E = pg.evaluate
            await pg.goto(B + "/"); await pg.wait_for_timeout(1500); await E("([l,t])=>{S.langAsked=true;S.lang=l;S.theme=t;document.getElementById('langsug')?.remove();S.user={name:'T',method:'google'};AU.showAuth=false;S.subs=defaultSubs();S.subs.srcLang='auto';S.subs.tab='dub';S.subs.dub.langs=['ar','fr'];S.loc.sel=null;applyTheme();go('subs');renderAll()}", [lang, th])
            await pg.wait_for_selector("#au379 .switch:not([disabled])", timeout=15000); await pg.click("#au379 .switch"); await pg.wait_for_selector("#au379.on"); chk(f"{lang} {w}: automatic dubbing switched on", (await E("()=>API.req('/v1/localize/auto379')"))["langs"] == ["ar", "fr"])
            await pg.click("[data-act=langs379]"); await pg.fill("#lsq379", "اسبان" if lang == "ar" else "span"); chk(f"{lang} {w}: the search finds the language", await E("()=>[...document.querySelectorAll('.lsl379 button')].filter(b=>b.offsetParent).map(b=>b.dataset.code)") == ["es"]); await pg.click("[data-act=lang379][data-code=es]"); SH and await pg.screenshot(path=f"{SH}/langs-{lang}.png"); await pg.click("[data-act=langsok379]"); await pg.wait_for_timeout(1600); chk(f"{lang} {w}: another language picked → kept for the next upload", "es" in (await E("()=>API.req('/v1/localize/auto379')"))["langs"]); await pg.click("[data-act=dub-lang][data-code=es]"); await pg.wait_for_timeout(1600)
            # the calm page: three closed lines, the dialect among them, the button in sight without scrolling to it, the site's own credits drawing
            c = await E("()=>[[...document.querySelectorAll('.rh379')].map(b=>b.dataset.v+b.getAttribute('aria-expanded')),document.querySelectorAll('.fm379 .tile').length,!!document.querySelector('#locq .locrow')]"); chk(f"{lang} {w}: dialect, voices and more, closed", c == [["diafalse", "voicefalse", "morefalse"], 0, True], c)
            await pg.click(".rh379[data-v=dia]"); await pg.click('.rb379 [data-set="subs.dub.dialect"][data-val=egy]'); await pg.wait_for_timeout(300); chk(f"{lang} {w}: a dialect picked, its line stays open", await E("()=>S.subs.dub.dialect==='egy'&&locOpts().dialects.ar==='egy'&&document.querySelector('.rh379[data-v=dia]').getAttribute('aria-expanded')==='true'"))
            if SH: await pg.screenshot(path=f"{SH}/dialect-{lang}.png")
            await pg.click(".rh379[data-v=more]"); await pg.wait_for_timeout(200); SH and await pg.screenshot(path=f"{SH}/more-{lang}.png"); s = await E(SCAN); chk(f"{lang} {w}: more options fit", not s[0] and not s[1], s); await pg.click(".rh379[data-v=more]")
            bt = await E("()=>{scrollTo(0,0);document.querySelector('#main').scrollTop=0;const r=document.querySelector('#locgo').getBoundingClientRect();return[r.top,r.bottom,innerHeight]}"); chk(f"{lang} {w}: the button is in sight", bt[0] > 0 and bt[1] <= bt[2], bt)
            if SH: await pg.screenshot(path=f"{SH}/form-{lang}.png")
            if SH: await E("()=>{document.documentElement.dataset.theme='light'}"); await pg.wait_for_timeout(500); await pg.screenshot(path=f"{SH}/light-{lang}.png", full_page=False); await E("()=>applyTheme()")
            was = await E("()=>LOCD.items.length"); await pg.set_input_files("#au379 input[type=file]", [D + "/My channel.webm", D + "/Second video.webm"])
            ok = False
            for _ in range(240):
                st = await E("()=>LOCD.items.filter(r=>r.auto).map(r=>r.status)")
                if len(st) >= was + 2 and all(x == "complete" for x in st): ok = True; break
                await pg.wait_for_timeout(500)
            chk(f"{lang} {w}: two videos uploaded, both dubbed by themselves", ok, st); await E("()=>{const r=LOCD.items.filter(x=>x.auto&&x.title==='My channel')[0];S.loc.sel=r.id;renderView();const d=document.querySelector('.saw379');if(d)d.open=true}"); await pg.wait_for_timeout(700)
            t = await E("()=>[document.querySelectorAll('.saw379 ol li').length,document.querySelectorAll('.post379').length,!!document.querySelector('[data-act=pack379]'),[...document.querySelectorAll('.locout .spread b')].length]"); chk(f"{lang} {w}: what it understood, titles, the YouTube file", t == [3, 1, True, 0], t); await pg.click('#locruns [data-act=out379][data-l=fr]'); await pg.wait_for_timeout(300); chk(f"{lang} {w}: a tab per language, one player", await E("()=>[document.querySelectorAll('#locruns [data-act=out379]').length,document.querySelectorAll('#locruns video.locvid').length,document.querySelector('.locout').dataset.l]") == [2, 1, "fr"]); await pg.click('#locruns [data-act=out379][data-l=ar]'); await E("()=>{document.querySelector('.saw379').open=true;document.querySelector('.mr379').open=true}"); s = await E(SCAN); chk(f"{lang} {w}: nothing past the screen", not s[0] and not s[1], s)
            async with pg.expect_download(timeout=20000) as dl: await E("()=>document.querySelector('[data-act=pack379]').click()")
            chk(f"{lang} {w}: the file downloads", (await dl.value).suggested_filename.endswith(".zip"))
            if SH: await E("()=>document.querySelector('#au379').scrollIntoView({block:'start'})"); await pg.wait_for_timeout(300); await pg.screenshot(path=f"{SH}/auto-{lang}.png"); await E("()=>document.querySelector('#locruns').scrollIntoView({block:'start'})"); await pg.wait_for_timeout(500); await pg.screenshot(path=f"{SH}/done-{lang}.png")
            await E("()=>{hfSheet;return auStart379('/media/none.webm','x').catch(()=>{})}"); await E("()=>document.querySelector('#au379 .switch').click()"); await pg.wait_for_timeout(600); chk(f"{lang} {w}: switched off again", (await E("()=>API.req('/v1/localize/auto379')"))["on"] is False)
            u = await E("()=>LOCD.items[0].src.replace(/^https?:\\/\\/[^/]+/,'')"); await pg.goto(B + "/?view=subs&dub=" + u + "&t=From+the+editor&d=24"); await pg.wait_for_timeout(3500); chk(f"{lang} {w}: from the editor's export straight to dubbing", await E("()=>S.view==='subs'&&S.subs.tab==='dub'&&!!subsMedia()"), await E("()=>[S.view,S.subs.src,location.search]"))
            chk(f"{lang} {w}: no script errors", not er, er); await br.close()
        # a client link that is gone shows only that
        br = await p.chromium.launch(); pg = await br.new_page(); await pg.goto(B + "/review/nothere"); await pg.wait_for_timeout(1200); chk("a removed client link shows no player or note form", not await pg.is_visible("#m") and await pg.is_visible("#gone")); await br.close()
async def studio():
    url = req("/v1/uploads", file=D + "/My channel.webm", tok=None)[1]["url"]; s, r = req("/v1/inside375", {"src": url, "lang": "en"}, tok=None); chk("What's inside: the clip watched from beginning to end", s == 200 and r.get("story", "").startswith("Two friends") and len(r["moments"]) == 3, r); n = len(ST["watch"]); req("/v1/inside375", {"src": url, "lang": "en"}, tok=None); chk("looked at once, kept", len(ST["watch"]) == n)
    async with async_playwright() as p:
        br = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"]); pg = await br.new_page(viewport={"width": 1366, "height": 820}); er = []; pg.on("pageerror", lambda e: er.append(str(e)[:300])); await pg.goto(B + "/studio/?new=1&lang=en"); await pg.wait_for_function("()=>window.__studio", timeout=60000); await pg.wait_for_timeout(1500)
        await pg.set_input_files("input[type=file]", D + "/My channel.webm"); await pg.wait_for_function("()=>Object.keys(window.__studio.editor.project.assets).length>0", timeout=60000); await pg.wait_for_timeout(2500)
        await pg.evaluate("()=>{const e=window.__studio.editor,a=Object.values(e.project.assets)[0];if(!e.project.tracks.some(t=>t.clips.length))window.__studio.actions.addAsset(a,0)}"); await pg.wait_for_timeout(1500); await pg.evaluate("()=>{const e=window.__studio.editor;e.select([e.project.tracks.flatMap(t=>t.clips)[0].id])}"); await pg.wait_for_timeout(600)
        SH and await pg.screenshot(path=SH + "/st0.png"); await pg.click("[data-testid=inside-open]"); await pg.wait_for_selector("[data-testid=in-happens]", timeout=90000); await pg.click("[data-testid=in-happens] summary"); await pg.wait_for_timeout(300); chk("the window lists what happens, scene by scene", await pg.locator("[data-testid=in-happens] li").count() == 3); await pg.locator("[data-testid=in-happens] li button").nth(2).click()
        if SH: await pg.screenshot(path=f"{SH}/inside.png")
        chk("studio: no script errors", not er, er); await br.close()
try:
    if "server" in ONLY: server()
    if "page" in ONLY: asyncio.run(page())
    if "studio" in ONLY: asyncio.run(studio())
except Exception as e: import traceback; traceback.print_exc(); fails.append(str(e))
finally: srv.terminate()
if fails: print(open(D + "/srv.log").read()[-2500:])
print("v379: " + ("ALL OK" if not fails else f"{len(fails)} FAILED: " + " | ".join(fails))); raise SystemExit(1 if fails else 0)
