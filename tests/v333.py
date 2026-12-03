# v333: the classic and cinema shapes — 4:3, 3:2 and 21:9 beside 9:16, 1:1, 4:5 and 16:9. Found remaking the owner's "This is
# Nia" reference (a 3:2 film) in nooi Studio: the project was 1620×1080 but the export snapped to the nearest of the four shapes
# and made a 1920×1080 file with black bars at the sides. Now the picker, the export, the reframe and the agents know them.
# Also found in the same rebuilds: a font with one weight (Great Vibes) was drawn in the fallback font for good — the loader
# waited for weight 700 only, said "ready" before the face arrived, and the title was cached that way (preview and export).
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8833; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v333-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0xff2020:s=1500x1000:rate=1:duration=1", "-frames:v", "1", f"{M}/red.png"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_", "MINIMAX_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
async def mate(pg, text):
    E = pg.evaluate
    if not await E("()=>!!document.querySelector('.mate textarea')"): await E("()=>document.querySelector('[data-testid=mate-fab]').click()")
    await pg.wait_for_selector('.mate textarea', timeout=10000); await pg.fill('.mate textarea', text); await pg.click('[data-testid="mate-go"]')
    await pg.wait_for_function("!document.querySelector('[data-testid=mate-thinking]')", timeout=30000); await pg.wait_for_timeout(300)
    cards = await E("()=>[...document.querySelectorAll('.mate .mcard span')].map(x=>x.textContent)")
    if cards:
        if await E("()=>!!document.querySelector('[data-testid=mate-all]')"): await pg.click('[data-testid="mate-all"]')
        else: await pg.click('[data-testid="mate-apply-0"]')
        await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return c.length&&c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(400)
    return cards
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>window.__studio.ui.set({lang:l})", lang)
    sizes = await E("()=>{const A=window.__studio.actions,o={};for(const f of ['4:3','3:2','21:9','9:16','16:9']){A.format(f);const p=window.__studio.editor.project;o[f]=[p.width,p.height]}return o}")
    chk(f"[{lang} {w}] the format takes 4:3, 3:2 and 21:9 at 1080p", sizes == {"4:3": [1440, 1080], "3:2": [1620, 1080], "21:9": [2520, 1080], "9:16": [1080, 1920], "16:9": [1920, 1080]}, sizes)
    opts = await E("()=>[...document.querySelectorAll('.fmt select option')].map(o=>o.value)")
    chk(f"[{lang} {w}] the top bar's format picker lists the seven shapes", opts == ["9:16", "1:1", "4:5", "16:9", "4:3", "3:2", "21:9"], opts)
    # the export keeps the project's shape: a 3:2 edit makes a 3:2 file with no bars
    await E("()=>window.__studio.ui.set({rail:'media',panelOpen:true})"); await pg.wait_for_timeout(300)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/red.png"])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.w).length>=1", timeout=60000)
    x = await E("""async()=>{const S=window.__studio,A=S.actions;A.format('3:2');const p=S.editor.project;const a=Object.values(p.assets)[0];const vs=p.tracks.filter(t=>t.kind==='video');A.addAsset(a,0,vs[vs.length-1].id);
      S.ui.set({panelOpen:false});A.run('len',(q)=>{const c=q.tracks.filter(t=>t.kind==='video').flatMap(t=>t.clips)[0];c.dur=1;});
      const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:'webm',res:'720p',fps:30,quality:'medium'});
      const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(r.blob);await new Promise(x=>v.onloadeddata=x);v.currentTime=0.5;await new Promise(x=>v.onseeked=x);
      const g=document.createElement('canvas');g.width=v.videoWidth;g.height=v.videoHeight;const q=g.getContext('2d');q.drawImage(v,0,0);
      return {w:v.videoWidth,h:v.videoHeight,edge:[...q.getImageData(4,Math.floor(g.height/2),1,1).data].slice(0,3)}}""")
    chk(f"[{lang} {w}] a 3:2 edit exports 1080×720 at 720p and its side is the picture, not a black bar", x["w"] == 1080 and x["h"] == 720 and x["edge"][0] > 180 and x["edge"][1] < 90, x)
    # a one-weight font: the "font arrived" signal comes only once its face is really loaded (served here with a delay)
    async def css(route):
        u = route.request.url
        if "wght@" in u: await route.fulfill(status=400, body="no")
        else: await route.fulfill(status=200, content_type="text/css", body="@font-face{font-family:'Testy One';font-style:normal;font-weight:400;src:url(https://fonts.gstatic.com/testy.ttf) format('truetype');}")
    async def ttf(route):
        await asyncio.sleep(1.5); await route.fulfill(status=200, content_type="font/ttf", body=open("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", "rb").read())
    await pg.route("https://fonts.googleapis.com/css2?family=Testy*", css); await pg.route("https://fonts.gstatic.com/testy.ttf", ttf)
    st = await E("""async()=>{const S=window.__studio;let at=null;const got=new Promise(r=>window.addEventListener('nooi-font',()=>{const f=[...document.fonts].find(x=>x.family.replace(/["']/g,'')==='Testy One');r(f?f.status:'none')},{once:true}));
      S.actions.run('t',(q)=>{const tt=q.tracks.find(t=>t.kind==='text');tt.clips=[S.core.textClip('Hello there',0,{dur:3,style:{...S.core.textClip('x',0).style,font:'Testy One',weight:400,size:0.1}})];});S.player.seek(0.3);
      return await Promise.race([got,new Promise(r=>setTimeout(()=>r('timeout'),9000))])}""")
    chk(f"[{lang} {w}] a one-weight font says it has arrived only once its face is loaded", st == "loaded", st)
    # the agents change to the new shapes by name
    for text, f, wh in [("make it 21:9", "21:9", [2520, 1080]), ("اجعله بشكل سينما سكوب", "21:9", [2520, 1080]), ("make it 4:3 classic tv", "4:3", [1440, 1080]), ("make it 3:2", "3:2", [1620, 1080])]:
        await E("()=>window.__studio.actions.format('16:9')")
        cards = await mate(pg, text); got = await E("()=>[" + P + ".width," + P + ".height]")
        chk(f"[{lang} {w}] agents: «{text}» → {f}", got == wh and any(f in c for c in cards), {"cards": cards, "got": got})
    # the auto reframe offers the cinema and classic shapes too
    chk(f"[{lang} {w}] no page errors", not errs, errs)
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
        for _ in range(60):
            try:
                import urllib.request; urllib.request.urlopen(B + "/v1/health", timeout=1); break
            except Exception: await asyncio.sleep(0.5)
        await run(b, 1440, "en"); await run(b, 390, "ar")
        await b.close()
try: asyncio.run(main())
finally: srv.terminate()
print("\nALL OK" if not fails else f"\n{len(fails)} FAILED: " + "; ".join(fails)); raise SystemExit(1 if fails else 0)
