# v373: the voice cloning studio.
#  · the reading scripts: every language's lines cover all of its listed sounds; Arabic covers all 28 letters, the long vowels, shadda,
#    tanween, qalqala; was the line said (letters compared, marks and spelling variants ignored); the pronunciation dictionary.
#  · the ear (on the device): clean / noisy / broken / quiet / silent takes told apart, the takes joined at one loudness.
#  · server: the take heard on our own server, a clone made from a clean recording (no noise reduction, its own line as the prompt, its
#    language), the hardest-line test with a second try for words that failed, Arabic written with its vowels, the dictionary in
#    voice-overs, the Voice page's jobs and talking avatars with the cloned voice, an engine voice id from outside refused.
#  · v374: the engine on our own server is named (Voice page, New drops, cloning studio) — only while it runs.
#  · the page: English computer (a fake microphone reads the lines) and Arabic phone.
import asyncio, io, json, math, os, random, struct, subprocess, tempfile, threading, time, urllib.parse, urllib.request, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8875; MP = 8876; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v373-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]), flush=True)
    if not ok: fails.append(name)
# ---- a voice-like sound: a buzz in syllables, then quiet (amp = loudness, hiss = the room)
def voice(path, secs=5.0, quiet=2.4, amp=.3, hiss=.0005, loops=1, rate=48000):
    random.seed(4); out = []
    for _ in range(loops):
        for i in range(int((secs + quiet) * rate)):
            t = i / rate; e = 0 if t < .5 or t > .5 + secs else max(0, math.sin(math.pi * ((t - .5) * 4 % 1))) ** .6 * (0 if int((t - .5) * 4) % 7 == 6 else 1); f = 130 + 25 * math.sin(t * 2.2)
            v = sum(math.sin(2 * math.pi * f * k * t) / k for k in (1, 2, 3, 5)) * amp * e + random.uniform(-hiss, hiss); out.append(max(-1, min(1, v)))
    w = wave.open(path, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(b"".join(struct.pack("<h", int(x * 32767)) for x in out)); w.close()
voice(D + "/clean.wav"); voice(D + "/noisy.wav", hiss=.12); voice(D + "/clip.wav", amp=3); voice(D + "/low.wav", amp=.006, hiss=.00002); voice(D + "/none.wav", amp=0); voice(D + "/mic.wav", secs=4.2, quiet=2.6)
NODE = r'''
import * as S from "%s/public/voice373/scripts.js"; import * as E from "%s/public/voice373/ear.js"; import fs from "fs";
const rd=(f)=>{const b=fs.readFileSync(f),n=(b.length-44)/2,a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=b.readInt16LE(44+i*2)/32768;return a};
const o={n:Object.keys(S.LANGS373).length,bad:[],ar:S.allSounds("ar").map(x=>x[1])};
for(const k in S.LANGS373){const L=S.LANGS373[k];if(S.coverage(k,L.lines.map((_,i)=>i)).pct!==100||L.n.length!==3||!L.hard||L.lines.length<3)o.bad.push(k)}
o.quick=S.coverage("ar",S.bestOrder("ar").slice(0,5)).pct;
o.m=[S.match373("ضَحِكَ الْقَاضِي حِينَ ظَهَرَ الْغُلَامُ","ضحك القاضي حين ظهر الغلام"),S.match373("ضَحِكَ الْقَاضِي حِينَ ظَهَرَ الْغُلَامُ","ضحك الرجل حين"),S.match373("Hello there, my friend","hello there my friend"),S.match373("四是四，十是十","四是四十是十")];
o.say=[S.sayAs373("مرحباً بكم في نوي وبنوي والدرعية",{"نوي":"نُوِي","الدرعية":"الدِّرعِيّة"}),S.sayAs373("Try nooi, not nooish",{nooi:"noo-ee"})];
o.rep=Object.fromEntries(["clean","noisy","clip","low","none"].map(k=>[k,E.analyse(rd("%s/"+k+".wav"),48000,60)]));
const a=rd("%s/clean.wav"),r=o.rep.clean,j=E.assemble([{a,rate:48000,...r},{a:a.map(x=>x*.3),rate:48000,...r,level:r.level-10.5}]);
const rms=([s,e])=>{let t=0,n=0;for(let i=Math.floor(s*j.rate);i<e*j.rate;i++){t+=j.a[i]**2;n++}return Math.sqrt(t/n)};o.join={len:j.a.length/j.rate,k:rms(j.at[0])/rms(j.at[1]),said:r.end-r.start};o.grade=[E.grade([r]),E.grade([o.rep.noisy])];
console.log(JSON.stringify(o));''' % (ROOT, ROOT, D, D)
open(D + "/t.mjs", "w").write(NODE); r = subprocess.run(["node", D + "/t.mjs"], capture_output=True, text=True); N = json.loads(r.stdout or "{}") if r.returncode == 0 else {}
chk("40+ languages, each script covers all of its sounds and has a hardest line", N and N["n"] >= 40 and not N["bad"], [N.get("bad"), r.stderr[-400:]])
chk("Arabic: every letter by where it is made, long vowels, shadda, tanween, qalqala", all(c in N["ar"] for c in "ءبتثجحخدذرزسشصضطظعغفقكلمنهوي") and {"ـِي", "ـُو", "ـَا", "ـّ", "ـًـٌـٍ", "قلقلة"} <= set(N["ar"]), N["ar"])
chk("the quick reading (5 lines) already holds 95% of them", N["quick"] >= 95, N["quick"])
chk("said right / wrong: marks don't matter, missing words are named, Chinese letter by letter", N["m"][0]["score"] == 100 and N["m"][1]["score"] < 75 and "الْقَاضِي" in N["m"][1]["missed"] and N["m"][2]["score"] == 100 and N["m"][3]["score"] == 100, N["m"])
chk("the dictionary: whole words, with و / ب written onto them", N["say"][0] == "مرحباً بكم في نُوِي وبنُوِي والدِّرعِيّة" and N["say"][1] == "Try noo-ee, not nooish", N["say"])
R = N["rep"]; chk("clean, noisy, broken, silent and too quiet are told apart", R["clean"]["ok"] and not R["clean"]["bad"] and "noise" in R["noisy"]["bad"] and "clip" in R["clip"]["bad"] and "silent" in R["none"]["bad"] and set(R["low"]["bad"]) & {"low", "silent"}, R)
chk("the voice's start and end found", .3 < R["clean"]["start"] < .7 and 5.2 < R["clean"]["end"] < 6, R["clean"])
chk("takes joined: silence cut, one loudness", N["join"]["len"] < 2 * N["join"]["said"] + 1 and .85 < N["join"]["k"] < 1.18, N["join"]); chk("a clean recording is graded above a noisy one", N["grade"][0] > 70 > N["grade"][1], N["grade"])

ST = {"tts": [], "clone": [], "up": [], "wav": [], "llm": [], "lips": [], "hear": [], "bad_once": True}
AUD = subprocess.run(["ffmpeg", "-v", "error", "-i", D + "/clean.wav", "-f", "mp3", "-b:a", "96k", "-"], capture_output=True).stdout
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def j(self, o, c=200): b = json.dumps(o, ensure_ascii=False).encode(); self.send_response(c); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path.startswith("/j/"): return self.j({"state": "done", "lang": "ar", "words": [{"s": i, "e": i + 1, "text": w} for i, w in enumerate((ST["hear"].pop(0) if ST["hear"] else "").split())]})
        self.j({}, 404)
    def do_POST(self):
        b = self.rfile.read(int(self.headers.get("content-length") or 0)); ok = {"base_resp": {"status_code": 0, "status_msg": "success"}}; p = self.path
        if p == "/mm/v1/get_voice": return self.j({**ok, "system_voice": [{"voice_id": "Arabic_CalmMan", "voice_name": "Calm man"}]})
        if p == "/mm/v1/t2a_v2": ST["tts"].append(json.loads(b)); return self.j({**ok, "data": {"audio": AUD.hex()}})
        if p == "/mm/v1/files/upload": ST["up"].append("prompt_audio" if b"prompt_audio" in b[:400] else "voice_clone"); return self.j({**ok, "file": {"file_id": 700 + len(ST["up"])}})
        if p == "/mm/v1/voice_clone":
            m = json.loads(b); ST["clone"].append(m); return self.j(ok)
        if p == "/mm/v1/delete_voice": return self.j(ok)
        if p == "/lips": ST["lips"].append(json.loads(b)); return self.j({"status": "succeeded", "output_url": f"http://localhost:{MP}/x.mp4"})
        if p.startswith("/llm/"):
            q = json.loads(b)["messages"][-1]["content"]; ST["llm"].append(q)
            if "tashkeel) to each line" in q: it = json.loads(q[q.index("LINES: ") + 7: q.index("\nReturn")]); out = {"lines": [{"i": x["i"], "text": x["text"].replace("مرحبا", "مَرْحَبًا").replace("العالم", "الْعَالَمُ")} for x in it]}
            elif "mispronounced" in q: out = {"words": {w: w + "ْ" for w in json.loads(q[q.index("["): q.index("]") + 1])}}
            elif "LINES: " in q: i = q.rfind("LINES: "); it = json.loads(q[i + 7: q.index("\n", i)]); out = {"lines": [{"i": x["i"], "text": x["text"], "emotion": "warm"} for x in it]}
            else: out = {}
            return self.j({"choices": [{"message": {"role": "assistant", "content": json.dumps(out, ensure_ascii=False)}}]})
        if p.startswith("/?lang="):
            with wave.open(io.BytesIO(b)) as f: ST["wav"].append([p, f.getframerate(), f.getnchannels(), f.getnframes() / f.getframerate()])
            return self.j({"id": "j1"})
        self.j({}, 404)
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", MP), H).serve_forever, daemon=True).start()
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVEN", "DASHSCOPE_", "MINIMAX", "WHISPER", "LIPSYNC_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false", MINIMAX_API_KEY="mm", MINIMAX_BASE_URL=f"http://localhost:{MP}/mm",
    WHISPER_URL=f"http://127.0.0.1:{MP}", LOCAL_LLM_URL=f"http://localhost:{MP}/llm", LOCAL_LLM_MODEL="t", LIPSYNC_API_URL=f"http://localhost:{MP}/lips", LIPSYNC_API_KEY="lp"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
def req(path, body=None, method=None, raw=None, file=None):
    h = {"content-type": "application/octet-stream" if raw else "application/json"}; data = raw or (json.dumps(body).encode() if body is not None else None)
    if file: bd = "----v"; data = (f"--{bd}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{os.path.basename(file)}\"\r\nContent-Type: audio/wav\r\n\r\n").encode() + open(file, "rb").read() + f"\r\n--{bd}--\r\n".encode(); h["content-type"] = "multipart/form-data; boundary=" + bd
    try:
        with urllib.request.urlopen(urllib.request.Request(B + path, data=data, method=method or ("POST" if data is not None else "GET"), headers=h), timeout=120) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
for _ in range(80):
    try: req("/v1/health"); break
    except Exception: time.sleep(.25)
def server():
    s, r = req("/v1/voice373"); chk("the studio's settings", s == 200 and r["hear"] and r["tune"] and r["dict"] == [], r)
    ST["hear"] = ["أهلا وسهلا بكم"]; w = io.BytesIO(); f = wave.open(w, "wb"); f.setnchannels(1); f.setsampwidth(2); f.setframerate(16000); f.writeframes(b"\1\0" * 32000); f.close()
    s, r = req("/v1/voice373/check?lang=ar&text=" + urllib.parse.quote("أَهْلًا وَسَهْلًا بِكُمْ"), raw=w.getvalue()); chk("a take heard on our own server and compared with its line", s == 200 and r["score"] == 100 and ST["wav"][-1][1:3] == [16000, 1] and "lang=ar" in ST["wav"][-1][0], [r, ST["wav"]])
    s, r = req("/v1/voice373/check?lang=xx&text=a", raw=w.getvalue()); chk("an unknown language refused (Arabic too)", s == 400 and r.get("errorAr"), r)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-stream_loop", "3", "-i", D + "/clean.wav", D + "/long.wav"], check=True); s, up = req("/v1/uploads", file=D + "/long.wav")
    s, r = req("/v1/voice/clones327", {"url": up["url"], "name": "Faisal", "gender": "male", "consent": True, "langs": ["ar", "ar-najdi", "x!"], "clean": True, "grade": 91.4, "line": {"from": .5, "to": 5.2, "text": "أهلا وسهلا"}}); c = r.get("clone", {}); m = ST["clone"][-1] if ST["clone"] else {}
    chk("the clone: no noise reduction on a clean recording, its language, one line with its exact words", s == 200 and m.get("need_noise_reduction") is False and m.get("language_boost") == "Arabic" and m.get("clone_prompt", {}).get("prompt_text") == "أهلا وسهلا" and ST["up"] == ["voice_clone", "prompt_audio"], [r, m, ST["up"]])
    chk("its languages and grade are kept, no engine id shown", c.get("langs") == ["ar", "ar-najdi"] and c.get("grade") == 91 and "vid" not in c, c); vid = m.get("voice_id")
    hard = "ضَحِكَ الْقَاضِي حِينَ ظَهَرَ الْغُلَامُ خَلْفَ الصَّخْرَةِ، وَعَطَسَ الْحِصَانُ ثَلَاثًا."; good = "ضحك القاضي حين ظهر الغلام خلف الصخرة وعطس الحصان ثلاثا"
    ST["hear"] = ["ضحك القاضي حين ظهر الولد خلف الباب وعطس الحصان ثلاثا", good]; n = len(ST["tts"]); s, r = req("/v1/voice373/test", {"id": c["id"], "lang": "ar"}); t = ST["tts"][n:]
    chk("the test says the hardest line with the clone; failed words tried another way, the better way kept", s == 200 and r["score"] == 100 and r["tuned"] >= 1 and len(t) == 2 and t[0]["voice_setting"]["voice_id"] == vid and t[0]["text"] != t[1]["text"], [r, [x["text"] for x in t]])
    n = len(ST["tts"]); s, r2 = req("/v1/voice373/test", {"id": c["id"], "lang": "ar"}); chk("asked again: the kept answer, nothing spoken twice", r2["url"] == r["url"] and len(ST["tts"]) == n, r2)
    ST["hear"] = ["yang lain"]; s, r = req("/v1/voice373/test", {"id": c["id"], "lang": "sv"}); chk("another language, told to the engine by its name", s == 200 and ST["tts"][-1]["language_boost"] == "Swedish", [r, ST["tts"][-1]])
    s, r = req("/v1/voice373/dict", {"words": [{"w": "نوي", "say": "نُوِي"}, {"w": "نُوي", "say": "x"}, {"w": "", "say": "y"}, {"w": "<b>Riyadh</b>", "say": "ree-yaadh"}]}, method="PUT"); chk("the dictionary: cleaned, one entry a word", s == 200 and [x["w"] for x in r["dict"]] == ["نوي", "bRiyadh/b"], r)
    n = len(ST["tts"]); s, r = req("/v1/voice/natural", {"lines": [{"text": "مرحبا بكم في نوي يا العالم", "speaker": 0}], "lang": "ar", "dialect": "msa", "voices": {"0": c["id"]}}); t = ST["tts"][-1]["text"]
    chk("a voice-over with the clone: Arabic with its vowels, the customer's word their way", s == 200 and "مَرْحَبًا" in t and "نُوِي" in t and ST["tts"][-1]["voice_setting"]["voice_id"] == vid, t); chk("the captions keep the plain words", r["lines"][0]["text"] == "مرحبا بكم في نوي يا العالم", r.get("lines"))
    def job(b):
        s, j = req("/v1/jobs", b)
        for _ in range(60):
            s2, k = req("/v1/jobs/" + str(j.get("id")))
            if k.get("status") in ("done", "failed"): return k
            time.sleep(.3)
        return j
    n = len(ST["tts"]); job({"kind": "voice", "prompt": "مرحبا من نوي", "meta": {"lang": "ar", "cloneVoice": {"id": c["id"]}, "mmVoice": "SomeoneElse_1"}}); t = ST["tts"][n:]; chk("the Voice page's voice-over speaks with the cloned voice (it never did), the dictionary too", t and t[0]["voice_setting"]["voice_id"] == vid and "نُوِي" in t[0]["text"], t)
    n = len(ST["tts"]); job({"kind": "voice", "prompt": "مرحبا", "meta": {"lang": "ar", "mmVoice": "SomeoneElse_1"}}); t = ST["tts"][n:]; chk("an engine voice id sent from outside is never used", t and t[0]["voice_setting"]["voice_id"] != "SomeoneElse_1", t)
    s, img = req("/v1/uploads", file=D + "/none.wav"); n = len(ST["tts"]); job({"kind": "lipsync", "prompt": "مرحبا بكم", "inputs": {"lsV": img["url"]}, "meta": {"lang": "ar", "cloneVoice": {"id": c["id"]}, "consent": True}}); t = ST["tts"][n:]; chk("a talking avatar speaks with it", len(t) == 1 and t[0]["voice_setting"]["voice_id"] == vid and ST["lips"], [t, ST["lips"]])
    return c
async def page(b, lang, w, h, phone):
    n = f"[{lang} {w}] "; ctx = await b.new_context(viewport={"width": w, "height": h}, has_touch=phone, is_mobile=phone, permissions=["microphone"]); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    await pg.goto(B); await pg.wait_for_function("typeof S!=='undefined'&&API.mode==='server'", timeout=30000); await pg.evaluate("l=>{S.lang=l;S.user=S.user||{name:'T'};S.view='voice';persist();applyLang&&applyLang();renderAll()}", lang) if await pg.evaluate("typeof applyLang==='function'") else await pg.evaluate("l=>{S.lang=l;S.user=S.user||{name:'T'};S.view='voice';persist();renderAll()}", lang)
    await pg.wait_for_timeout(600); c374 = await pg.evaluate("""()=>{const c=document.querySelector('.eng374'),r=c&&c.getBoundingClientRect(),n=document.querySelector('#ndlg');return c?{t:c.innerText,fit:r.left>=0&&r.right<=innerWidth+1,first:!!n&&!!(c.compareDocumentPosition(n)&4),li:[...c.querySelectorAll('li')].every(x=>x.scrollWidth<=x.clientWidth+1),n:document.querySelectorAll('.eng374').length,drop:DROPS336[0]===DROP374}:null}""")
    chk(n + "v374: the site's own voice engine is named on the Voice page and in New drops", c374 and c374["n"] == 1 and c374["fit"] and c374["first"] and c374["li"] and c374["drop"] and ("خادمنا" if lang == "ar" else "our own server") in c374["t"], c374)
    if os.environ.get("SHOTS"): await pg.screenshot(path=f"{os.environ['SHOTS']}/engine-{lang}.png")
    await pg.wait_for_function("S.voices.some(v=>v.srv)&&document.querySelector('[data-act=lab373]')", timeout=15000); chk(n + "My voices lists the account's cloned voice", True)
    chk(n + "the cloned voices sit under the My voices heading", await pg.evaluate("(()=>{const a=document.querySelector('[data-act=vc-open]').getBoundingClientRect(),b=document.querySelector('[data-act=vc-del]').getBoundingClientRect();return b.top>a.top})()"))
    await pg.evaluate("openVoiceClone({})"); await pg.wait_for_selector(".vl .vlb"); await pg.wait_for_timeout(500)
    chk(n + "v374: and in the first step of the cloning studio", await pg.locator(".vl .own").count() == 1)
    if os.environ.get("SHOTS"): await pg.screenshot(path=f"{os.environ['SHOTS']}/set-{lang}.png")
    chk(n + "the studio opens in the page's language, its main language picked", await pg.evaluate("[document.querySelector('.vl').dir,document.querySelector('.vl [data-lang][aria-pressed=true]').dataset.lang]") == (["rtl", "ar"] if lang == "ar" else ["ltr", "en"]))
    await pg.click('.vl [data-full="0"]'); await pg.click('.vl [data-a="read"]'); await pg.wait_for_selector(".vl .rec"); lines = await pg.evaluate("((o)=>o.state.lines.length)(VC373.open)"); chk(n + "the quick reading", 3 <= lines <= 6, lines)
    fit = "()=>{const r=document.querySelector('.vlb').getBoundingClientRect(),bad=[];document.querySelectorAll('.vlb button,.vlb input,.vlb p,.vlt').forEach(e=>{const q=e.getBoundingClientRect();if(q.width&&(q.left<r.left-1||q.right>r.right+1))bad.push(e.className||e.tagName)});return bad}"
    chk(n + "nothing off the screen while reading", not await pg.evaluate(fit), await pg.evaluate(fit))
    if not phone:   # the fake microphone "reads": one take by the button, it stops by itself, then goes on by itself
        await pg.click(".vl .rec"); await pg.wait_for_selector(".vl .rec.on"); await pg.wait_for_function("((o)=>!o.state.rec&&!!o.state.lines.find(x=>x.take))(VC373.open)", timeout=20000); await pg.wait_for_timeout(400)
        t = await pg.evaluate("((o)=>{const x=o.state.lines.find(x=>x.take);return [x.rep,x.take.length/x.rate]})(VC373.open)"); chk(n + "one take from the microphone, stopped by itself after the voice", t[0]["ok"] and 3 < t[1] < 14, t)
    ST["hear"] = []
    async def feed(): await pg.evaluate("""async()=>{const o=await VC373.open,r=await(await fetch('/media/%s')).arrayBuffer(),c=new OfflineAudioContext(1,48000,48000),a=(await c.decodeAudioData(r)).getChannelData(0).slice();o.state.auto=false;for(const x of o.state.lines)if(!x.take){o.state.i=o.state.lines.indexOf(x);o.take(x,a,48000)}}""" % os.path.basename(clean))
    texts = await pg.evaluate("((o)=>o.state.lines.map(x=>x.text))(VC373.open)"); ST["hear"] = [t for t in texts] + texts; await feed(); await pg.wait_for_function("((o)=>o.state.lines.every(x=>x.take&&!x.wait))(VC373.open)", timeout=30000); await pg.wait_for_timeout(600)
    if os.environ.get("SHOTS"): await pg.screenshot(path=f"{os.environ['SHOTS']}/read-{lang}.png")
    pc = await pg.inner_text(".vla .big"); chk(n + "the sounds light up as lines are read", int(pc.strip("%")) >= (90 if lang == "ar" else 65), pc)
    await pg.click('.vl [data-a="make"]'); await pg.wait_for_selector('.vl [data-a="clone"]'); chk(n + "no voice is made before the permission is ticked", await pg.is_disabled('.vl [data-a="clone"]'))
    if os.environ.get("SHOTS"): await pg.screenshot(path=f"{os.environ['SHOTS']}/make-{lang}.png")
    await pg.check('.vl [data-f="ok"]'); k = len(ST["clone"]); ST["hear"] = []; await pg.click('.vl [data-a="clone"]'); await pg.wait_for_selector(".vl .tst", timeout=30000); await pg.wait_for_function("((o)=>!o.state.busy)(VC373.open)", timeout=30000)
    m = ST["clone"][k:]; chk(n + "the voice is made from the takes, with its line and language", len(m) == 1 and m[0]["need_noise_reduction"] is False and m[0]["language_boost"] == ("Arabic" if lang == "ar" else "English") and m[0].get("clone_prompt"), m)
    chk(n + "then tested on the hardest line of that language", await pg.evaluate("((o)=>Object.keys(o.state.tests).length)(VC373.open)") >= 1); chk(n + "all languages offered", await pg.locator(".vl .tc").count() >= 40); chk(n + "nothing off the screen in the results", not await pg.evaluate(fit), await pg.evaluate(fit))
    if os.environ.get("SHOTS"): await pg.screenshot(path=f"{os.environ['SHOTS']}/done-{lang}.png")
    await pg.click('.vl .vlf [data-a="close"]'); await pg.wait_for_function("!document.querySelector('.vl')"); await pg.wait_for_timeout(500); chk(n + "the new voice is in My voices and picked", await pg.evaluate("S.voices.length>=2&&!!S.tools.voice.clone"), await pg.evaluate("S.voices")); chk(n + "no page errors", not errs, errs); await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", f"--use-file-for-fake-audio-capture={D}/mic.wav", "--autoplay-policy=no-user-gesture-required"]); await page(b, "en", 1280, 800, False); await page(b, "ar", 390, 844, True); await b.close()
try:
    server(); clean = req("/v1/uploads", file=D + "/clean.wav")[1]["url"]; asyncio.run(main())
except Exception as e: import traceback; traceback.print_exc(); fails.append(str(e)); print(open(D + "/srv.log").read()[-1500:])
finally: srv.terminate()
print("\nv373:", "all good" if not fails else f"{len(fails)} failed: " + " | ".join(fails)); raise SystemExit(1 if fails else 0)
