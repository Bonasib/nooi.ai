# v360b: editable text behind a moving subject (Titles → Behind subject), on generated footage:
#  a textured wall the camera pans across (3 px a frame), old lettering burnt in on the screen (with a shadow), a red "person"
#  walking in front; a grey matte of the person; a wrong matte (12 fps, 1 s). Checked:
#  · the old lettering is painted on the preview and filled from neighbouring frames (nothing guessed here — the pan shows all of it)
#  · the matte is checked (rate / length) before it is used; the composite is made in order original · plate · title · foreground · matte
#  · in the preview the person's pixels are the source's, the old letters are gone, the new title is behind the person and continuous
#    under it (Title only), and every view mode shows what it says (original, clean plate, alpha, title, difference)
#  · trims and speed move all its members (one undo step); editing the words keeps it; save + reload keeps it editable
#  · reveal per letter in frames; corner pin; the surface tracked both ways and the title bound to it
#  · the export (decoded) has the same composite; Arabic on a phone
import asyncio, base64, json, os, subprocess, sys, tempfile
import numpy as np
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8361; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v360b-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
W, H, N, FPS, PAN = 320, 180, 48, 24, 3
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
def wall(k):
    x = xx + PAN * k
    v = 120 + 50 * np.sin(x * 0.21) * np.cos(yy * 0.17) + 35 * np.sin((x * 0.6 + yy) * 0.05) + 20 * np.cos(x * 0.043)
    return np.stack([v * 0.9, v * 0.8, v * 0.62], -1)
OLD = (26, 16, 162, 70)   # x0 y0 x1 y1 of the old lettering and its shadow (screen-fixed, like a burnt-in title)
def letters(img):
    for i in range(5):   # five block "letters" with a dark offset shadow
        x0 = 32 + i * 25; img[24:62, x0 + 3:x0 + 19] = (35, 22, 16); img[20:58, x0:x0 + 16] = (110, 60, 32)
def person(k):
    cx = 80 + 160 * k / (N - 1); return ((xx - cx) ** 2 + (yy - 112) ** 2) <= 30 ** 2, cx
def enc(path, frames, fps=FPS, gray=False):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(fps), "-i", "-", "-c:v", "libvpx-vp9", "-crf", "8", "-b:v", "0", "-deadline", "realtime", "-cpu-used", "8", "-g", "1", "-pix_fmt", "yuv420p", path], stdin=subprocess.PIPE)
    for f in frames: p.stdin.write(np.clip(f, 0, 255).astype(np.uint8).tobytes())
    p.stdin.close(); p.wait(); assert p.returncode == 0
src, truth, matte = [], [], []
for k in range(N):
    w = wall(k); t = w.copy(); letters(w); m, cx = person(k); w[m] = (220, 40, 40); t[m] = (220, 40, 40)
    src.append(w); truth.append(t); matte.append(np.repeat((m * 255.0)[..., None], 3, -1))
enc(D + "/Circe.webm", src); enc(D + "/Circe-Person-Matte.webm", matte); enc(D + "/Short-Matte.webm", matte[:12], fps=12)
np.save(D + "/truth.npy", np.stack(truth).astype(np.uint8))
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="w" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
# the preview as an H×W×3 array (read through WebGL, rows bottom → top)
SHOT = "()=>{const c=document.querySelector('[data-testid=preview]'),g=c.getContext('webgl2'),w=c.width,h=c.height,d=new Uint8Array(w*h*4);g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,d);let s='';for(let i=0;i<d.length;i+=32768)s+=String.fromCharCode(...d.subarray(i,i+32768));return {w,h,b:btoa(s)}}"
async def shot(pg, t):
    await pg.evaluate("(t)=>{window.__studio.player.seek(t);window.__studio.player.redraw()}", t); await pg.wait_for_timeout(450)
    await pg.evaluate("()=>window.__studio.player.redraw()"); await pg.wait_for_timeout(150)
    r = await pg.evaluate(SHOT); a = np.frombuffer(base64.b64decode(r["b"]), np.uint8).reshape(r["h"], r["w"], 4)[::-1, :, :3]
    # to the fixture's own size (the preview may be bigger)
    ys = (np.arange(H) * r["h"] / H).astype(int); xs = (np.arange(W) * r["w"] / W).astype(int); return a[ys][:, xs].astype(np.int32)
