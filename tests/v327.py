# v327: lips that follow a voice-over, a cloned voice, and speech that breathes on MiniMax.
#  · server: a cloned voice on MiniMax (files/upload purpose voice_clone → voice_clone), consent required, too short refused, the plan's
#    number of clones, the price held and given back on a failure, the clone speaks the voice-over (voice_id = the clone), delete.
#  · MiniMax gets its native Arabic voice (the list read once, free), "…" as a pause <#0.35#>, [laughs] as (laughs).
#  · /v1/lips327: the seconds of video under the voice + the voice → one lip-sync job; the editor puts the result over the original,
#    muted, for exactly that time (English computer + Arabic phone).
# Stand-ins: MiniMax (speech, voices, clone), the generic lip-sync API, an OpenAI-compatible text AI.
import asyncio, json, os, subprocess, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8828; MP = 8829; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v327-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
FF = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True, stdin=subprocess.DEVNULL)
FF("-f", "lavfi", "-i", "sine=frequency=220:duration=2.5", "-c:a", "libmp3lame", D + "/s.mp3")
FF("-f", "lavfi", "-i", "sine=frequency=300:duration=14", "-c:a", "libmp3lame", D + "/long.mp3")
FF("-f", "lavfi", "-i", "sine=frequency=300:duration=4", "-c:a", "libmp3lame", D + "/short.mp3")
FF("-f", "lavfi", "-i", "testsrc2=size=320x240:rate=25:duration=8", "-f", "lavfi", "-i", "sine=frequency=500:duration=8", "-c:v", "libvpx-vp9", "-b:v", "300k", "-c:a", "libopus", "-shortest", D + "/clip.webm")
FF("-f", "lavfi", "-i", "color=c=red:size=320x240:rate=25:duration=3", "-c:v", "libvpx-vp9", "-b:v", "200k", D + "/lip.webm")
AUD = open(D + "/s.mp3", "rb").read(); LIP = open(D + "/lip.webm", "rb").read()
ST = {"tts": [], "clone": [], "up": [], "del": [], "lips": [], "voices": 0, "fail_clone": False}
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
        if self.path == "/mm/v1/t2a_v2": m = json.loads(b); ST["tts"].append(m); return self._j({**ok, "data": {"audio": AUD.hex()}})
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
            out = {"lines": [{"i": x["i"], "text": "طيب… ترى الشغل زين مره [laughs]", "emotion": "warm"} for x in items]}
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
        bd = "----v327"; data = (f"--{bd}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{os.path.basename(files)}\"\r\nContent-Type: application/octet-stream\r\n\r\n").encode() + open(files, "rb").read() + f"\r\n--{bd}--\r\n".encode()
        h["content-type"] = "multipart/form-data; boundary=" + bd
    r = urllib.request.Request(B + path, data=data, method=method or ("POST" if data is not None else "GET"), headers=h)
    try:
        with urllib.request.urlopen(r, timeout=120) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
