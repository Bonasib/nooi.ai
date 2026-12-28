# v390 — the nooi server draws what this device draws: Export → nooi server with studio lights, an effect FFmpeg doesn't have and a title
# that pops in. The dialog says the server draws it all (and warns only when the server can't); the MP4 has the effect and the title, the
# same picture as the frame this device's export draws.
# Needs the render service's packages (studio/) and Chromium. Run: python3 tests/v390_render.py
import asyncio, json, os, subprocess, sys, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8390; RPORT = 8391; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v390-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
FF = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True, timeout=120, stdin=subprocess.DEVNULL)
FF("-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=3", "-f", "lavfi", "-i", "sine=frequency=330:duration=3", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "600k", "-c:a", "libopus", "-shortest", D + "/media/c.webm")
json.dump({"users": {"local": {"plan": "studio", "credits": 500, "ledger": [], "jobs": {"jb220": {"id": "jb220", "owner": "local", "kind": "video", "status": "done", "url": "/media/c.webm", "title": "Beach", "created": 1, "cost": 0, "payload": {"prompt": "Beach", "model": "seedance", "dur": 3}}}}}}, open(D + "/data/db.json", "w"))
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "DASHSCOPE_", "FIREBASE_", "MINIMAX_", "NOOI_", "FREE_PERIOD", "ELEVEN", "RENDER_", "DATABASE_URL", "REDIS_URL"))}
APORT = 8700; AO = f"http://localhost:{APORT}"
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, APP_ORIGINS=AO, PORT=str(PORT), SECRET_KEY="f" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false", RENDER_API_URL=f"http://127.0.0.1:{RPORT}"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
RA = ROOT + "/studio/services/render-api"
rsrv = subprocess.Popen([RA + "/node_modules/.bin/tsx", "src/index.ts"], cwd=RA, env=dict(env, RENDER_PORT=str(RPORT), NOOI_APP_URL=B, MEDIA_DIR=D + "/media", UPLOAD_DIR=D + "/up", RENDER_DIR=D + "/out", RENDER_CONCURRENCY="1"), stdout=open(D + "/render.log", "w"), stderr=subprocess.STDOUT, start_new_session=True)   # (its own group: tsx starts a child node)
fails, out = [], {}
def chk(name, ok, info=None):
    if not ok: fails.append(name + ("" if info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]))
P = "window.__studio.editor.project"
def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,codec_name,width,height", "-of", "json", path], capture_output=True, text=True, timeout=60)
    try: return json.loads(r.stdout)
    except Exception: return {}
def http(path, headers=None):
    try:
        r = urllib.request.urlopen(urllib.request.Request(B + path, headers=headers or {}), timeout=10); return r.status, r.read().decode("utf8", "replace")
    except urllib.error.HTTPError as e: return e.code, e.read().decode("utf8", "replace")


async def run(p):
    for _ in range(60):
        st, body = http("/render-api/health"); h = json.loads(body) if st == 200 else {}
        if h.get("browserWhy") != "checking" and st == 200: break
        time.sleep(1)
    chk("the render service can draw with the studio's engine", h.get("browser") is True and h.get("browserWork", 0) > 0, h)
    b = await p.chromium.launch()
    for lang, vw, vh in [("en", 1440, 900), ("ar", 390, 844)]:
        ctx = await b.new_context(viewport={"width": vw, "height": vh}, accept_downloads=True); pg = await ctx.new_page(); errs = []; E = pg.evaluate; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        await pg.goto(B + "/studio/?job=jb220&lang=" + lang); await pg.wait_for_function(P + "&&" + P + ".tracks.some(t=>t.clips.length)", timeout=30000); await pg.wait_for_timeout(800)
        await E("""()=>{const s=window.__studio;s.editor.run('x',p=>{p.width=640;p.height=360;for(const t of p.tracks)for(const c of t.clips)if(c.type==='media'){c.dur=2;c.effects=[{id:'e',type:'aurora',enabled:true,params:{amount:1}}];c.keyframes={scale:[{t:0,v:0.6},{t:1.5,v:1}]}}})}""")
        async def dialog():
            await E("()=>window.__studio.ui.set({exportOpen:true})"); await pg.wait_for_timeout(1500); await pg.click('.sheet .ns-seg button:has-text("%s")' % ("nooi server" if lang == "en" else "nooi")); await pg.wait_for_timeout(300)
            return await E("()=>['exp-full','exp-pro'].map(k=>(document.querySelector('[data-testid='+k+']')||{}).textContent||'')")
        full, pro = await dialog(); chk(lang + ": the dialog says the server draws everything, no warning", bool(full) and not pro, [full, pro]); chk(lang + ": in the page's language", ("server draws" in full) == (lang == "en"), full)
        await E("()=>window.__studio.ui.set({exportOpen:false})"); await pg.route("**/render-api/health", lambda r: r.fulfill(json={"ok": True, "browser": False}))
        full, pro = await dialog(); chk(lang + ": a server without the engine → the warning, as before", bool(pro) and not full, [full, pro])
        await pg.unroute("**/render-api/health"); await E("()=>window.__studio.ui.set({exportOpen:false})")
        if lang == "en":
            await dialog(); await pg.click('.sheet .ns-seg button:has-text("MP4")'); await pg.click('.sheet .ns-seg button:has-text("720p")'); await pg.click('[data-testid="export-go"]')
            await pg.wait_for_selector('[data-testid="download"], .sheet .err', timeout=300000); href = await E("()=>{const a=document.querySelector('[data-testid=download]');return a?a.getAttribute('href'):'err: '+(document.querySelector('.sheet .err')||{}).textContent}")
            if href.startswith("err"): chk("made on the server", False, [href, open(D + "/render.log").read()[-900:]]); continue
            async with pg.expect_download() as dl: await pg.click('[data-testid="download"]')
            path = D + "/srv.mp4"; await (await dl.value).save_as(path); v = [s for s in probe(path).get("streams", []) if s.get("codec_type") == "video"]; chk("a real H.264 1280×720", v and v[0].get("codec_name") == "h264" and v[0].get("width") == 1280, v)
            jpg = await E("""async()=>{const s=window.__studio,r=[];await s.engine.exportProject(s.editor.project,{...s.editor.project.export,format:'webm',codec:null,size:null,width:1280,height:720,fps:s.editor.project.export.fps||30,stills:[1],onStill:(t,b)=>r.push(b)});return await new Promise(k=>{const f=new FileReader();f.onload=()=>k(f.result.split(',')[1]);f.readAsDataURL(r[0])})}""")
            import base64; open(D + "/dev.jpg", "wb").write(base64.b64decode(jpg))
            raw = lambda *a: subprocess.run(["ffmpeg", "-v", "error", *a, "-vf", "scale=320:180", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], capture_output=True, timeout=60).stdout
            A, C = raw("-ss", "1", "-i", path, "-frames:v", "1"), raw("-i", D + "/dev.jpg"); d = sum(abs(x - y) for x, y in zip(A, C)) / max(1, len(A)); out["mean difference /255"] = round(d, 2); chk("the same picture as this device's export draws at 1 s", len(A) == len(C) == 172800 and d < 4, [len(A), len(C), d])
        chk(lang + ": no page errors", not errs, errs); await ctx.close()
    await b.close()

async def main():
    async with async_playwright() as p: await run(p)
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(.25)
    asyncio.run(main())
finally:
    srv.kill()
    try: os.killpg(rsrv.pid, 9)
    except Exception: pass
print("v390 render:", json.dumps(out, ensure_ascii=False)); print("fails:", json.dumps(fails, ensure_ascii=False)); sys.exit(1 if fails else 0)
