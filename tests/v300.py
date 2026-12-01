# v300: captions from an AI voice-over's own words — no speech-to-text. The voice-over keeps its words (asset.script); the
# captions are timed to where the voice speaks (two sentences on two spoken stretches). Auto captions offers the same for free
# when speech-to-text isn't connected. A stand-in ElevenLabs answers the speech.
import asyncio, json, os, subprocess, tempfile, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8801; MP = 8802; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v300-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "aevalsrc=0.5*sin(2*PI*220*t)*between(t\\,0.3\\,1.7)+0.5*sin(2*PI*330*t)*between(t\\,2.6\\,4.0):d=4.5", "-c:a", "libmp3lame", D + "/s.mp3"], check=True, stdin=subprocess.DEVNULL)
AUD = open(D + "/s.mp3", "rb").read(); ST = {"tts": []}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, body, ct): self.send_response(code); self.send_header("content-type", ct); self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        if self.path.startswith("/el/v1/voices"): return self._send(200, json.dumps({"voices": []}).encode(), "application/json")
        self._send(404, b"{}", "application/json")
    def do_POST(self):
        n = int(self.headers.get("content-length") or 0); b = self.rfile.read(n)
        if self.path.startswith("/el/v1/text-to-speech/"): ST["tts"].append([self.path.split("/")[-1].split("?")[0], json.loads(b).get("text")]); return self._send(200, AUD, "audio/mpeg")
        self._send(404, b"{}", "application/json")
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", MP), H).serve_forever, daemon=True).start()
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "DASHSCOPE_", "MINIMAX_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false",
                       ELEVENLABS_API_KEY="el-test", ELEVENLABS_BASE_URL=f"http://localhost:{MP}/el"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
CAPS = "()=>{const p=window.__studio.editor.project;return p.tracks.filter(t=>t.kind==='text').flatMap(t=>t.clips).map(c=>({s:+c.start.toFixed(2),e:+(c.start+c.dur).toFixed(2),t:c.text})).sort((a,b)=>a.s-b.s)}"
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true;localStorage.setItem('nooi.studio.lang','" + lang + "')")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const u=window.__studio.ui;u.set({lang:l});u.set({rail:'audio',panelOpen:true})}", lang)
    await pg.wait_for_selector('[data-testid="vx-make"]', timeout=30000)
    txt = "First sentence here. Second one comes next." if lang == "en" else "في الليل تتحول المدينة. الأضواء في كل مكان."
    first = "First sentence here." if lang == "en" else "في الليل تتحول المدينة."
    await pg.fill('[data-testid="vx-text"]', txt)
    on = await E("()=>document.querySelector('[data-testid=vx-caps]').checked")
    chk(f"[{lang} {w}] 'captions from these words' is on by default", on)
    if lang == "ar": await pg.click('[data-testid="vx-caps"]')
    await E("()=>window.__studio.player.seek(0)")
    await pg.click('[data-testid="vx-make"]')
    await pg.wait_for_function("Object.values(" + P + ".tracks).flatMap(t=>t.clips).some(c=>c.type==='media'&&" + P + ".assets[c.asset]?.kind==='audio')", timeout=40000)
    await pg.wait_for_timeout(1500)
    a = await E("()=>{const p=" + P + ";const c=p.tracks.flatMap(t=>t.clips).find(c=>c.type==='media'&&p.assets[c.asset]?.kind==='audio');return {start:c.start,script:p.assets[c.asset].script||'',src:p.assets[c.asset].src}}")
    chk(f"[{lang} {w}] the voice-over keeps its words", a["script"].replace("\n", " ") == txt and abs(a["start"]) < 0.05, a)
    chk(f"[{lang} {w}] (v301) the voice-over's file is the server's copy (not uploaded again)", a["src"].startswith("/media/"), a)
    caps = await E(CAPS)
    if lang == "en":
        ok = len(caps) == 2 and caps[0]["t"] == first and abs(caps[0]["s"] - 0.3) < 0.2 and abs(caps[1]["s"] - 2.6) < 0.2 and caps[0]["e"] <= caps[1]["s"] + 0.01
        chk(f"[{lang} {w}] two captions, each on its own spoken stretch", ok, caps)
    else:
        chk(f"[{lang} {w}] captions off → none placed with the voice-over", not caps, caps)
        # Auto captions when speech-to-text isn't connected: the voice-over's words, free
        await E("()=>{const api=window.__studio.api,o=api.req.bind(api);api.req=(p,x)=>String(p).startsWith('/v1/captions169?')?Promise.resolve({ready:false,cost:0,perMin:0,maxMin:30}):o(p,x);window.__studio.ui.set({rail:'auto',panelOpen:true})}")
        await pg.wait_for_selector('[data-testid="auto-go-captions"]', timeout=15000); await pg.wait_for_timeout(600)
        lbl = await E("()=>{const b=document.querySelector('[data-testid=auto-go-captions]');return {t:b.textContent,d:b.disabled}}")
        chk(f"[{lang} {w}] no speech-to-text → 'from the voice-over's words · free' (enabled)", not lbl["d"] and "التعليق الصوتي" in lbl["t"], lbl)
        await pg.click('[data-testid="auto-go-captions"]')
        await pg.wait_for_selector('[data-testid="auto-done-captions"]', timeout=20000)
        caps = await E(CAPS)
        chk(f"[{lang} {w}] auto captions placed from the words", len(caps) == 2 and caps[0]["t"] == first and abs(caps[1]["s"] - 2.6) < 0.2, caps)
    chk(f"[{lang} {w}] no page errors", not errs, errs)
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await run(b, 1440, "en"); await run(b, 390, "ar")
        await b.close()
try:
    import time; time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("PASS" if not fails else f"FAIL {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
