#!/usr/bin/env python3
"""v390: films the 3D World and the coloring book for the menu — the tools themselves at work on this machine (nothing drawn by hand)
→ public/menu390/world.mp4, coloring.mp4 (+ .jpg). Run from the repo: python3 scripts/menu390/world.py [world|coloring]"""
import asyncio, base64, json, os, subprocess, sys, tempfile, time
from playwright.async_api import async_playwright
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); PORT = 8897; B = f"http://localhost:{PORT}"; O = R + "/public/menu390"; os.makedirs(O, exist_ok=True)
D = tempfile.mkdtemp(prefix="nooi-m390-"); [os.makedirs(D + "/" + x) for x in ("data", "media", "f")]; [os.symlink(R + "/" + x, D + "/" + x) for x in ("public", "node_modules")]
env = {k: v for k, v in os.environ.items() if not k.startswith(("FIREBASE_", "NOOI_"))}
srv = subprocess.Popen(["node", R + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="f" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false"), stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
WHAT = sys.argv[1:] or ["world", "coloring"]
def film(name, still):
    f = ["-c:v", "libx264", "-preset", "medium", "-crf", "24", "-pix_fmt", "yuv420p", "-movflags", "+faststart"]
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", "24", "-i", D + "/f/%03d.jpg", "-vf", "scale=360:270:flags=lanczos", *f, f"{O}/{name}.mp4"], check=True); subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(still), "-i", f"{O}/{name}.mp4", "-frames:v", "1", "-q:v", "4", f"{O}/{name}.jpg"], check=True)
async def main():
    for _ in range(60):
        try: import urllib.request; urllib.request.urlopen(B + "/v1/health", timeout=2); break
        except Exception: time.sleep(.5)
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 1440, "height": 900}); await pg.add_init_script("localStorage.setItem('nooiWorldVol','2');localStorage.setItem('nooiWorldTier','mid')"); await pg.goto(B + "/")
        await pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
        await pg.evaluate("()=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang('en');document.getElementById('modalRoot').innerHTML='';go('world');renderAll()}")
        if "coloring" in WHAT:   # the page's own lineArt() on one of nooi's pictures, then a crayon line that sweeps across
            await pg.evaluate("""async()=>{const im=new Image();im.src='/style353/anim2d.webp';await im.decode();const c=document.createElement('canvas');c.width=720;c.height=540;const x=c.getContext('2d'),k=Math.max(720/im.naturalWidth,540/im.naturalHeight),w=im.naturalWidth*k,h=im.naturalHeight*k;x.drawImage(im,(720-w)/2,(540-h)*.2,w,h);const a=lineArt(c,{kids:true,detail:62,weight:1});
              window.__c=f=>{const o=document.createElement('canvas');o.width=720;o.height=540;const q=o.getContext('2d');q.drawImage(a,0,0);const t=f/96,s=t<.1?0:t<.6?(t-.1)/.5:t<.85?1:1-(t-.85)/.15,X=s*(720+160)-80;q.save();q.beginPath();q.moveTo(0,0);q.lineTo(X+60,0);q.lineTo(X-60,540);q.lineTo(0,540);q.clip();q.drawImage(c,0,0);q.restore();if(s>0&&s<1){q.strokeStyle='#D9F43B';q.lineWidth=9;q.beginPath();q.moveTo(X+60,0);q.lineTo(X-60,540);q.stroke()}return o.toDataURL('image/jpeg',.92)}}""")
            for f in range(96): open(f"{D}/f/{f:03}.jpg", "wb").write(base64.b64decode((await pg.evaluate("f=>__c(f)", f)).split(",")[1]))
            film("coloring", 1.4)
        if "world" in WHAT:
            await pg.wait_for_function("typeof NW!=='undefined'&&NW.E", timeout=60000); await pg.evaluate("()=>{const t=document.querySelector('#nwprompt');S.world.prompt='a castle by a lake with boats, trees and deer on a sunny morning';if(t)t.value=S.world.prompt;nwGo()}")
            await pg.wait_for_function("NW.W&&!NW.busy", timeout=120000); await pg.wait_for_timeout(12000)
            st = pg.locator("#nwstage canvas").first
            for f in range(96):
                await pg.evaluate("f=>{const WD=36,WH=4,a=2.95+Math.sin(f/96*Math.PI*2)*.36;(NW.W.player||NW.W).shot({az:a,el:.26,dist:WD,h:WH})}", f); await pg.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
                box = await st.bounding_box(); h = min(box["height"], box["width"] * .75); w = h * 4 / 3; await pg.screenshot(path=f"{D}/f/{f:03}.jpg", type="jpeg", quality=92, clip={"x": box["x"] + (box["width"] - w) / 2, "y": box["y"] + (box["height"] - h) / 2, "width": w, "height": h}, style="#nwstage>*:not(canvas),.nw-top,.nw-touch{visibility:hidden!important}")
            film("world", 1)
        await b.close()
try: asyncio.run(main())
finally: srv.terminate()
