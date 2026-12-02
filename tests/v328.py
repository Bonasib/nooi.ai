# v328: voices that sound native in a dialect (MiniMax Voice Design), the site's AI avatars in nooi Studio, a stronger Replace.
#  · server: a cloned voice on MiniMax (files/upload purpose voice_clone → voice_clone), consent required, too short refused, the plan's
#    number of clones, the price held and given back on a failure, the clone speaks the voice-over (voice_id = the clone), delete.
#  · MiniMax gets its native Arabic voice (the list read once, free), "…" as a pause <#0.35#>, [laughs] as (laughs).
#  · /v1/lips327: the seconds of video under the voice + the voice → one lip-sync job; the editor puts the result over the original,
#    muted, for exactly that time (English computer + Arabic phone).
# Stand-ins: MiniMax (speech, voices, clone), the generic lip-sync API, an OpenAI-compatible text AI.
import asyncio, json, os, subprocess, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8830; MP = 8831; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v328-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
FF = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True, stdin=subprocess.DEVNULL)
FF("-f", "lavfi", "-i", "sine=frequency=220:duration=2.5", "-c:a", "libmp3lame", D + "/s.mp3")
FF("-f", "lavfi", "-i", "sine=frequency=300:duration=14", "-c:a", "libmp3lame", D + "/long.mp3")
FF("-f", "lavfi", "-i", "sine=frequency=300:duration=4", "-c:a", "libmp3lame", D + "/short.mp3")
FF("-f", "lavfi", "-i", "testsrc2=size=320x240:rate=25:duration=8", "-f", "lavfi", "-i", "sine=frequency=500:duration=8", "-c:v", "libvpx-vp9", "-b:v", "300k", "-c:a", "libopus", "-shortest", D + "/clip.webm")
FF("-f", "lavfi", "-i", "color=c=red:size=320x240:rate=25:duration=3", "-c:v", "libvpx-vp9", "-b:v", "200k", D + "/lip.webm")
AUD = open(D + "/s.mp3", "rb").read(); LIP = open(D + "/lip.webm", "rb").read()
ST = {"tts": [], "clone": [], "up": [], "del": [], "lips": [], "voices": 0, "fail_clone": False, "design": [], "lose": set()}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, body, ct="application/json"): self.send_response(code); self.send_header("content-type", ct); self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def _j(self, o, code=200): self._send(code, json.dumps(o, ensure_ascii=False).encode())
    def do_GET(self):
        if self.path.startswith("/lip.webm"): return self._send(200, LIP, "video/webm")
        self._j({}, 404)
    def do_POST(self):
        n = int(self.headers.get("content-length") or 0); b = self.rfile.read(n)
        ok = {"base_resp": {"status_code": 0, "status_msg": "success"}}
        if self.path == "/mm/v1/get_voice": ST["voices"] += 1; return self._j({**ok, "system_voice": [{"voice_id": "Wise_Woman", "voice_name": "Wise woman"}, {"voice_id": "Arabic_CalmMan", "voice_name": "Calm man"}, {"voice_id": "Arabic_FriendlyLady", "voice_name": "Friendly lady"}]})
        if self.path == "/mm/v1/t2a_v2":
            m = json.loads(b); ST["tts"].append(m)
            if m["voice_setting"]["voice_id"] in ST["lose"]: ST["lose"].discard(m["voice_setting"]["voice_id"]); return self._j({"base_resp": {"status_code": 2054, "status_msg": "voice id not exist"}})
            return self._j({**ok, "data": {"audio": AUD.hex()}})
        if self.path == "/mm/v1/voice_design":
            m = json.loads(b); ST["design"].append(m); return self._j({**ok, "voice_id": f"ttv-voice-{len(ST['design'])}", "trial_audio": AUD.hex()})
        if self.path == "/mm/v1/files/upload": ST["up"].append(b"voice_clone" in b and len(b)); return self._j({**ok, "file": {"file_id": 777}})
        if self.path == "/mm/v1/voice_clone":
            m = json.loads(b); ST["clone"].append(m)
            if ST["fail_clone"]: return self._j({"base_resp": {"status_code": 2013, "status_msg": "invalid audio"}})
            return self._j(ok)
        if self.path == "/mm/v1/delete_voice": ST["del"].append(json.loads(b)); return self._j(ok)
        if self.path == "/lips": m = json.loads(b); ST["lips"].append(m); return self._j({"status": "succeeded", "output_url": f"http://localhost:{MP}/lip.webm"})
        if self.path.startswith("/llm/chat/completions"):
            m = json.loads(b); prompt = m["messages"][-1]["content"]
            i = prompt.rfind("LINES: "); items = json.loads(prompt[i + 7: prompt.index("\n", i) if "\n" in prompt[i:] else None]) if i >= 0 else []
            out = {"lines": [{"i": x["i"], "text": "اليوم بنحكي عن شي كتير حلو، شو رأيكم؟", "emotion": "warm"} for x in items]}
            return self._j({"choices": [{"message": {"role": "assistant", "content": json.dumps(out, ensure_ascii=False)}}]})
        self._j({}, 404)
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", MP), H).serve_forever, daemon=True).start()
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "DASHSCOPE_", "MINIMAX_", "LIPSYNC_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false",
                       MINIMAX_API_KEY="mm-test", MINIMAX_BASE_URL=f"http://localhost:{MP}/mm", LIPSYNC_API_URL=f"http://localhost:{MP}/lips", LIPSYNC_API_KEY="lp",
                       LOCAL_LLM_URL=f"http://localhost:{MP}/llm", LOCAL_LLM_MODEL="test"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]))
    if not ok: fails.append(name)
