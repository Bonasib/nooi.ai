# v297: AI voice-over in nooi Studio (Audio panel) — typed words, a voice per speaker, the price first, and the spoken file
# placed on a sound track at the playhead; "Name: line" lines become two voices. A stand-in ElevenLabs answers the speech.
import asyncio, json, os, subprocess, tempfile, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8797; MP = 8798; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v297-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=220:duration=1.5", "-c:a", "libmp3lame", D + "/s.mp3"], check=True, stdin=subprocess.DEVNULL)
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
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true;localStorage.setItem('nooi.studio.lang','" + lang + "')")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const u=window.__studio.ui;u.set({lang:l});u.set({rail:'audio',panelOpen:true})}", lang)
    await pg.wait_for_selector('[data-testid="ai-voice"]', timeout=15000)
    await pg.wait_for_selector('[data-testid="vx-voice-0"]', timeout=15000)
    nv = await E("()=>document.querySelectorAll('[data-testid=vx-voice-0] option').length")
    chk(f"[{lang} {w}] the voice list comes from the site (several voices)", nv > 5, nv)
    txt = "Sara: Welcome to nooi Studio.\nOmar: Let's make something great." if lang == "en" else "سارة: أهلاً بكم في استوديو نوي.\nعمر: هيا نصنع شيئاً رائعاً."
    await pg.fill('[data-testid="vx-text"]', txt)
    two = await E("()=>!!document.querySelector('[data-testid=vx-voice-1]')")
    chk(f"[{lang} {w}] two speakers → two voice pickers", two)
    vid = await E("()=>{const s=document.querySelector('[data-testid=vx-voice-0]');return s.options[2].value}")
    await pg.select_option('[data-testid="vx-voice-0"]', vid)
    btn = await E("()=>document.querySelector('[data-testid=vx-make]').textContent")
    chk(f"[{lang} {w}] the price shows on the button before making", any(ch.isdigit() for ch in btn), btn)
    ov = await E("()=>{const r=document.querySelector('[data-testid=ai-voice]').getBoundingClientRect(),p=document.querySelector('[data-testid=ai-voice]').parentElement.getBoundingClientRect();return {r:Math.round(r.right),p:Math.round(p.right),sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth}}")
    chk(f"[{lang} {w}] the AI voice box fits its panel", ov["r"] <= ov["p"] + 1 and ov["sw"] <= ov["cw"] + 1, ov)
    await E("()=>{const S=window.__studio;S.actions.addText('title','Hi');S.actions.run('len',q=>{for(const t of q.tracks)for(const c of t.clips)c.dur=6});S.player.seek(2);S.editor.select([]);S.ui.set({rail:'audio',panelOpen:true})}"); await pg.wait_for_selector('[data-testid="vx-make"]', timeout=15000)
    n0 = len(ST["tts"])
    await pg.click('[data-testid="vx-make"]')
    await pg.wait_for_function("Object.values(" + P + ".tracks).flatMap(t=>t.clips).some(c=>c.type==='media'&&" + P + ".assets[c.asset]?.kind==='audio')", timeout=40000)
    cl = await E("()=>{const p=" + P + ";const c=p.tracks.flatMap(t=>t.clips).find(c=>c.type==='media'&&p.assets[c.asset]?.kind==='audio');const tr=p.tracks.find(t=>t.clips.includes(c));return {start:c.start,dur:c.dur,track:tr.kind,src:p.assets[c.asset].src||''}}")
    chk(f"[{lang} {w}] the voice-over lands on a sound track at the playhead", cl["track"] == "audio" and abs(cl["start"] - 2) < 0.05 and cl["dur"] > 2, cl)
    said = ST["tts"][n0:]
    chk(f"[{lang} {w}] two lines spoken, the first in the voice picked", len(said) == 2 and said[0][0] == vid and said[0][0] != said[1][0], said)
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
