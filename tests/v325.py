# v325: the new green-screen keyer (colour difference, shrink / soften the edge, matte levels, spill kept bright) against the old key,
# remove blur (detail measured before / after), hand tracking (the hand finder loads on the device; a clip attached to a tracked hand
# moves, turns and grows with it), the eight "Motion design" pieces (EN / AR, wide / tall, they move) and the ideas that the agents build.
import asyncio, json, os, subprocess, tempfile, time
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8825; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v325-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M); FF = ["ffmpeg", "-v", "error", "-y"]
# a studio green screen: uneven light (falloff, a crease), a "person" (skin, dark jacket, white shirt, soft hair edge) with green spill on the rim
W0, H0 = 640, 360; yy, xx = np.mgrid[0:H0, 0:W0]
os.makedirs(M + "/gs", exist_ok=True)
for f in range(24):
    light = 0.78 + 0.22 * np.exp(-(((xx - W0 * 0.45) / (W0 * 0.6)) ** 2 + ((yy - H0 * 0.4) / (H0 * 0.7)) ** 2)) - 0.06 * np.exp(-((xx - W0 * 0.8) / 12) ** 2)
    bg = np.stack([0.10 * light, 0.70 * light, 0.27 * light], -1)
    cx = W0 * 0.5 + f * 2; m = Image.new("L", (W0, H0), 0); d = ImageDraw.Draw(m)
    d.ellipse([cx - 45, 60, cx + 45, 170], fill=255); d.rounded_rectangle([cx - 110, 160, cx + 110, 360], 40, fill=255)
    m = m.filter(ImageFilter.GaussianBlur(2.2)); a = np.asarray(m) / 255.0
    fg = np.zeros((H0, W0, 3)); fg[:] = [0.86, 0.66, 0.52]; body = (yy > 165); fg[body] = [0.09, 0.09, 0.11]; shirt = body & (np.abs(xx - cx) < 28); fg[shirt] = [0.95, 0.95, 0.93]
    rim = np.clip(1 - np.abs(a - 0.55) * 2.2, 0, 1)[..., None]; fg = fg + rim * np.array([-0.05, 0.25, -0.05])   # spill
    img = np.clip(fg * a[..., None] + bg * (1 - a[..., None]), 0, 1)
    Image.fromarray((img * 255).astype(np.uint8)).save(f"{M}/gs/{f:03d}.png")
subprocess.run(FF + ["-framerate", "12", "-i", f"{M}/gs/%03d.png", "-c:v", "libvpx-vp9", "-b:v", "2M", "-pix_fmt", "yuv420p", f"{M}/green.webm"], check=True, stdin=subprocess.DEVNULL)
# a sharp picture (text, edges) and its blurred copy
im = Image.new("RGB", (800, 450), (235, 232, 225)); d = ImageDraw.Draw(im)
for i in range(0, 800, 40): d.line([(i, 0), (i + 200, 450)], fill=(30, 30, 40), width=3)
d.rectangle([300, 150, 500, 300], fill=(200, 60, 40)); im.filter(ImageFilter.GaussianBlur(2.6)).save(f"{M}/soft.png")
Image.new("RGB", (200, 200), (255, 255, 255)).save(f"{M}/white.png")
subprocess.run(FF + ["-f", "lavfi", "-i", "color=c=0x202020:s=640x360:r=30:d=4", "-c:v", "libvpx-vp9", "-b:v", "200k", f"{M}/plain.webm"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
OUT = os.environ.get("V325_OUT", D)
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok and info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]))
    if not ok: fails.append(name)
async def page(b, w, lang, files=()):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}, has_touch=w < 500, is_mobile=w < 500); pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&window.__studio.editor.project", timeout=30000)
    await pg.evaluate("(l)=>window.__studio.ui.set({lang:l})", lang)
    if files:
        await pg.set_input_files('[data-testid="file-input"]', [f"{M}/{f}" for f in files]); await pg.wait_for_function("Object.values(window.__studio.editor.project.assets).length>=%d" % len(files), timeout=60000)
    return ctx, pg, errs
# the preview, read back: a frame of the timeline at t, as rgba of the preview canvas
GRAB = """async(t)=>{const s=window.__studio;const pl=s.player;pl.seek?pl.seek(t):pl.clock.t=t;await new Promise(r=>setTimeout(r,700));pl.redraw&&pl.redraw();await new Promise(r=>setTimeout(r,500));
 const cv=document.querySelector('[data-testid=preview]');const o=document.createElement('canvas');o.width=cv.width;o.height=cv.height;const g=o.getContext('2d');g.drawImage(cv,0,0);return {w:o.width,h:o.height,d:Array.from(g.getImageData(0,0,o.width,o.height).data)}}"""