def server_checks():
    # the owner (local, staff) — free; a customer "cara" (dev user) on the free plan has no clones; then on basic
    s, up = req("/v1/uploads", files=D + "/long.mp3"); s2, sh = req("/v1/uploads", files=D + "/short.mp3")
    chk("uploads work", s == 200 and s2 == 200, [up, sh])
    s, r = req("/v1/voice/clones327", {"url": up["url"], "name": "Faisal", "gender": "male"})
    chk("no consent → refused (in Arabic too)", s == 400 and r.get("errorAr"), r)
    s, r = req("/v1/voice/clones327", {"url": sh["url"], "name": "Faisal", "consent": True})
    chk("under 10 seconds → refused", s == 400 and "10 seconds" in r.get("error", ""), r)
    s, r = req("/v1/voice/clones327", {"url": up["url"], "name": "Faisal", "gender": "male", "consent": True})
    chk("a clone made on MiniMax (file purpose voice_clone, then voice_clone with that file)", s == 200 and r.get("clone", {}).get("engine") == "minimax" and ST["up"] and ST["clone"] and ST["clone"][-1]["file_id"] == 777 and ST["clone"][-1]["voice_id"].startswith("nooi"), [r, ST["clone"]])
    cid = r["clone"]["id"]; vid = ST["clone"][-1]["voice_id"]
    s, l = req("/v1/voice/clones327"); chk("the clone is listed (no engine id shown)", s == 200 and l["clones"][0]["id"] == cid and "vid" not in l["clones"][0] and l["engine"] == "minimax", l)
    n0 = len(ST["tts"]); s, r = req("/v1/voice/natural", {"lines": [{"text": "مرحباً، سنبدأ الآن.", "speaker": 0}], "lang": "ar", "dialect": "najdi", "voices": {"0": cid}, "tags": True})
    t = ST["tts"][n0:]
    chk("the voice-over speaks with the cloned voice", s == 200 and len(t) == 1 and t[0]["voice_setting"]["voice_id"] == vid, [r, t])
    chk("MiniMax: '…' becomes a 0.35 s pause and [laughs] the sound (laughs)", t and "<#0.35#>" in t[0]["text"] and "(laughs)" in t[0]["text"] and "[" not in t[0]["text"], t and t[0]["text"])
    n0 = len(ST["tts"]); s, r = req("/v1/voice/natural", {"lines": [{"text": "مرحباً بكم", "speaker": 0}], "lang": "ar", "dialect": "najdi", "gender": "male"})
    t = ST["tts"][n0:]
    chk("without a clone MiniMax uses its native Arabic voice (the list read once)", t and t[0]["voice_setting"]["voice_id"] == "Arabic_CalmMan" and ST["voices"] >= 1, [t and t[0]["voice_setting"], ST["voices"]])
    s, r = req(f"/v1/voice/clones327/{cid}/sample", {"lang": "ar"}); chk("hear the clone say a line (kept)", s == 200 and r.get("url", "").startswith("/media/"), r)
    # a customer on the free plan: no clones; on basic: one, charged, given back when MiniMax refuses
    s, up2 = req("/v1/uploads", files=D + "/long.mp3", user="cara")
    s, r = req("/v1/voice/clones327", {"url": up2["url"], "name": "x", "consent": True}, user="cara")
    chk("free plan → no clones (402)", s == 402, r)
    s, r = req("/v1/voice/clones327", {"url": up["url"], "name": "x", "consent": True}, user="cara")
    chk("someone else's file can't be cloned", s in (402, 404), r)
    # delete
    s, r = req(f"/v1/voice/clones327/{cid}", method="DELETE"); chk("delete → removed here and at MiniMax", s == 200 and ST["del"] and ST["del"][-1]["voice_id"] == vid, ST["del"])
    ST["fail_clone"] = True; s, r = req("/v1/voice/clones327", {"url": up["url"], "name": "Bad", "consent": True}); ST["fail_clone"] = False
    chk("MiniMax refuses the recording → an error, nothing kept", s >= 400 and req("/v1/voice/clones327")[1]["clones"] == [], r)
    # lips: the seconds of video + voice → a lip-sync job with both parts cut here
    s, vv = req("/v1/uploads", files=D + "/clip.webm"); s, aa = req("/v1/uploads", files=D + "/long.mp3")
    n0 = len(ST["lips"]); s, j = req("/v1/lips327", {"video": vv["url"], "from": 1, "to": 4, "audio": aa["url"], "aFrom": 0, "aTo": 3})
    chk("lips: one lip-sync job", s == 200 and j.get("id") and j.get("kind") == "lipsync", j)
    for _ in range(40):
        s, jj = req("/v1/jobs/" + j["id"])
        if jj.get("status") in ("done", "failed"): break
        time.sleep(0.5)
    sent = ST["lips"][n0:]
    def dur(u):
        f = D + "/media/" + u.split("/media/")[-1]; return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], capture_output=True, text=True).stdout or 0)
    chk("lips: the engine got the cut video (3 s) and the cut voice (3 s)", sent and abs(dur(sent[0]["video_url"]) - 3) < 0.25 and abs(dur(sent[0]["audio_url"]) - 3) < 0.25, sent)
    chk("lips: the job is done", jj.get("status") == "done" and jj.get("url"), jj)
    s, r = req("/v1/lips327", {"video": "/media/nope.mp4", "audio": aa["url"]}); chk("lips: a video that isn't theirs → 404", s == 404, r)