def disc(k, r=24):
    cx = 80 + 160 * k / (N - 1); return ((xx - cx) ** 2 + (yy - 112) ** 2) <= r ** 2
BAND = (yy >= 76) & (yy <= 104)
def bright(img): return (img.min(-1) > 200)
async def view(pg, v):
    await pg.evaluate("(v)=>{const S=window.__studio;S.x360.VIEW.mode=v;S.x360.VIEW.comp=(S.editor.project.comps360||[])[0]?.id||null;S.player.redraw()}", v)

async def main():
    truthA = np.load(D + "/truth.npy").astype(np.int32)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
        pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        await pg.add_init_script("window.__studio219=true")
        await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
        await E("()=>{const S=window.__studio;S.ui.set({lang:'en'});S.actions.run('f',q=>{q.fps=24;q.export.fps=24;q.width=320;q.height=180})}")
        await pg.set_input_files('[data-testid="file-input"]', [D + "/Circe.webm"])
        await pg.wait_for_function("Object.values(" + P + ".assets).some(a=>a.frames)", timeout=60000)
        await E("()=>{const S=window.__studio,a=Object.values(S.editor.project.assets)[0];const c=S.actions.addAsset(a,0);S.editor.select([c.id])}"); await pg.wait_for_timeout(300)
        await E("()=>window.__studio.ui.set({rail:'titles',panelOpen:true,sub:{...window.__studio.ui.get().sub,titles:'behind'}})"); await pg.wait_for_selector('[data-testid="behind"]')
        s1 = await E("()=>document.querySelector('.bhsteps li')?.textContent||''")
        chk("Titles → Behind subject: the shot is named with its frames", "Circe" in s1 and "48" in s1, s1)
        # 1) paint the old lettering (a box over it and its shadow) on the preview, then make the clean plate
        await pg.click('[data-testid="bh-paint-old"]'); await pg.wait_for_selector('[data-testid="bh-overlay"]')
        ov = await E("()=>{const r=document.querySelector('[data-testid=bh-overlay]').getBoundingClientRect();return [r.left,r.top,r.width,r.height]}")
        X = lambda x: ov[0] + ov[2] * x / W; Y = lambda y: ov[1] + ov[3] * y / H
        await pg.mouse.move(X(OLD[0]), Y(OLD[1])); await pg.mouse.down(); await pg.mouse.move(X(OLD[2]), Y(OLD[3]), steps=6); await pg.mouse.up()
        n = await E("()=>window.__studio.x360.bh.get().old.keys.reduce((n,k)=>n+k.shapes.length,0)")
        chk("the old lettering is painted on the preview (a box)", n == 1, n)
        await pg.click('[data-testid="bh-done"]')
        await pg.click('[data-testid="bh-plate"]'); await pg.wait_for_selector('[data-testid="bh-stats"]', timeout=120000)
        st = await E("()=>window.__studio.x360.bh.get().stats")
        chk("the clean plate is filled from neighbouring frames (the pan shows what was behind; < 3 % guessed)", st and st["filled"] > 0 and st["guessed"] / max(1, st["filled"] + st["guessed"]) < 0.03, st)
        # 2) the matte: a wrong one is refused with its reasons, the right one passes
        await E("()=>window.__studio.x360.bh.set({sub:'import'})"); await pg.wait_for_selector('[data-testid="bh-matte"]', state="attached")
        await pg.set_input_files('[data-testid="bh-matte"]', D + "/Short-Matte.webm"); await pg.wait_for_selector('[data-testid="bh-checks"]', timeout=60000); await pg.wait_for_timeout(400)
        c1 = await E("()=>window.__studio.x360.bh.get().checks")
        chk("a matte of another rate and shorter than the shot is flagged (rate, length)", c1 and "rate" in c1 and "length" in c1, c1)
        await pg.set_input_files('[data-testid="bh-matte"]', D + "/Circe-Person-Matte.webm"); await pg.wait_for_function("(()=>{const c=window.__studio.x360.bh.get().checks;return c&&c.length===0})()", timeout=60000)
        chk("the matching matte passes (rate, length, start) and isn't inverted", await E("()=>{const s=window.__studio.x360.bh.get();return s.checks.length===0&&!s.invert}"))
        chk("the matte files sit in the mattes bin, never appended", await E("()=>Object.values(" + P + ".assets).filter(a=>a.bin==='matte').length>=1"))
        await pg.fill('[data-testid="bh-words"]', "ORBIT")
        await pg.click('[data-testid="bh-create"]'); await pg.wait_for_function("(" + P + ".comps360||[]).length===1", timeout=60000); await pg.wait_for_timeout(500)
        order = await E("""()=>{const p=window.__studio.editor.project,c=p.comps360[0];const ti=id=>p.tracks.findIndex(t=>t.clips.some(x=>x.id===id));
          return {base:ti(c.base),plate:ti(c.plate),title:ti(c.title),fg:ti(c.fg),matte:ti(c.matte),name:c.name}}""")
        chk("one named composite, in order bottom → top: original · clean plate · title · foreground · matte", order["base"] > order["plate"] > order["title"] > order["fg"] > order["matte"] >= 0 and "ORBIT" in order["name"], order)
        # 3) the preview at frame 24: person's pixels protected, the old letters gone, the title behind the person
        k = 24; img = await shot(pg, k / FPS); srcK = np.array(src[k], np.int32); tr = truthA[k]
        pin = disc(k); d_person = np.abs(img[pin] - srcK[pin]).mean()
        chk("the person's pixels are the source's (protected, mean difference < 8)", d_person < 8, round(float(d_person), 2))
        old = np.zeros((H, W), bool); old[22:56, 34:150] = True
        d_old_truth, d_old_src = np.abs(img[old] - tr[old]).mean(), np.abs(img[old] - srcK[old]).mean()
        chk("no original letters remain where they were (close to the wall, far from the old letters)", d_old_truth < 14 and d_old_src > 30, [round(float(d_old_truth), 1), round(float(d_old_src), 1)])
        titled = bright(img) & BAND & ~disc(k, 34)
        chk("the new title is there beside the person", titled.sum() > 60, int(titled.sum()))
        behind = bright(img) & BAND & disc(k, 26)
        chk("the person covers the title (no title pixels on the person)", behind.sum() < 6, int(behind.sum()))
        await view(pg, "title"); t_only = await shot(pg, k / FPS)
        under = bright(t_only) & BAND & disc(k, 26)
        chk("Title only: the glyphs are continuous under the person", under.sum() > 20, int(under.sum()))
        await view(pg, "orig"); o = await shot(pg, k / FPS); chk("Original: the old letters show", np.abs(o[old] - srcK[old]).mean() < 10, round(float(np.abs(o[old] - srcK[old]).mean()), 1))
        await view(pg, "plate"); pl = await shot(pg, k / FPS); chk("Clean plate: the wall without the letters", np.abs(pl[old] - tr[old]).mean() < 14, round(float(np.abs(pl[old] - tr[old]).mean()), 1))
        await view(pg, "alpha"); al = await shot(pg, k / FPS); chk("Alpha: the person white on black", al[disc(k, 22)].mean() > 200 and al[~disc(k, 36)].mean() < 30, [float(al[disc(k, 22)].mean()), float(al[~disc(k, 36)].mean())])
        await view(pg, "diff"); df = await shot(pg, k / FPS); chk("Difference: nothing on the person, the removed letters show", df[disc(k, 22)].mean() < 12 and df[old].mean() > 25, [float(df[disc(k, 22)].mean()), float(df[old].mean())])
        await view(pg, "comp")
        # 4) linked timing (one undo step), editable words, reveal, perspective
        lk = await E("""()=>{const S=window.__studio,c=S.editor.project.comps360[0],C=S.core;S.actions.run('trim',p=>{for(const t of p.tracks)for(const x of t.clips)if(x.id===c.base){x.dur=1.5;x.speed=1}});
          const p=S.editor.project;const d=id=>p.tracks.flatMap(t=>t.clips).find(x=>x.id===id).dur;const r=[c.base,c.plate,c.title,c.fg,c.matte].map(d);S.actions.undo();const p2=S.editor.project;
          const d2=id=>p2.tracks.flatMap(t=>t.clips).find(x=>x.id===id).dur;return [r,[c.base,c.plate,c.title,c.fg,c.matte].map(d2)]}""")
        chk("a trim of the original trims every member; one undo puts them all back", all(abs(x - 1.5) < 1e-9 for x in lk[0]) and all(abs(x - 2) < 1e-6 for x in lk[1]), lk)
        await E("()=>{const S=window.__studio,c=S.editor.project.comps360[0];S.actions.run('words',p=>{for(const t of p.tracks)for(const x of t.clips)if(x.id===c.title)x.text='GOLD'})}")
        g = await shot(pg, k / FPS); chk("the title's words changed to GOLD and stay behind the person", (bright(g) & BAND & disc(k, 26)).sum() < 6 and (bright(g) & BAND & ~disc(k, 34)).sum() > 40)
        await E("()=>window.__studio.actions.undo()")
        await pg.wait_for_selector('[data-testid="reveal360"]', timeout=10000)
        await pg.click('[data-testid="rv-on"]'); await pg.wait_for_timeout(200)
        await E("()=>{const S=window.__studio,c=S.editor.project.comps360[0];S.actions.run('rv',p=>{for(const t of p.tracks)for(const x of t.clips)if(x.id===c.title)x.reveal360={...x.reveal360,unit:'char',start:2,per:4,ease:'linear',dir:'none'}})}")
        await view(pg, "title")
        cnt = []
        lit = lambda im: (im.min(-1) > 90) & BAND   # half-revealed letters count too
        for f in (0, 4, 12, 30):
            im = await shot(pg, f / FPS); cnt.append(int(lit(im).sum()))
        chk("reveal per letter in frames: nothing at frame 0, part at 4 and 12, all at 30", cnt[0] < 5 and 0 < cnt[1] < cnt[2] < cnt[3], cnt)
        await E("()=>{const S=window.__studio,c=S.editor.project.comps360[0];S.actions.run('rv',p=>{for(const t of p.tracks)for(const x of t.clips)if(x.id===c.title)x.reveal360={...x.reveal360,keys:{0:20}}})}")
        im = await shot(pg, 12 / FPS); cnt8 = int(lit(im).sum())
        chk("a unit's own key wins (the first letter waits for frame 20)", cnt8 < cnt[2], [cnt8, cnt[2]])
        await E("()=>{const S=window.__studio,c=S.editor.project.comps360[0];S.actions.run('rv',p=>{for(const t of p.tracks)for(const x of t.clips)if(x.id===c.title)delete x.reveal360})}")
        # perspective: drag corner 1 (top-right) down; the title's right side gets lower than its left
        await pg.click('[data-testid="pin-on"]'); await pg.wait_for_timeout(200)
        await E("()=>window.__studio.x360.bh.set({mode:'pin',title:window.__studio.editor.project.comps360[0].title})"); await pg.wait_for_selector('[data-testid="pin-1"]')
        hb = await E("()=>{const r=document.querySelector('[data-testid=pin-1]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}")
        await pg.mouse.move(hb[0], hb[1]); await pg.mouse.down(); await pg.mouse.move(hb[0], hb[1] + ov[3] * 0.25, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(200)
        q = await E("()=>{const S=window.__studio,c=S.editor.project.comps360[0];return S.editor.project.tracks.flatMap(t=>t.clips).find(x=>x.id===c.title).pin360.q}")
        im = await shot(pg, 30 / FPS); ys, xs = np.nonzero(bright(im) & (yy > 40) & (yy < 175))
        left_y = ys[xs < np.percentile(xs, 25)].mean() if len(xs) else 0; right_y = ys[xs > np.percentile(xs, 75)].mean() if len(xs) else 0
        chk("perspective: the dragged corner moved and the title leans (its right side lower)", q[1][1] > 0.2 and right_y > left_y + 1.5, [q[1], round(float(left_y), 1), round(float(right_y), 1)])
        await E("()=>{window.__studio.x360.bh.set({mode:null});window.__studio.actions.undo()}"); await view(pg, "comp")
        # the surface tracked both ways from the middle: four taps on the wall; the title is bound; at the end it has slid with the wall
        await E("(t)=>{window.__studio.player.seek(t);window.__studio.x360.bh.set({mode:'plane',title:window.__studio.editor.project.comps360[0].title,base:window.__studio.editor.project.comps360[0].base,pts:[]})}", 1.0)
        await pg.wait_for_selector('[data-testid="bh-overlay"]')
        for (x, y) in ((100, 152), (220, 152), (220, 166), (100, 166)): await pg.mouse.click(X(x), Y(y)); await pg.wait_for_timeout(80)   # on the wall, below the person, inside the frame all along
        await pg.wait_for_function("(()=>{const p=window.__studio.editor.project;return p.tracks.flatMap(t=>t.clips).some(x=>x.plane360)})()", timeout=120000)
        mv = await E("""()=>{const S=window.__studio,p=S.editor.project,c=p.comps360[0],C=window.__studio.core;const x=p.tracks.flatMap(t=>t.clips).find(x=>x.id===c.title);
          const base=p.tracks.flatMap(t=>t.clips).find(y=>y.id===c.base);const pl=base.plane360;const a=pl.pts[0],z=pl.pts[pl.pts.length-1];return {pin:x.pin360,first:a.q[0],last:z.q[0],c:Math.min(...a.c),n:pl.pts.length}}""")
        slide = (mv["first"][0] - mv["last"][0]) * W
        chk("the surface is tracked both ways (the wall slides ~3 px a frame) and the title is bound to it", mv["pin"]["plane"] and abs(slide - PAN * (mv["n"] - 1) * (24 / 24)) < 0.25 * PAN * mv["n"], {"slide": round(slide, 1), "n": mv["n"], "pin": mv["pin"]})
        await E("()=>window.__studio.actions.undo()")
        # 5) save and reload: the composite and its editable title are still there
        await pg.wait_for_timeout(1500); await pg.reload(); await pg.wait_for_function("window.__studio&&" + P + "&&(" + P + ".comps360||[]).length===1", timeout=30000)
        rl = await E("()=>{const p=window.__studio.editor.project,c=p.comps360[0];const t=p.tracks.flatMap(t=>t.clips).find(x=>x.id===c.title);return t&&t.type==='text'&&t.text}")
        chk("after a reload the composite is there and the title is still words (ORBIT)", rl == "ORBIT", rl)
        # 6) the export has the same composite (decoded)
        r = await E("""async()=>{const S=window.__studio;const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:'webm',res:'720p',fps:24,quality:'high',width:320,height:180});
          const b=new Uint8Array(await r.blob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}""")
        open(D + "/out.webm", "wb").write(base64.b64decode(r))
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", D + "/out.webm", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
        fr = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3).astype(np.int32)
        e24 = fr[24]
        chk("export: 48 frames; the person protected, the old letters gone, the title beside the person", len(fr) == 48 and np.abs(e24[disc(24)] - srcK[disc(24)]).mean() < 14 and np.abs(e24[old] - tr[old]).mean() < 16 and (bright(e24) & BAND & ~disc(24, 34)).sum() > 40,
            [len(fr), float(np.abs(e24[disc(24)] - srcK[disc(24)]).mean()), float(np.abs(e24[old] - tr[old]).mean()), int((bright(e24) & BAND & ~disc(24, 34)).sum())])
        flick = [int((bright(fr[i]) & BAND & disc(i, 26)).sum()) for i in range(0, 48, 4)]
        chk("no frame shows the title on the person (no flicker through the matte)", max(flick) < 8, flick)
        chk("no page errors", not errs, errs[:3])
        await ctx.close()
        # Arabic on a phone: the panel reads and fits
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, has_touch=True); pg = await ctx.new_page(); E = pg.evaluate; errs2 = []; pg.on("pageerror", lambda e: errs2.append(str(e)[:300]))
        await pg.add_init_script("window.__studio219=true"); await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
        await E("()=>window.__studio.ui.set({lang:'ar',rail:'titles',panelOpen:true,sub:{...window.__studio.ui.get().sub,titles:'behind'}})"); await pg.wait_for_selector('[data-testid="behind"]')
        ar = await E("()=>{const b=document.querySelector('[data-testid=behind]');return {txt:b.textContent.slice(0,200),over:document.documentElement.scrollWidth>innerWidth+1,dir:document.documentElement.dir}}")
        chk("Arabic phone: the panel is in Arabic, right to left, nothing wider than the screen", "تركيب" in ar["txt"] and ar["dir"] == "rtl" and not ar["over"], ar)
        chk("no page errors (phone)", not errs2, errs2[:3])
        await b.close()
try:
    import time; time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("FAIL" if fails else "PASS", len(fails), fails)
sys.exit(1 if fails else 0)