def arr(r): return np.array(r["d"], dtype=np.float32).reshape(r["h"], r["w"], 4)[..., :3] / 255.0

async def keyer(b):
    ctx, pg, errs = await page(b, 1440, "en", ["green.webm"]); E = pg.evaluate
    await E("()=>{const s=window.__studio,p=s.editor.project,a=Object.values(p.assets)[0];s.actions.addAsset(a,0);s.editor.run('bg',q=>{q.background='#ff0000'});const c=s.editor.project.tracks.flatMap(t=>t.clips)[0];s.editor.select([c.id])}")
    await pg.wait_for_timeout(1500)
    async def metrics(label):
        f = arr(await E(GRAB, 1.0)); h, w = f.shape[:2]
        # the clip is fitted in the frame: measure in the clip's own picture area (16:9 inside the project frame)
        r, g, bl = f[..., 0], f[..., 1], f[..., 2]
        red = (r > 0.8) & (g < 0.25) & (bl < 0.25); greenish = (g - np.maximum(r, bl)) > 0.08
        X0, X1 = int(w * 0.04), int(w * 0.2)   # left of the person: screen
        bgz = (slice(int(h * 0.2), int(h * 0.6)), slice(X0, X1)); cx = w // 2
        person = (slice(int(h * 0.55), int(h * 0.95)), slice(cx - int(w * 0.1), cx + int(w * 0.14)))
        out = {"bgClear": float(red[bgz].mean()), "bgGreen": float(greenish[bgz].mean()), "personSolid": float(((r - np.maximum(g, bl)) < 0.12)[person].mean()), "greenAll": float((greenish & ~red).mean())}
        np.save(f"{OUT}/key_{label}.npy", f); Image.fromarray((f * 255).astype(np.uint8)).save(f"{OUT}/key_{label}.png"); return out
    # old key (as saved before v325)
    await E("()=>{const s=window.__studio,c=s.editor.project.tracks.flatMap(t=>t.clips)[0];s.editor.run('k',q=>{const f=q.tracks.flatMap(t=>t.clips).find(x=>x.id===c.id);f.effects.unshift({id:'k1',type:'key',enabled:true,params:{color:'#1ab345',sim:0.12,soft:0.1,spill:0.6,amount:1}})})}")
    old = await metrics("old"); print("  old key:", old)
    # the new keyer, as the Key button sets it (colour found and tuned on the clip)
    await E("async()=>{const s=window.__studio,[Bk]=await s.v325();const c=s.editor.project.tracks.flatMap(t=>t.clips)[0];s.editor.run('k',q=>{const f=q.tracks.flatMap(t=>t.clips).find(x=>x.id===c.id);f.effects=f.effects.filter(e=>e.type!=='key')});await Bk.keyClip((k)=>k,s.editor.project.tracks.flatMap(t=>t.clips)[0])}")
    k = await E("()=>{const c=window.__studio.editor.project.tracks.flatMap(t=>t.clips)[0];return c.effects.find(e=>e.type==='key').params}")
    chk("the Key button sets the new keyer, tuned to the screen", k.get("algo") == "diff" and 0.02 < k["sim"] < 0.31, k)
    new = await metrics("new"); print("  new key:", new)
    chk("new keyer: the screen is fully clear (≥ 97 %)", new["bgClear"] >= 0.97, new)
    chk("new keyer: the person stays solid (≥ 98 %), dark jacket included", new["personSolid"] >= 0.98, new)
    chk("the old key left the jacket and shirt see-through (what the owner saw) — the new one doesn't", old["personSolid"] < 0.5 < new["personSolid"], {"old": old, "new": new})
    chk("new keyer: less green left in the picture than the old key", new["greenAll"] < old["greenAll"] * 0.6 + 1e-4, {"old": old, "new": new})
    # the matte view (preview only): black and white
    await E("()=>{const s=window.__studio,c=s.editor.project.tracks.flatMap(t=>t.clips)[0];s.editor.run('show',q=>{const f=q.tracks.flatMap(t=>t.clips).find(x=>x.id===c.id);f.effects.find(e=>e.type==='key').params.show=true})}")
    f = arr(await E(GRAB, 1.0)); sat = np.abs(f[..., 0] - f[..., 1]) + np.abs(f[..., 1] - f[..., 2]); h, w = f.shape[:2]
    chk("Show the matte draws the matte in black and white", float((sat[int(h*0.2):int(h*0.8), int(w*0.1):int(w*0.9)] < 0.06).mean()) > 0.97, float((sat < 0.06).mean()))
    Image.fromarray((f * 255).astype(np.uint8)).save(f"{OUT}/key_matte.png")
    # the panel shows the new sliders
    await E("()=>window.__studio.ui.set({rail:'stock',panelOpen:true,sub:{...window.__studio.ui.get().sub,stock:'background'}})"); await pg.wait_for_timeout(800)
    have = await E("()=>['bk-choke','bk-edge','bk-clipb','bk-clipw','bk-show'].filter(t=>document.querySelector('[data-testid='+t+']'))")
    chk("the key panel has shrink / soften edge, clip black / white and the matte view", len(have) == 5, have)
    await pg.screenshot(path=f"{OUT}/key_panel.png")
    chk("no page errors (keyer)", not errs, errs); await ctx.close()

