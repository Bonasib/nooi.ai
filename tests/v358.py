# v358: the editor and its 120 fps copies (Export → 120 fps → "Make 120 fps").
#  · a copy started from the dialog goes on its video even when the dialog was closed meanwhile
#  · a copy started before the page was reloaded is picked up when the dialog opens again (shown as being made, then put on
#    its video) — before, it was lost and a second tap started (and paid for) another one
#  · the copy is as long as its video and really 120 fps
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8459; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v358-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for i, (c, r) in enumerate([("0xff3020", 24), ("0x2060ff", 30)]):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={c}:s=320x180:rate={r}:duration=2", "-f", "lavfi", "-i", f"color=c=white:s=40x40:rate={r}",
                    "-filter_complex", "[0][1]overlay=x='20+t*100':y=70:shortest=1", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "300k", f"{M}/c{i}.webm"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_", "MINIMAX_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="true", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
def probe(f):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=avg_frame_rate:format=duration", "-of", "json", f], capture_output=True, text=True); j = json.loads(r.stdout)
    a, b = map(float, j["streams"][0]["avg_frame_rate"].split("/")); return {"fps": a / b, "dur": float(j["format"]["duration"])}
async def open120(pg):
    E = pg.evaluate
    await E("()=>window.__studio.ui.set({exportOpen:true})"); await pg.wait_for_timeout(500)
    await E("()=>{const b=[...document.querySelectorAll('.ns-seg button')].find(x=>x.textContent.trim()==='120');b&&b.click()}")
    await pg.wait_for_selector('[data-testid=f357]', timeout=10000)
async def run(b, lang):
    ctx = await b.new_context(viewport={"width": 1440, "height": 900}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c{i}.webm" for i in range(2)])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.duration>1).length>=2", timeout=60000)
    await E("()=>{const S=window.__studio,p=S.editor.project;for(const a of Object.values(p.assets).filter(a=>a.kind==='video').sort((a,b)=>a.name.localeCompare(b.name)))S.actions.addAsset(a)}")
    await pg.wait_for_function("window.__studio.editor.project.tracks.flatMap(t=>t.clips).length>=2", timeout=10000)
    ids = await E("()=>Object.values(" + P + ".assets).filter(a=>a.kind==='video').sort((a,b)=>a.name.localeCompare(b.name)).map(a=>a.id)")
    await open120(pg)
    # 1) started here, the dialog closed while it is made: it still goes on its video
    await pg.click(f'[data-testid=f357-go-{ids[0]}]')
    await pg.wait_for_selector(f'[data-testid=f357-{ids[0]}] .bar', timeout=30000)
    await E("()=>window.__studio.ui.set({exportOpen:false})")
    try: await pg.wait_for_function(f"!!{P}.assets['{ids[0]}'].smooth120", timeout=180000); ok1 = True
    except Exception: ok1 = False
    sm = await E(f"()=>{P}.assets['{ids[0]}'].smooth120||null")
    chk(f"[{lang}] closed while it was made: the copy still goes on its video", ok1, sm)
    if sm:
        pr = probe(D + "/media/" + os.path.basename(sm)); src = probe(M + "/c0.webm")
        chk(f"[{lang}] the copy is 120 fps and as long as its video", abs(pr["fps"] - 120) < 0.1 and abs(pr["dur"] - src["dur"]) < 0.02, {"copy": pr, "src": src})
    # 2) started, then the page reloaded at once: the dialog finds the job, shows it being made, then puts it on its video
    await open120(pg)
    await pg.click(f'[data-testid=f357-go-{ids[1]}]')
    await pg.wait_for_function("fetch('/v1/jobs').then(r=>r.json()).then(j=>(j.jobs||j).some(x=>x.f357))", timeout=30000)
    jobs = await E(f"()=>fetch('/v1/jobs').then(r=>r.json()).then(j=>(j.jobs||j).filter(x=>x.f357==='{ids[1]}').length)")
    await pg.wait_for_timeout(1500)
    await pg.reload(); await pg.wait_for_function("window.__studio&&" + P + "&&Object.keys(" + P + ".assets).length>=2", timeout=30000)
    gone = await E(f"()=>!{P}.assets['{ids[1]}'].smooth120")
    await open120(pg)
    seen = False
    for _ in range(40):
        st = await E(f"()=>{{const li=document.querySelector('[data-testid=f357-{ids[1]}]');return li?(li.querySelector('.bar.ind')?'making':li.querySelector('.ok')?'ready':li.querySelector('button')?'button':'?'):'none'}}")
        if st in ("making", "ready"): seen = True; break
        await pg.wait_for_timeout(250)
    chk(f"[{lang}] after a reload the dialog shows the copy being made (no second job asked for)", gone and seen and jobs == 1, {"st": st, "jobs": jobs})
    try: await pg.wait_for_function(f"!!{P}.assets['{ids[1]}'].smooth120", timeout=180000); ok2 = True
    except Exception: ok2 = False
    n2 = await E(f"()=>fetch('/v1/jobs').then(r=>r.json()).then(j=>(j.jobs||j).filter(x=>x.f357==='{ids[1]}').length)")
    chk(f"[{lang}] …and puts it on its video when it is ready, with one job only", ok2 and n2 == 1, {"jobs": n2})
    chk(f"[{lang}] no page errors", not errs, errs[:3])
    await ctx.close()
async def main():
    for _ in range(80):
        try:
            import urllib.request; urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: await asyncio.sleep(0.25)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        try:
            await run(b, "en"); await run(b, "ar")
        finally: await b.close()
try: asyncio.run(main())
finally: srv.terminate()
print("\n" + ("ALL PASS" if not fails else f"{len(fails)} FAILED: " + "; ".join(fails))); raise SystemExit(1 if fails else 0)
