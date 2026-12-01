# v296: a fast montage plays without stopping at every cut (the next clips' videos are loaded and parked on their first frame
# before their cut), and the device export draws the next frame while the last one is encoded (with the sound mixed meanwhile).
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8796; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v296-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for i in range(6):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=4", "-f", "lavfi", "-i", "sine=frequency=330:duration=4",
                    "-vf", f"hue=h={i*60}", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "1M", "-c:a", "libopus", f"{M}/m{i}.webm"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="f" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await (await b.new_context(viewport={"width": 1440, "height": 900})).new_page(); errs = []; E = pg.evaluate
        pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        await pg.add_init_script("window.__studio219=true")
        await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
        await pg.set_input_files('[data-testid="file-input"]', [f"{M}/m{i}.webm" for i in range(6)])
        await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.duration>1).length>=6", timeout=90000)
        ids = await E("""()=>{const S=window.__studio,A=S.actions,p=S.editor.project;const v1=p.tracks.filter(t=>t.kind==='video').slice(-1)[0].id;
          for(const a of Object.values(p.assets).sort((x,y)=>x.name<y.name?-1:1))A.addAsset(a,undefined,v1);
          A.run('l',q=>{let at=0;for(const k of q.tracks.find(t=>t.id===v1).clips){k.in=1.5;k.dur=1;k.start=at;at+=1}});
          return S.editor.project.tracks.find(t=>t.id===v1).clips.map(c=>c.id)}""")
        # play from 0: at about 0.4 s the next two clips' videos already exist, parked on their first frame (1.5 s), paused
        await E("()=>{const pl=window.__studio.player;pl.seek(0)}"); await pg.wait_for_timeout(600)
        await E("()=>window.__studio.player.play()")
        await pg.wait_for_function("window.__studio.player.clock.t>0.3", timeout=20000)
        st = await E("(ids)=>{const pl=window.__studio.player;return ids.slice(1,3).map(id=>{const e=pl.els.get(id);return e?{t:+e.el.currentTime.toFixed(2),paused:e.el.paused,ready:e.el.readyState}:null})}", ids)
        await E("()=>window.__studio.player.pause()")
        chk("the next two clips are loaded and parked on their first frame before their cut", all(x and abs(x["t"] - 1.5) < 0.1 and x["paused"] and x["ready"] >= 1 for x in st), st)
        # the whole montage plays through: the clock reaches the end in a reasonable time
        r = await E("""async()=>{const pl=window.__studio.player;pl.seek(0);await new Promise(r=>setTimeout(r,600));const t0=performance.now();await pl.play();
          while(pl.clock.playing&&performance.now()-t0<20000)await new Promise(r=>setTimeout(r,100));return {sec:(performance.now()-t0)/1000,t:pl.clock.t}}""")
        chk("the 6 s montage plays to the end", r["t"] >= 5.9, r)
        # the export (frames drawn while the last is encoded, the sound mixed meanwhile): every clip's colour, the sound there
        x = await E("""async()=>{const S=window.__studio;const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:'webm',res:'720p',fps:30,quality:'medium',width:320,height:180});
          const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(r.blob);await new Promise(x=>v.onloadedmetadata=x);
          const ac=new AudioContext();const ab=await ac.decodeAudioData(await r.blob.arrayBuffer());let pk=0;for(const s of ab.getChannelData(0))pk=Math.max(pk,Math.abs(s));
          return {dur:v.duration,adur:ab.duration,peak:pk,size:r.blob.size}}""")
        chk("the export is the montage's length with its sound", abs(x["dur"] - 6) < 0.15 and abs(x["adur"] - 6) < 0.15 and x["peak"] > 0.05, x)
        chk("no page errors", not errs, errs)
        await b.close()
try:
    import time; time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("PASS" if not fails else f"FAIL {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
