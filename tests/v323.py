# v323: found with real free footage on the live /studio/ (4 Mixkit clips + a Mixkit song, one Arabic sentence): after a product
# promo was put after the clips, the music stopped and the subscribe button sat at the end of the FOOTAGE (8 s), not of the film (30 s).
# The film's end now counts the full-frame scenes the agents add (filmEnd323).
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8823; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v323-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M); FF = ["ffmpeg", "-v", "error", "-y"]
for i, c in enumerate(("red", "green", "blue")):
    subprocess.run(FF + ["-f", "lavfi", "-i", f"color=c={c}:s=1280x720:r=30:d=4", "-c:v", "libvpx-vp9", "-b:v", "200k", f"{M}/c{i}.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(FF + ["-f", "lavfi", "-i", "sine=f=220:d=90", f"{M}/song.wav"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]))
    if not ok: fails.append(name)
TL = "()=>{const p=window.__studio.editor.project;return p.tracks.flatMap(t=>t.clips.map(c=>({k:t.kind,m:c.motion?c.motion.tpl:null,s:+c.start.toFixed(2),e:+(c.start+c.dur).toFixed(2),n:c.type==='media'?p.assets[c.asset]?.name:''})))}"
async def run(b, w, lang):
    tag = f"[{lang} {w}]"; ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}, has_touch=w < 500, is_mobile=w < 500); pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300])); E = pg.evaluate
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&window.__studio.editor.project", timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c0.webm", f"{M}/c1.webm", f"{M}/c2.webm", f"{M}/song.wav"])
    await pg.wait_for_function("Object.values(window.__studio.editor.project.assets).length>=4", timeout=60000)
    await E("()=>window.__studio.ui.set({panelOpen:false})"); await pg.wait_for_timeout(300)
    if not await E("()=>!!document.querySelector('.mate textarea')"): await E("()=>document.querySelector('[data-testid=mate-fab]').click()")
    s = ('اجعله عمودياً، أضف كل المقاطع، كل مقطع ثانيتين، أضف الموسيقى، ثم إعلان تطبيق «nooi» «اصنع فيلمك بالذكاء الاصطناعي»، وزر اشتراك في النهاية' if lang == "ar"
         else 'vertical, add all the clips, each clip 2 seconds, add the music, then a product promo for my app "nooi" "Make your film with AI", and a subscribe button at the end')
    await pg.wait_for_selector('.mate textarea'); await pg.fill('.mate textarea', s); await pg.click('[data-testid="mate-go"]')
    await pg.wait_for_function("!document.querySelector('[data-testid=mate-thinking]')", timeout=30000); await pg.wait_for_timeout(300)
    await E("()=>(document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]')).click()")
    await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return c.length&&c.every(x=>x.classList.contains('done'))})()", timeout=120000); await pg.wait_for_timeout(500)
    tl = await E(TL); end = max(c["e"] for c in tl if c["k"] == "video" or c["m"] in ("in-logo",))
    logo = [c for c in tl if c["m"] == "in-logo"]; mus = [c for c in tl if c["k"] == "audio" and c["n"] and "song" in c["n"]]; sub = [c for c in tl if c["m"] == "so-subscribe"]
    chk(f"{tag} the promo comes after the clips and ends the film", logo and logo[0]["e"] >= 20, logo)
    chk(f"{tag} the music runs to the end of the film, not of the footage", mus and abs(mus[0]["e"] - end) < 0.05, [mus, end])
    chk(f"{tag} the subscribe button sits at the end of the film", sub and abs(sub[0]["e"] - end) < 0.05, [sub, end])
    chk(f"{tag} no page errors", not errs, errs); await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for _ in range(60):
            try:
                import urllib.request; urllib.request.urlopen(B + "/v1/health", timeout=2); break
            except Exception: await asyncio.sleep(0.5)
        await run(b, 1440, "en"); await run(b, 390, "ar"); await b.close()
try: asyncio.run(main())
finally: srv.terminate()
print("FAIL:" if fails else "ALL PASS", fails if fails else "")
