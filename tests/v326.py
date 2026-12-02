# v326: the AI voice-over speaks Arabic in a chosen dialect (Saudi Najdi by default): the text AI is told to rewrite the words in that
# dialect, the voice speaks the rewritten words, the captions are those words, and a voice sample says a line in the dialect.
# Stand-ins: ElevenLabs (speech) and an OpenAI-compatible text AI that answers in Najdi words.
import asyncio, json, os, subprocess, tempfile, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8826; MP = 8827; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v326-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=220:duration=1.5", "-c:a", "libmp3lame", D + "/s.mp3"], check=True, stdin=subprocess.DEVNULL)
AUD = open(D + "/s.mp3", "rb").read(); ST = {"tts": [], "llm": []}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, body, ct): self.send_response(code); self.send_header("content-type", ct); self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        if self.path.startswith("/el/v1/voices"): return self._send(200, json.dumps({"voices": []}).encode(), "application/json")
        self._send(404, b"{}", "application/json")
    def do_POST(self):
        n = int(self.headers.get("content-length") or 0); b = self.rfile.read(n)
        if self.path.startswith("/el/v1/text-to-speech/"): ST["tts"].append([self.path.split("/")[-1].split("?")[0], json.loads(b).get("text")]); return self._send(200, AUD, "audio/mpeg")
        if self.path.startswith("/llm/chat/completions"):
            m = json.loads(b); prompt = m["messages"][-1]["content"]; ST["llm"].append(prompt)
            i = prompt.rfind("LINES: "); items = json.loads(prompt[i + 7: prompt.index("\n", i) if "\n" in prompt[i:] else None])
            out = {"lines": [{"i": x["i"], "text": "وش رايكم نبدأ الحين؟ ترى الشغل زين مره.", "emotion": "warm"} for x in items]}
            return self._send(200, json.dumps({"choices": [{"message": {"role": "assistant", "content": json.dumps(out, ensure_ascii=False)}}]}).encode(), "application/json")
        self._send(404, b"{}", "application/json")
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", MP), H).serve_forever, daemon=True).start()
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "DASHSCOPE_", "MINIMAX_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false",
                       ELEVENLABS_API_KEY="el-test", ELEVENLABS_BASE_URL=f"http://localhost:{MP}/el", LOCAL_LLM_URL=f"http://localhost:{MP}/llm", LOCAL_LLM_MODEL="test"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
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
    await pg.wait_for_selector('[data-testid="vx-voice-0"]', timeout=15000)
    nod = await E("()=>!document.querySelector('[data-testid=vx-dialect]')")
    if lang == "en": chk(f"[{lang} {w}] no dialect picker before Arabic words", nod)
    await pg.fill('[data-testid="vx-text"]', "مرحباً بكم، سنبدأ الآن. العمل جيد جداً.")
    d = await E("()=>{const s=document.querySelector('[data-testid=vx-dialect]');return s&&{v:s.value,n:s.options.length,t:s.options[s.selectedIndex].textContent}}")
    chk(f"[{lang} {w}] Arabic words → a dialect picker, Saudi Najdi first", d and d["v"] == "najdi" and d["n"] == 6, d)
    ov = await E("()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
    chk(f"[{lang} {w}] nothing sideways", ov["sw"] <= ov["cw"] + 1, ov)
    vid = await E("(i)=>document.querySelector('[data-testid=vx-voice-0]').options[i].value", 2 if lang == "en" else 3)  # (each voice's dialect sample is made once, then kept)
    await pg.select_option('[data-testid="vx-voice-0"]', vid)
    n0 = len(ST["tts"]); await pg.click('[data-testid="vx-hear-0"]'); await pg.wait_for_timeout(2500)
    hs = ST["tts"][n0:]
    chk(f"[{lang} {w}] the voice sample says a line in the Najdi dialect", len(hs) == 1 and "وش" in (hs[0][1] or ""), hs)
    l0 = len(ST["llm"]); t0 = len(ST["tts"])
    await E("()=>{const S=window.__studio;S.player.seek(1)}")
    await pg.click('[data-testid="vx-make"]')
    await pg.wait_for_function("Object.values(" + P + ".tracks).flatMap(t=>t.clips).some(c=>c.type==='media'&&" + P + ".assets[c.asset]?.kind==='audio')", timeout=40000)
    pr = ST["llm"][l0:]
    chk(f"[{lang} {w}] the text AI is told: Saudi Najdi, never Fusha", len(pr) >= 1 and "Najdi" in pr[0] and "never Fusha" in pr[0], [x[:200] for x in pr])
    said = ST["tts"][t0:]
    chk(f"[{lang} {w}] the voice speaks the Najdi words", len(said) == 1 and "الحين" in (said[0][1] or ""), said)
    sc = await E("()=>{const p=" + P + ";const a=Object.values(p.assets).find(a=>a.kind==='audio');return a&&a.script}")
    chk(f"[{lang} {w}] the captions' words are the Najdi words spoken", sc and "الحين" in sc, sc)
    await pg.select_option('[data-testid="vx-dialect"]', "hijazi")
    l0 = len(ST["llm"]); await pg.click('[data-testid="vx-make"]'); await pg.wait_for_timeout(4000)
    chk(f"[{lang} {w}] Hijazi picked → the text AI is told Hijazi", len(ST["llm"]) > l0 and "Hijazi" in ST["llm"][l0], [x[:160] for x in ST["llm"][l0:]])
    keep = await E("()=>localStorage.getItem('nooi.dia326')")
    chk(f"[{lang} {w}] the dialect is remembered", keep == "hijazi", keep)
    await E("()=>localStorage.removeItem('nooi.dia326')")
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