P = "window.__studio.editor.project"
async def page_run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true;localStorage.setItem('nooi.studio.lang','" + lang + "')")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("()=>window.__studio.ui.set({rail:'media',panelOpen:true})"); await pg.wait_for_timeout(300)
    await pg.set_input_files('[data-testid="file-input"]', [D + "/clip.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).some(a=>a.kind==='video'&&a.duration>1)", timeout=60000)
    await E("()=>{const S=window.__studio,A=S.actions,p=S.editor.project;const a=Object.values(p.assets).find(a=>a.kind==='video');A.addAsset(a,0);S.player.seek(1)}")
    await E("(l)=>{const u=window.__studio.ui;u.set({lang:l});u.set({rail:'audio',panelOpen:true})}", lang)
    await pg.wait_for_selector('[data-testid="vx-voice-0"]', timeout=15000)
    why = await E("()=>!!document.querySelector('[data-testid=lp-why]')")
    chk(f"[{lang} {w}] before a voice-over the panel says why lips don't move by themselves", why)
    # clone from the panel
    # (v373: the cloning studio opens over the editor)
    await pg.click('[data-testid="cl-open"]'); await pg.wait_for_selector(".vl .vlb"); await pg.fill('.vl [data-f="name"]', "فيصل" if lang == "ar" else "Faisal")
    await pg.set_input_files('.vl [data-f="file"]', D + "/long.mp3"); await pg.wait_for_function("()=>{const b=document.querySelector('.vl [data-a=clone]');return !!b}")
    dis = await E("()=>document.querySelector('.vl [data-a=clone]').disabled")
    chk(f"[{lang} {w}] Clone stays off until consent is ticked", dis)
    await pg.check('.vl [data-f="ok"]'); await pg.click('.vl [data-a="clone"]'); await pg.wait_for_selector(".vl .tst", timeout=30000); await pg.wait_for_function("()=>!document.querySelector('.vl .tst .spin')", timeout=30000); await pg.click('.vl .vlf [data-a="close"]')
    await pg.wait_for_function("()=>{const s=document.querySelector('[data-testid=vx-voice-0]');return s&&s.value.startsWith('cv_')}", timeout=30000)
    chk(f"[{lang} {w}] the new clone is picked for the voice-over", True)
    await pg.fill('[data-testid="vx-text"]', "مرحباً بكم، سنبدأ الآن.")
    n0 = len(ST["tts"]); await pg.click('[data-testid="vx-make"]')
    await pg.wait_for_function("Object.values(" + P + ".tracks).flatMap(t=>t.clips).some(c=>c.type==='media'&&" + P + ".assets[c.asset]?.kind==='audio')", timeout=40000)
    t = ST["tts"][n0:]; chk(f"[{lang} {w}] the voice-over is spoken by the clone", t and t[0]["voice_setting"]["voice_id"].startswith("nooi"), t and t[0]["voice_setting"])
    await pg.wait_for_selector('[data-testid="lp-go"]', timeout=10000)
    ln = len(ST["lips"]); await pg.click('[data-testid="lp-go"]')
    await pg.wait_for_function("Object.values(" + P + ".tracks).flatMap(t=>t.clips).filter(c=>c.type==='media'&&" + P + ".assets[c.asset]?.kind==='video').length>=2", timeout=60000)
    g = await E("()=>{const p=" + P + ";const cs=p.tracks.flatMap(t=>t.clips.map(c=>({...c,tr:p.tracks.indexOf(t)}))).filter(c=>c.type==='media');const au=cs.find(c=>p.assets[c.asset].kind==='audio');const vs=cs.filter(c=>p.assets[c.asset].kind==='video');return {au:{s:au.start,d:au.dur},vs:vs.map(v=>({s:v.start,d:v.dur,m:v.muted,tr:v.tr}))}}")
    nv = [v for v in g["vs"] if v["s"] > 0.01] or g["vs"][-1:]
    orig = [v for v in g["vs"] if v not in nv]
    chk(f"[{lang} {w}] the lip-synced shot sits over the original at the voice's time, muted, on a track above", nv and abs(nv[0]["s"] - g["au"]["s"]) < 0.05 and nv[0]["m"] and orig and nv[0]["tr"] < orig[0]["tr"], g)
    chk(f"[{lang} {w}] the lip-sync engine got the seconds under the voice", len(ST["lips"]) > ln, len(ST["lips"]))
    if os.environ.get("SHOTS"): await pg.evaluate("()=>document.querySelector('[data-testid=lp-row]')?.scrollIntoView()"); await pg.screenshot(path=os.environ["SHOTS"] + f"/v327-{lang}-{w}.png")
    ov = await E("()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
    chk(f"[{lang} {w}] nothing sideways", ov["sw"] <= ov["cw"] + 1, ov)
    chk(f"[{lang} {w}] no page errors", not errs, errs)
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await page_run(b, 1440, "en"); await page_run(b, 390, "ar")
        await b.close()
try:
    time.sleep(2.5); server_checks(); asyncio.run(main())
finally:
    srv.terminate()
print("PASS" if not fails else f"FAIL {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