async def deblur(b):
    ctx, pg, errs = await page(b, 1440, "ar", ["soft.png"]); E = pg.evaluate
    await E("()=>{const s=window.__studio,a=Object.values(s.editor.project.assets)[0];s.actions.addAsset(a,0);const c=s.editor.project.tracks.flatMap(t=>t.clips)[0];s.editor.select([c.id])}"); await pg.wait_for_timeout(1200)
    def sharp(f):
        gy = f.mean(-1); lap = gy[1:-1, 1:-1] * 4 - gy[:-2, 1:-1] - gy[2:, 1:-1] - gy[1:-1, :-2] - gy[1:-1, 2:]; return float(lap.var())
    s0 = sharp(arr(await E(GRAB, 0.5)))
    await E("()=>window.__studio.ui.set({rail:'stock',panelOpen:true,sub:{...window.__studio.ui.get().sub,stock:'aitools'}})"); await pg.wait_for_timeout(600)
    await pg.click('[data-testid="db-strong"]'); await pg.wait_for_timeout(500)
    f1 = arr(await E(GRAB, 0.5)); s1 = sharp(f1); Image.fromarray((f1 * 255).astype(np.uint8)).save(f"{OUT}/deblur_after.png")
    # halos: the brightest pixel shouldn't go far above the original's brightest
    chk("Remove blur (strong) brings back detail (×1.8 or more)", s1 > s0 * 1.8, {"before": s0, "after": s1})
    await pg.click('[data-testid="db-compare"]'); await pg.wait_for_timeout(300); s2 = sharp(arr(await E(GRAB, 0.5)))
    chk("Show before turns it off for comparing", abs(s2 - s0) < s0 * 0.15, {"before": s0, "compare": s2})
    hub = await E("()=>!!document.querySelector('[data-testid=deblur]')")
    chk("the Remove blur card is in AI tools (Arabic)", hub)
    await pg.screenshot(path=f"{OUT}/deblur_panel_ar.png")
    chk("no page errors (deblur)", not errs, errs); await ctx.close()