def req(path, body=None, method=None, user=None, files=None):
    h = {"content-type": "application/json"}
    if user: h["X-Dev-User"] = user
    data = json.dumps(body).encode() if body is not None else None
    if files:
        bd = "----v328"; data = (f"--{bd}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{os.path.basename(files)}\"\r\nContent-Type: application/octet-stream\r\n\r\n").encode() + open(files, "rb").read() + f"\r\n--{bd}--\r\n".encode()
        h["content-type"] = "multipart/form-data; boundary=" + bd
    r = urllib.request.Request(B + path, data=data, method=method or ("POST" if data is not None else "GET"), headers=h)
    try:
        with urllib.request.urlopen(r, timeout=120) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
def server_checks():
    s, l = req("/v1/voice/natural?lang=ar")
    dv = l.get("dialectVoices") or []
    chk("the voice list has native voices for every dialect (4 Najdi, 2 each other)", len([x for x in dv if x["dialect"] == "najdi"]) == 4 and len(dv) == 12 and all(x["nameAr"] for x in dv), dv[:3])
    n0 = len(ST["tts"]); s, r = req("/v1/voice/natural", {"lines": [{"text": "مرحباً بكم، اليوم سنتحدث عن مكان جميل.", "speaker": 0}], "lang": "ar", "dialect": "najdi", "gender": "male"})
    t = ST["tts"][n0:]
    chk("Najdi with no voice picked → a Riyadh voice is designed from its description (once)", s == 200 and len(ST["design"]) == 1 and "Riyadh" in ST["design"][0]["prompt"] and "Najdi" in ST["design"][0]["prompt"] and any(c in ST["design"][0]["preview_text"] for c in "وش"), [r, ST["design"]])
    chk("…and it speaks the voice-over (voice id = the designed one)", t and t[-1]["voice_setting"]["voice_id"] == "ttv-voice-1", [x["voice_setting"] for x in t])
    said = r.get("lines", [{}])[0].get("text", "")
    chk("words of another dialect put back into Najdi (بنحكي→بنتكلم, كتير→مره, شو→وش)", "بنتكلم" in said and "مره" in said and "وش" in said and "كتير" not in said and "بنحكي" not in said, said)
    chk("the speaker is named Fahad", (r.get("voices") or {}).get("0") == "Fahad", r.get("voices"))
    s, r2 = req("/v1/voice/natural", {"lines": [{"text": "مرحباً", "speaker": 0}], "lang": "ar", "dialect": "najdi", "gender": "male"})
    chk("the same voice is used again — not designed twice", len(ST["design"]) == 1, ST["design"])
    n0 = len(ST["tts"]); s, r3 = req("/v1/voice/natural", {"lines": [{"text": "هلا", "speaker": 0}], "lang": "ar", "dialect": "najdi", "voices": {"0": "dz:najdi_fy"}})
    chk("a picked dialect voice (Reem, young woman) is designed and speaks", s == 200 and len(ST["design"]) == 2 and "young Saudi woman" in ST["design"][1]["prompt"] and ST["tts"][-1]["voice_setting"]["voice_id"] == "ttv-voice-2", ST["design"][-1:])
    ST["lose"].add("ttv-voice-1"); n0 = len(ST["design"])
    s, r4 = req("/v1/voice/natural", {"lines": [{"text": "مرحباً", "speaker": 0}], "lang": "ar", "dialect": "najdi", "gender": "male"})
    chk("MiniMax lost a designed voice → designed again once and the line still made", s == 200 and len(ST["design"]) == n0 + 1 and ST["tts"][-1]["voice_setting"]["voice_id"] == f"ttv-voice-{n0 + 1}", [s, r4])
    s, r5 = req("/v1/voice/sample", {"d328": "dz:hijazi_m"}); chk("hear a dialect voice (Jeddah) — free, its own line", s == 200 and r5.get("url", "").startswith("/media/") and "Jeddah" in ST["design"][-1]["prompt"], r5)
    n0 = len(ST["tts"]); s, r6 = req("/v1/voice/natural", {"lines": [{"text": "Hello there", "speaker": 0}], "lang": "en", "gender": "male"})
    chk("English isn't touched (no design, MiniMax picks as before)", s == 200 and not ST["tts"][-1]["voice_setting"]["voice_id"].startswith("ttv-"), ST["tts"][-1]["voice_setting"])
    s, c = req("/v1/cast"); chk("the cast (30 people + 10 Gatos) is there for the studio", s == 200 and len(c["items"]) == 40 and sum(1 for x in c["items"] if x.get("group")) == 10, len(c.get("items", [])))
