# v292 — what the owner hit making a reel in nooi Studio, fixed:
#  · a result saved with the site's other address (https://nooi.ai/… opened on www.nooi.ai) plays — the studio uses the path,
#    and the server allows the www / bare twin of PUBLIC_BASE_URL
#  · Arabic words in a Latin-only template font (Headline = Anton) are drawn with an Arabic font; a long title never runs past a
#    tall 9:16 frame
#  · music made in Audio starts at 0 and ends with the pictures (not at the playhead)
#  · Export: the progress / the file shows by the button, in view, with a note
#  · a paused preview whose video hasn't arrived says "Loading"
#  · sign-in: nooi's own film behind it; the 18+ line is one sentence (Arabic reads in order)
# Run: python3 tests/v292.py
import asyncio, json, os, subprocess, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8792; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v292-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
FF = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True, timeout=120, stdin=subprocess.DEVNULL)
FF("-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=3", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "600k", D + "/media/r.webm")
FF("-f", "lavfi", "-i", "color=c=0x2255aa:s=360x640:rate=30:duration=3", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "300k", D + "/media/blue.webm")
TWIN = f"http://www.localhost:{PORT}"
json.dump({"users": {"local": {"plan": "studio", "credits": 500, "ledger": [], "jobs": {
    "jb1": {"id": "jb1", "owner": "local", "kind": "video", "status": "done", "url": TWIN + "/media/r.webm", "title": "Twin", "created": 1, "cost": 0, "payload": {"prompt": "Twin", "model": "seedance", "dur": 3}}}}},
    "showcase": {"desert-rider": {"status": "done", "url": TWIN + "/media/r.webm"}}}, open(D + "/data/db.json", "w"))
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="f" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
ROW = "(y)=>{const c=document.querySelector('[data-testid=preview]'),g=c.getContext('webgl2'),W=c.width,H=c.height,d=new Uint8Array(W*4);g.readPixels(0,Math.round(H*(1-y)),W,1,g.RGBA,g.UNSIGNED_BYTE,d);let a=-1,b=-1;for(let x=0;x<W;x++){const i=x*4;if(d[i]>200&&d[i+1]>200&&d[i+2]>200){if(a<0)a=x;b=x}}return {a:a/W,b:b/W,W}}"

def cors():
    r = urllib.request.Request(B + "/v1/config", headers={"Origin": TWIN})
    with urllib.request.urlopen(r, timeout=10) as x: return x.headers.get("Access-Control-Allow-Origin")

async def studio(p):
    b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width": 1440, "height": 900}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    # 1 · the result saved with the twin address plays from this page's own origin
    await pg.goto(B + "/studio/?job=jb1"); await pg.wait_for_function(P + "&&" + P + ".tracks.some(t=>t.clips.length)", timeout=30000)
    src = await E("()=>Object.values(" + P + ".assets).map(a=>a.src)")
    chk("a twin-address result is kept as /media/…", "/media/r.webm" in src, src)
    ok = await pg.wait_for_function("()=>Object.values(" + P + ".assets).some(a=>a.duration>2&&a.strip)", timeout=30000)
    chk("its pictures and length are read (no CORS failure)", bool(ok))
    # 2 · music starts at 0 and ends with the picture
    await E("()=>window.__studio.player.seek(2)"); await pg.wait_for_timeout(200)
    await pg.click('[data-testid="rail-audio"]')
    await pg.wait_for_selector('[data-testid="cm-add"]', timeout=15000); await pg.click('[data-testid="cm-add"]')
    await pg.wait_for_function("()=>" + P + ".tracks.some(t=>t.kind==='audio'&&t.clips.length)", timeout=30000)
    m = await E("()=>{const c=" + P + ".tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips)[0];return {start:c.start,dur:c.dur,fo:c.fadeOut}}")
    chk("music starts at 0", m["start"] == 0, m); chk("music ends with the pictures (≈3 s) and fades out", abs(m["dur"] - 3) < 0.2 and m["fo"] > 0, m)
    # 3 · a long Arabic title in Headline (Anton) on a 9:16 frame: an Arabic font, inside the frame
    await E("()=>{const S=window.__studio;S.editor.run('f',p=>{p.width=1080;p.height=1920});S.player.resize();for(const t of " + P + ".tracks)for(const c of t.clips)c.transform.scale=0.0001;S.editor.run('hide',p=>{for(const t of p.tracks)if(t.kind!=='audio')for(const c of t.clips)if(c.type==='media')c.transform.scale=0.0001})}")
    await E("()=>window.__studio.actions.addText('headline','شحن من الصين إلى العالم عبر الموانئ الكبرى')")
    await E("()=>{const c=" + P + ".tracks.flatMap(t=>t.clips).find(c=>c.type==='text');window.__studio.player.seek(c.start+1.2)}"); await pg.wait_for_timeout(2500)
    await E("()=>window.__studio.player.redraw()"); await pg.wait_for_timeout(400)
    fnt = await E("()=>document.fonts.check('400 40px \"Lalezar\"','شحن')")
    chk("the Arabic headline uses an Arabic display font (Lalezar loaded)", fnt)
    r = await E(ROW, 0.5)
    chk("the long Arabic title stays inside the 9:16 frame", r["a"] > 0.02 and r["b"] < 0.98 and r["a"] >= 0, r)
    # 4 · export: the status shows by the button and in view
    await E("()=>window.__studio.ui.set({exportOpen:true})"); await pg.wait_for_selector('[data-testid="export-go"]')
    await pg.click('text=WEBM'); await pg.click('.expgrid button:has-text("720p")'); await pg.click('[data-testid="export-go"]')
    await pg.wait_for_selector('[data-testid="exp-prog"], [data-testid="download"]', timeout=20000)
    vis = await E("()=>{const e=document.querySelector('[data-testid=exp-prog]')||document.querySelector('[data-testid=download]');const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}")
    chk("export status is shown in view", vis)
    await pg.wait_for_selector('[data-testid="download"]', timeout=400000)   # (a CI runner draws in software: slow)
    note = await E("()=>[...document.querySelectorAll('.toast')].map(t=>t.textContent).join('|')")
    chk("a 'ready' note when the file is made", "ready" in note, note)
    chk("no page errors (studio)", not errs, errs)
    await b.close()