async def hand(b):
    ctx, pg, errs = await page(b, 1440, "en", ["plain.webm", "white.png"]); E = pg.evaluate
    ok = await E("async()=>{const s=window.__studio,[,H]=await s.v325();const L=await H.handFinder();const c=new OffscreenCanvas(256,144);c.getContext('2d').fillRect(0,0,256,144);const r=L.detectForVideo(c,1000);return {hands:(r.landmarks||[]).length}}")
    chk("the hand finder loads from our server and runs on the device", ok == {"hands": 0}, ok)
    # a hand path (as the tracker writes it): left → right, turning 0 → 90°, growing ×1.5
    await E("""()=>{const s=window.__studio,p=s.editor.project,as=Object.values(p.assets);const v=as.find(a=>a.kind==='video'),im=as.find(a=>a.kind==='image');s.actions.addAsset(v,0);
      const host=s.editor.project.tracks.flatMap(t=>t.clips)[0];const pts=[],rs=[];for(let i=0;i<=30;i++){const t=i/10;pts.push([t,0.25+0.5*t/3,0.5]);rs.push([90*t/3,0.1*(1+0.5*t/3)])}
      s.editor.run('hand',q=>{const f=q.tracks.flatMap(t=>t.clips).find(x=>x.id===host.id);f.track={box:[0.2,0.4,0.1,0.2],kind:'hand',point:'palm',lock:0,pts,rs}});
      s.editor.run('ov',q=>{const tr=s.core.addTrack(q,'video');const c=JSON.parse(JSON.stringify(q.tracks.flatMap(t=>t.clips).find(x=>x.id===host.id)));c.id='ov1';c.asset=im.id;c.start=0;c.dur=3;c.track=null;c.transform.scale=0.2;tr.clips.push(c)})}""")
    await E("async()=>{const s=window.__studio,[, ,P]=await s.v325();const h=s.editor.project.tracks.flatMap(t=>t.clips).find(c=>c.track);P.attachTo(h.id,'ov1',true)}")
    fl = await E("()=>{const c=window.__studio.editor.project.tracks.flatMap(t=>t.clips).find(x=>x.id==='ov1');return {f:c.follow,x:c.transform.x,y:c.transform.y}}")
    chk("Attach: the clip follows the hand (move, turn, size) and starts on it", fl["f"] and fl["f"].get("rot") and fl["f"].get("size") and fl["x"] < -0.15, fl)
    def blob(f):
        wm = (f.min(-1) > 0.85); ys, xs = np.nonzero(wm); return (float(xs.mean() / f.shape[1]), float(len(xs)), float(xs.max() - xs.min()), float(ys.max() - ys.min())) if len(xs) else None
    a0 = blob(arr(await E(GRAB, 0.05))); a1 = blob(arr(await E(GRAB, 1.5))); a2 = blob(arr(await E(GRAB, 2.95)))
    print("  white square at 0 / 1.5 / 3 s:", a0, a1, a2)
    chk("the attached picture moves right with the hand", a0 and a2 and a2[0] - a0[0] > 0.25, [a0, a2])
    chk("…turns with it (45° at 1.5 s: wider bounding box)", a0 and a1 and a1[2] / a0[2] > 1.25 * (a1[1] / a0[1]) ** 0.5 * 0.9, [a0, a1])
    chk("…and grows with it (×1.5 area ≈ ×2.25 at the end)", a0 and a2 and 1.8 < a2[1] / a0[1] < 2.7, [a0, a2])
    # the tracking panel: area / hand, which point, attach list
    await E("()=>{const s=window.__studio,h=s.editor.project.tracks.flatMap(t=>t.clips).find(c=>c.track);s.editor.select([h.id]);s.ui.set({inspector:'video'})}"); await pg.wait_for_timeout(600)
    await E("()=>{const d=document.querySelector('[data-testid=tracking]');if(d){d.scrollIntoView();const s=d.closest('details');if(s)s.open=true}}"); await pg.wait_for_timeout(300)
    have = await E("()=>['hand-track','hand-pick','riders','attach-ov1'].filter(t=>document.querySelector('[data-testid='+t+']'))")
    chk("the Tracking section offers hand tracking and attaching", len(have) == 4, have)
    await pg.screenshot(path=f"{OUT}/hand_panel.png")
    chk("no page errors (hand)", not errs, errs); await ctx.close()