P = "window.__studio.editor.project"
SCAN = {"kind": "video", "dur": 8, "w": 320, "h": 240, "items": [{"id": "i1", "kind": "person", "name": "Man", "en": "the man", "where": "on the left", "at": 2, "box": [0.05, 0.1, 0.35, 0.8], "thumb": None},
        {"id": "i2", "kind": "object", "name": "Cup", "en": "the cup", "where": "on the right", "at": 2, "box": [0.6, 0.5, 0.2, 0.25], "thumb": None}], "sounds": [], "job": None, "src": "/media/x.webm"}
async def page_run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true;localStorage.setItem('nooi.studio.lang','" + lang + "');localStorage.setItem('nooi.dia326','najdi')")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("()=>window.__studio.ui.set({rail:'media',panelOpen:true})"); await pg.wait_for_timeout(300)
    await pg.set_input_files('[data-testid="file-input"]', [D + "/clip.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).some(a=>a.kind==='video'&&a.duration>1)", timeout=60000)
    await E("()=>{const S=window.__studio,A=S.actions,p=S.editor.project;const a=Object.values(p.assets).find(a=>a.kind==='video');A.addAsset(a,0);S.player.seek(1)}")
    await E("(l)=>{const u=window.__studio.ui;u.set({lang:l});u.set({rail:'audio',panelOpen:true})}", lang)
    await pg.wait_for_selector('[data-testid="vx-voice-0"]', timeout=15000)
    await pg.fill('[data-testid="vx-text"]', "مرحباً بكم")
    opts = await E("()=>[...document.querySelectorAll('[data-testid=vx-voice-0] optgroup')].map(g=>[g.label,g.children.length])")
    chk(f"[{lang} {w}] Arabic in Najdi: a group of native Najdi voices in the voice list", any(n == 4 for _, n in opts), opts)
    auto = await E("()=>document.querySelector('[data-testid=vx-voice-0] option').textContent")
    chk(f"[{lang} {w}] Auto says it picks a native voice of the dialect", ("native" in auto) or ("أصيل" in auto), auto)
    # avatars tab
    await E("()=>window.__studio.ui.set(s=>({rail:'people',panelOpen:true,sub:{...s.sub,people:'avatars'}}))")
    await pg.wait_for_selector('[data-testid="avatars-panel"] [data-testid^="av-cast-"]', timeout=15000)
    n = await E("()=>document.querySelectorAll('[data-testid=avatars-panel] .av328t').length")
    chk(f"[{lang} {w}] the avatars tab shows all 40 (The Gatos first)", n == 40 and (await E("()=>document.querySelector('.av328t').dataset.testid")) == "av-cast-grumpo", n)
    try: await pg.wait_for_function("()=>{const i=[...document.querySelectorAll('.av328t img')].slice(0,6);return i.length===6&&i.every(x=>x.complete&&x.naturalWidth>0)}", timeout=20000); imgs = True
    except Exception: imgs = await E("()=>[...document.querySelectorAll('.av328t img')].slice(0,6).map(i=>[i.complete,i.naturalWidth,i.src])")
    chk(f"[{lang} {w}] their faces load", imgs is True, imgs)
    await pg.click('[data-testid="av-cast-omar"]'); await pg.wait_for_selector('[data-testid="av-card"]')
    await pg.fill('[data-testid="av-words"]', "مرحباً، اليوم سنتحدث عن الرياض")
    nl = len(ST["lips"]); nt = len(ST["tts"]); await pg.click('[data-testid="av-talk"]')
    await pg.wait_for_function("Object.values(" + P + ".tracks).flatMap(t=>t.clips).filter(c=>c.type==='media'&&" + P + ".assets[c.asset]?.kind==='video').length>=2", timeout=90000)
    g = await E("()=>{const p=" + P + ";return p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='media'&&p.assets[c.asset].kind==='video').map(c=>({s:c.start,sc:c.transform.scale,x:c.transform.x}))}")
    t = ST["tts"][nt:]
    chk(f"[{lang} {w}] Make it talk: Omar's words spoken by a native Najdi voice", t and t[-1]["voice_setting"]["voice_id"].startswith("ttv-"), t and t[-1]["voice_setting"])
    chk(f"[{lang} {w}] …the face made to say them (lip-sync engine got the face picture and the voice)", len(ST["lips"]) > nl and ".mp3" in json.dumps(ST["lips"][-1]), ST["lips"][-1:])
    chk(f"[{lang} {w}] …and the talking avatar is in a corner at the playhead", any(abs(x["s"] - 1) < 0.05 and abs(x["sc"] - 0.36) < 0.01 for x in g), g)
    # Replace: tap on the picture, an avatar, a picture, versions
    await pg.route("**/v1/scan136", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(SCAN)))
    await pg.route("**/v1/replace136/quote", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"total": 50, "ready": True})))
    started = []
    async def jobs(route):
        rq = route.request
        if rq.method == "POST" and rq.url.endswith("/v1/jobs"):
            bd = json.loads(rq.post_data); started.append(bd); i = len(started)
            return await route.fulfill(status=200, content_type="application/json", body=json.dumps({"id": f"rj{i}", "kind": "video", "status": "rendering"}))
        if "/v1/jobs/live" in rq.url or "/v1/jobs/rj" in rq.url:
            ids = [x for x in rq.url.replace("?", "/").replace("=", "/").replace(",", "/").split("/") if x.startswith("rj")]
            one = lambda i: {"id": i, "kind": "video", "status": "done", "progress": 1, "url": f"/media/{os.path.basename(SH['clip'])}", "resultUrl": f"/media/{os.path.basename(SH['clip'])}", "dur": 8}
            body = one(ids[0]) if "/v1/jobs/rj" in rq.url else {"jobs": {i: one(i) for i in ids}}
            return await route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
        await route.continue_()
    await pg.route("**/v1/jobs**", jobs)
    await E("()=>{const S=window.__studio,p=S.editor.project;const c=p.tracks.flatMap(t=>t.clips).find(c=>c.type==='media'&&p.assets[c.asset].kind==='video'&&c.start<0.01);S.editor.select&&S.editor.select([c.id]);S.ui.set(s=>({rail:'stock',panelOpen:true,sub:{...s.sub,stock:'replace'}}))}")
    await pg.wait_for_selector('[data-testid="rp-look"]', timeout=15000); await pg.click('[data-testid="rp-look"]')
    await pg.wait_for_selector('[data-testid="rp-frame"] [data-testid="rpb-i2"]', timeout=20000)
    await pg.click('[data-testid="rpb-i2"]'); await pg.wait_for_selector('[data-testid="rp-form"]')
    on = await E("()=>document.querySelector('[data-testid=rpb-i2]').getAttribute('aria-pressed')==='true'&&document.querySelector('[data-testid=rp-i2]').getAttribute('aria-pressed')==='true'")
    chk(f"[{lang} {w}] tap the cup on the picture → the cup is picked", on)
    labels = await E("()=>[...document.querySelectorAll('[data-testid=rp-form] .ns-seg button, [data-testid=rp-form] [role=radio]')].map(b=>b.textContent.trim())")
    chk(f"[{lang} {w}] replace with: character · AI avatar · picture · words · remove", len([x for x in labels if x]) >= 5, labels)
    await E("()=>{const b=[...document.querySelectorAll('[data-testid=rp-form] button')].find(b=>/^(A picture|صورة)$/.test(b.textContent.trim()));b.click()}")
    await pg.set_input_files('[data-testid="rp-pic"]', SH["pic"])
    await pg.wait_for_selector('.rpupi', timeout=20000)
    await E("()=>{const b=[...document.querySelectorAll('[data-testid=rp-form] button')].find(b=>b.textContent.trim()==='3');b.click()}")
    await pg.wait_for_function("()=>/150/.test(document.querySelector('[data-testid=rp-go]').textContent)", timeout=10000)
    chk(f"[{lang} {w}] 3 versions → the price ×3 on the button", True)
    await pg.click('[data-testid="rp-go"]')
    await pg.wait_for_function("()=>" + P + ".tracks.filter(t=>t.kind==='video').length>=4", timeout=30000)
    rp = [x["meta"]["replace136"] for x in started if "replace136" in x.get("meta", {})]
    chk(f"[{lang} {w}] three jobs made at once, each the cup → the picture", len(rp) == 3 and all(x["changes"][0]["id"] == "i2" and x["changes"][0].get("pic") for x in rp), rp)
    # avatar mode
    await E("()=>{const b=[...document.querySelectorAll('[data-testid=rp-form] button')].find(b=>/^(An AI avatar|أفاتار ذكاء اصطناعي)$/.test(b.textContent.trim()));b.click()}")
    await pg.click('[data-testid="rpa-cast-noura"]') if await pg.query_selector('[data-testid="rpa-cast-noura"]') else None
    await pg.click('[data-testid="rpb-i1"]')
    await E("()=>{const b=[...document.querySelectorAll('[data-testid=rp-form] button')].find(b=>/^(An AI avatar|أفاتار ذكاء اصطناعي)$/.test(b.textContent.trim()));b.click()}")
    first = await E("()=>document.querySelector('[data-testid^=rpa-]').dataset.testid"); await pg.click(f'[data-testid="{first}"]')
    await E("()=>{const b=[...document.querySelectorAll('[data-testid=rp-form] button')].find(b=>b.textContent.trim()==='1');b.click()}")
    n0 = len(started); await pg.wait_for_function("()=>!document.querySelector('[data-testid=rp-go]').disabled", timeout=10000); await pg.click('[data-testid="rp-go"]')
    await pg.wait_for_function(f"()=>true", timeout=1000); await pg.wait_for_timeout(1500)
    ch = started[n0]["meta"]["replace136"]["changes"][0] if len(started) > n0 else {}
    chk(f"[{lang} {w}] the man → an AI avatar (its face picture and its look)", ch.get("id") == "i1" and ch.get("pic") and ch.get("char", {}).get("look"), ch)
    ideas = await E("()=>{const b=[...document.querySelectorAll('[data-testid=rp-form] button')].find(b=>/^(Words|كلمات|وصف)$/.test(b.textContent.trim()));b&&b.click();return 1}")
    await pg.wait_for_timeout(300); nid = await E("()=>document.querySelectorAll('.rpideas button').length")
    chk(f"[{lang} {w}] ready ideas for the person", nid >= 4, nid)
    sideways = await E("()=>{const f=document.querySelector('[data-testid=rp-form]');if(!f)return [];const r=f.getBoundingClientRect();return [...f.querySelectorAll('button,textarea')].filter(b=>{const x=b.getBoundingClientRect();return x.width&&(x.right>r.right+2||x.left<r.left-2)}).map(b=>b.textContent.trim().slice(0,30))}")
    chk(f"[{lang} {w}] every option fits inside the Replace panel", not sideways, sideways)
    if os.environ.get("SHOTS"):
        await pg.screenshot(path=os.environ["SHOTS"] + f"/v328-{lang}-{w}.png")
        await E("()=>document.querySelector('[data-testid=rp-frame]')?.scrollIntoView()"); await pg.screenshot(path=os.environ["SHOTS"] + f"/v328-{lang}-{w}-frame.png")
    ov = await E("()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
    chk(f"[{lang} {w}] nothing sideways", ov["sw"] <= ov["cw"] + 1, ov)
    chk(f"[{lang} {w}] no page errors", not errs, errs)
    await ctx.close()
SH = {}
async def main():
    FF("-f", "lavfi", "-i", "color=c=blue:size=200x200", "-frames:v", "1", D + "/pic.png"); SH["pic"] = D + "/pic.png"
    s, u = req("/v1/uploads", files=D + "/clip.webm"); SH["clip"] = u["url"]
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await page_run(b, 1440, "en"); await page_run(b, 390, "ar")
        await b.close()
try:
    time.sleep(2.5); server_checks(); asyncio.run(main())
finally:
    srv.terminate()
print("PASS" if not fails else f"FAIL {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