async def loading(p):
    b = await p.chromium.launch(); pg = await (await b.new_context(viewport={"width": 1280, "height": 800})).new_page(); E = pg.evaluate
    async def slow(route):
        await asyncio.sleep(6); await route.continue_()
    await pg.goto(B + "/studio/?job=jb1"); await pg.wait_for_function(P + "&&" + P + ".tracks.some(t=>t.clips.length)", timeout=30000); await pg.wait_for_timeout(1500)
    await pg.route("**/media/blue.webm", slow)
    await E("()=>{const S=window.__studio;S.editor.run('add',p=>{p.assets.slow1={id:'slow1',kind:'video',name:'slow',src:'/media/blue.webm',duration:3,w:360,h:640,createdAt:1,hasAudio:false}});S.actions.addAsset(S.editor.project.assets.slow1,0);S.editor.run('top',p=>{for(const t of p.tracks)for(const c of t.clips)if(c.asset!=='slow1'&&c.type==='media')c.transform.scale=0.0001});S.player.seek(0.5)}")
    shown = await pg.wait_for_selector('[data-testid="pv-loading"]', timeout=5000)
    chk("a paused preview waiting for its video says Loading", bool(shown))
    gone = await pg.wait_for_selector('[data-testid="pv-loading"]', state="detached", timeout=20000)
    chk("…and the tag goes once the picture is there", True)
    await b.close()

async def signin(p):
    b = await p.chromium.launch(); pg = await (await b.new_context(viewport={"width": 1280, "height": 800})).new_page(); E = pg.evaluate
    await pg.goto(B + "/"); await pg.wait_for_function("typeof vAuth==='function'&&typeof SC!=='undefined'&&SC.items", timeout=30000)
    for lang in ("ar", "en"):
        h = await E("(l)=>{S.lang=l;AU.showAuth=true;AU.step='start';AU.legal=false;const d=document.createElement('div');d.id='t292';d.style.cssText='position:fixed;inset:0;z-index:9999;background:var(--bg)';d.innerHTML=vAuth();document.getElementById('t292')?.remove();document.body.appendChild(d);const lab=d.querySelector('.agree292');return {film:!!d.querySelector('video.authfilm292'),src:d.querySelector('video.authfilm292')?.getAttribute('src'),spans:lab?lab.querySelectorAll(':scope>span').length:0,dir:lab?.querySelector('span')?.dir,links:lab?lab.querySelectorAll('span a').length:0}}", lang)
        chk(lang + " · sign-in shows nooi's own film from this site", h["film"] and h["src"] == "/media/r.webm", h)
        chk(lang + " · the agreement is one sentence with its three links", h["spans"] == 1 and h["links"] == 3 and h["dir"] == ("rtl" if lang == "ar" else "ltr"), h)
        await pg.wait_for_timeout(1500); await pg.screenshot(path=f"/tmp/v292-signin-{lang}.png")
    await b.close()

async def main():
    for _ in range(60):
        try: urllib.request.urlopen(B + "/v1/health", timeout=2); break
        except Exception: time.sleep(0.5)
    chk("the server allows the www twin of PUBLIC_BASE_URL", cors() == TWIN, cors())
    async with async_playwright() as p:
        await studio(p); await loading(p); await signin(p)
try: asyncio.run(main())
finally: srv.kill()
print("\nv292:", "OK" if not fails else f"{len(fails)} failed: " + "; ".join(fails))
raise SystemExit(1 if fails else 0)