IDS = ["pm-morph", "pm-kinetic", "pm-phone", "pm-race", "pm-flow", "pm-particles", "pm-photos", "pm-code"]
async def drawings(b):
    ctx, pg, errs = await page(b, 1440, "en"); E = pg.evaluate
    r = await E("""(ids)=>{const s=window.__studio.motion,out={};for(const lang of ['en','ar'])for(const [W,H] of [[640,360],[360,640]])for(const id of ids){const t=s.templateOf(id),p=s.defaultsOf(t,lang);
      const sh=(tt)=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');let ok=true;try{s.drawTemplate(x,id,p,tt,t.dur,W,H)}catch(e){ok=String(e)}return [ok,x.getImageData(0,0,W,H).data]};
      const [a,da]=sh(t.dur*0.3),[b2,db]=sh(t.dur*0.65);let diff=0;for(let i=0;i<da.length;i+=4*37)diff+=Math.abs(da[i]-db[i])+Math.abs(da[i+1]-db[i+1]);out[id+'|'+lang+'|'+W]={ok:a===true&&b2===true,err:a!==true?a:b2,diff}}return out}""", IDS)
    bad = {k: v for k, v in r.items() if not v["ok"] or v["diff"] < 200}
    chk("8 motion design pieces draw in EN / AR, wide and tall, and move", len(r) == 32 and not bad, bad)
    # a contact sheet for the eye: each piece at four moments, English wide and Arabic tall
    await E("""(ids)=>{const s=window.__studio.motion;const d=document.createElement('div');d.id='sheet';d.style.cssText='position:fixed;inset:0;z-index:99999;background:#222;display:grid;grid-template-columns:repeat(6,1fr);gap:4px;padding:4px;overflow:auto';
      for(const id of ids){const t=s.templateOf(id);for(const [lang,W,H,k] of [['en',320,180,0.2],['en',320,180,0.45],['en',320,180,0.7],['en',320,180,0.92],['ar',180,320,0.35],['ar',180,320,0.75]]){const c=document.createElement('canvas');c.width=W;c.height=H;c.style.width='100%';s.drawTemplate(c.getContext('2d'),id,s.defaultsOf(t,lang),t.dur*k,t.dur,W,H);d.appendChild(c)}}document.body.appendChild(d)}""", IDS)
    await pg.wait_for_timeout(400); await pg.screenshot(path=f"{OUT}/design_sheet.png", full_page=True)
    await E("()=>document.getElementById('sheet').remove()")
    await E("()=>window.__studio.ui.set({rail:'titles',panelOpen:true})"); await pg.wait_for_timeout(600)
    n = await E("()=>document.querySelectorAll('[data-testid^=mg-pm-]').length")
    if not n:
        await E("()=>{const b=[...document.querySelectorAll('button')].find(x=>/motion|موشن|رسوم متحركة/i.test(x.textContent)&&x.closest('.e-sub,.chips,[role=tablist]'));b&&b.click()}"); await pg.wait_for_timeout(700)
        n = await E("()=>document.querySelectorAll('[data-testid^=mg-pm-]').length")
    ideas = await E("()=>document.querySelectorAll('[data-testid^=idea-]').length")
    chk("the Motion design group (8 tiles) and the ideas (9) are in the gallery", n == 8 and ideas == 9, [n, ideas])
    await pg.screenshot(path=f"{OUT}/gallery.png")
    chk("no page errors (drawings)", not errs, errs); await ctx.close()

WANT = {"morph": ["pm-morph"], "kinetic": ["pm-kinetic"], "phone": ["pm-phone"], "race": ["pm-race"], "flow": ["pm-flow"], "particles": ["pm-particles"], "photos": ["pm-photos"], "code": ["pm-code"], "reel": ["pm-kinetic", "pm-morph", "pm-particles"]}
async def ideas(b, w, lang):
    for k, want in WANT.items():
        ctx, pg, errs = await page(b, w, lang); E = pg.evaluate
        await E("()=>window.__studio.ui.set({rail:'titles',panelOpen:true})"); await pg.wait_for_timeout(500)
        if not await E("()=>!!document.querySelector('[data-testid=idea-%s]')" % k):
            await E("()=>{const b=[...document.querySelectorAll('button')].find(x=>/motion|موشن|رسوم متحركة/i.test(x.textContent)&&x.closest('.e-sub,.chips,[role=tablist]'));b&&b.click()}"); await pg.wait_for_timeout(600)
        await E("()=>document.querySelector('[data-testid=idea-%s]').click()" % k); await pg.wait_for_timeout(900)
        cards = await E("()=>[...document.querySelectorAll('.mate .mcard span')].map(x=>x.textContent)")
        if cards:
            await E("()=>(document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]')).click()")
            await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return c.length&&c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(300)
        tl = await E("()=>window.__studio.editor.project.tracks.flatMap(t=>t.clips.map(c=>c.motion?[c.motion.tpl,c.motion.props]:null)).filter(Boolean)")
        got = [x[0] for x in tl]
        chk(f"idea «{k}» ({lang}) → {', '.join(want)}", all(wn in got for wn in want) and len(cards) <= len(want) + 1, {"cards": cards, "made": got, "props": [x[1] for x in tl][:2]})
        if errs: chk(f"no page errors (idea {k})", False, errs)
        await ctx.close()

async def main():
    try:
        for _ in range(60):
            try:
                import urllib.request; urllib.request.urlopen(B + "/v1/health", timeout=1); break
            except Exception: time.sleep(0.5)
        async with async_playwright() as p:
            b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
            for f in (keyer, deblur, hand, drawings):
                try: await f(b)
                except Exception as e: chk(f.__name__ + " ran", False, str(e)[:500])
            for w, lang in ((1440, "en"), (390, "ar")):
                try: await ideas(b, w, lang)
                except Exception as e: chk("ideas ran " + lang, False, str(e)[:500])
            await b.close()
    finally:
        srv.terminate()
    print("PASS" if not fails else "FAIL: " + ", ".join(fails)); raise SystemExit(1 if fails else 0)
asyncio.run(main())
