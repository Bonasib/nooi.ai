# v298: clips of another shape leave black bars — the preview says so, with one tap for a blurred background (the same
# picture enlarged and blurred behind it, in the preview and the export) or to fill the frame; the AI voice list in Arabic.
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8799; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v298-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for i, c in enumerate(["0xff3020", "0x2060ff"]):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={c}:s=640x360:rate=30:duration=3", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "500k", f"{M}/w{i}.webm"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
PX = "(y)=>{const c=document.querySelector('[data-testid=preview]');const g=document.createElement('canvas');g.width=c.width;g.height=c.height;const x=g.getContext('2d');x.drawImage(c,0,0);return [...x.getImageData(Math.floor(c.width/2),Math.floor(c.height*y),1,1).data].slice(0,3)}"
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 761 if w == 1054 else 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.actions.format('tiktok');S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/w0.webm", f"{M}/w1.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.duration>1&&a.w).length>=2", timeout=60000)
    await E("""()=>{const S=window.__studio,A=S.actions,p=S.editor.project;const v1=p.tracks.filter(t=>t.kind==='video').slice(-1)[0].id;
      for(const a of Object.values(p.assets).sort((x,y)=>x.name<y.name?-1:1))A.addAsset(a,undefined,v1);S.editor.select([]);S.ui.set({panelOpen:false});S.player.seek(0.5)}""")
    await pg.wait_for_selector('[data-testid="bars"]', timeout=15000)
    note = await E("()=>document.querySelector('[data-testid=bars]').textContent")
    chk(f"[{lang} {w}] the preview says the clips leave black bars", ("2" in note) or ("مقطعان" in note), note)
    fit = await E("()=>{const n=document.querySelector('[data-testid=bars]').getBoundingClientRect(),b=document.querySelector('.stagebox').getBoundingClientRect(),s=document.querySelector('[data-testid=bars] span').getBoundingClientRect();return {l:n.left-b.left,r:b.right-n.right,sw:Math.round(s.width),h:Math.round(n.height)}}")
    chk(f"[{lang} {w}] the notice sits inside the preview box with readable lines", fit["l"] >= 0 and fit["r"] >= 0 and fit["sw"] >= 120, fit)
    await pg.wait_for_timeout(800)
    top0 = await E(PX, 0.06)
    chk(f"[{lang} {w}] before: the top of a 9:16 frame is a black bar", max(top0) < 25, top0)
    await pg.click('[data-testid="bars-blur"]'); await pg.wait_for_timeout(1200)
    top1 = await E(PX, 0.06); mid = await E(PX, 0.5)
    fb = await E("()=>" + P + ".tracks.flatMap(t=>t.clips).filter(c=>c.fillBg==='blur').length")
    chk(f"[{lang} {w}] blurred background on both clips, the notice gone", fb == 2 and not await E("()=>!!document.querySelector('[data-testid=bars]')"), fb)
    chk(f"[{lang} {w}] the bar now shows the picture's colour (red), the middle the picture itself", top1[0] > 120 and top1[2] < 110 and mid[0] > 200, {"top": top1, "mid": mid})
    if w > 500:
        x = await E("""async()=>{const S=window.__studio;const r=await S.engine.exportProject(S.editor.project,{preset:'tiktok',format:'webm',res:'720p',fps:30,quality:'medium',width:180,height:320});
          const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(r.blob);await new Promise(x=>v.onloadedmetadata=x);const at=async t=>{v.currentTime=t;await new Promise(x=>v.onseeked=x);const c=document.createElement('canvas');c.width=180;c.height=320;const g=c.getContext('2d');g.drawImage(v,0,0);return [...g.getImageData(90,10,1,1).data].slice(0,3)};
          return {a:await at(1),b:await at(4)}}""")
        chk("the device export fills the bars too (red then blue)", x["a"][0] > 120 and x["b"][2] > 120 and x["b"][0] < 110, x)
        await E("()=>window.__studio.editor.undo()")
        await pg.wait_for_selector('[data-testid="bars"]', timeout=10000); await pg.click('[data-testid="bars-fill"]'); await pg.wait_for_timeout(400)
        sc = await E("()=>" + P + ".tracks.flatMap(t=>t.clips).filter(c=>c.type==='media').map(c=>c.transform.scale)")
        chk("Fill the frame enlarges each clip to cover 9:16", all(abs(s - (16/9)/(9/16)) < 0.02 for s in sc), sc)
    else:
        await E("()=>window.__studio.editor.undo()"); await pg.wait_for_selector('[data-testid="bars"]', timeout=10000)
        await pg.click('[data-testid="bars-keep"]'); await pg.wait_for_timeout(300)
        chk(f"[{lang} {w}] Keep the bars hides the notice", not await E("()=>!!document.querySelector('[data-testid=bars]')"))
        ov = await E("()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
        chk(f"[{lang} {w}] nothing sticks out of the page", ov["sw"] <= ov["cw"] + 1, ov)
    chk(f"[{lang} {w}] no page errors", not errs, errs)
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); await run(b, 1440, "en"); await run(b, 390, "ar"); await run(b, 1054, "ar"); await b.close()
try:
    import time; time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("PASS" if not fails else f"FAIL {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
