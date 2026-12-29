# v294: found by making the plan's trend videos in nooi Studio (live site, owner's Chrome) — a beat montage, a cinematic night walk:
# the beat finder (tempo + even beats), "Cut to the beat" one clip per beat, soft cuts that skip one-beat clips, reframe for every
# clip, keyframed colour / effect amounts / letter spacing, cinema bars that close the frame, mixed English + Arabic titles.
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8794; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v294-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
FF = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True, timeout=180, stdin=subprocess.DEVNULL)
M = D + "/in"; os.makedirs(M)
# a 128 BPM drum loop (kick on the beat, hats on the 8ths, a melody off the grid) — 24 s
P = 60 / 128
FF("-f", "lavfi", "-i", f"aevalsrc='0.8*sin(2*PI*55*t)*exp(-25*mod(t-0.2,{P}))*gte(t,0.2)+0.25*(random(0)*2-1)*exp(-90*mod(t-0.2-{P/2},{P}))*gte(t,{0.2+P/2})+0.2*sin(2*PI*(440+220*floor(mod(t*1.37,3)))*t)*exp(-6*mod(t*1.37,1))':s=44100:d=24", "-ac", "2", M + "/beat128.wav")
for i in range(14):   # 16:9 clips with a moving pattern and a big number (which clip is on screen)
    FF("-f", "lavfi", "-i", f"testsrc2=size=640x360:rate=30:duration=2", "-vf", f"drawtext=text='{i}':fontsize=200:fontcolor=white:x=(w-tw)/2:y=(h-th)/2:box=1:boxcolor=black", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "800k", f"{M}/c{i:02d}.webm")
FF("-f", "lavfi", "-i", "color=c=0xff3030:size=640x360:rate=30:duration=4", "-c:v", "libvpx-vp9", "-deadline", "realtime", M + "/red.webm")
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="f" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]))
    if not ok: fails.append(name)
P_ = "window.__studio.editor.project"
PIX = "()=>{const c=document.querySelector('[data-testid=preview]'),g=c.getContext('webgl2'),W=c.width,H=c.height,d=new Uint8Array(W*H*4);g.readPixels(0,0,W,H,g.RGBA,g.UNSIGNED_BYTE,d);let r=0,gg=0,b=0,n=0,dark=0;for(let i=0;i<d.length;i+=16){r+=d[i];gg+=d[i+1];b+=d[i+2];n++;if(d[i]+d[i+1]+d[i+2]<30)dark++}return {r:r/n,g:gg/n,b:b/n,dark:dark/n}}"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await (await b.new_context(viewport={"width": 1440, "height": 900})).new_page(); errs = []; E = pg.evaluate
        pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        await pg.add_init_script("window.__studio219=true")
        await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P_, timeout=30000)
        files = sorted(os.path.join(M, f) for f in os.listdir(M))
        await pg.set_input_files('[data-testid="file-input"]', files)
        await pg.wait_for_function("Object.keys(" + P_ + ".assets).length>=16 && Object.values(" + P_ + ".assets).every(a=>a.kind!=='video'||a.duration>1)", timeout=120000)
        # the montage: format 9:16, 14 clips one after another, the drum loop under them
        await E("""()=>{const S=window.__studio,A=S.actions;A.format('9:16');const p=S.editor.project,v1=p.tracks.filter(t=>t.kind==='video').slice(-1)[0].id,a1=p.tracks.find(t=>t.kind==='audio').id;
          const as=Object.values(p.assets);for(const a of as.filter(a=>/^c\\d/.test(a.name)).sort((x,y)=>x.name<y.name?-1:1))A.addAsset(a,undefined,v1);S.player.seek(0);A.addAsset(as.find(a=>a.name==='beat128'),0,a1);}""")
        await E("()=>window.__studio.ui.set({rail:'auto',panelOpen:true})"); await pg.wait_for_selector('[data-testid="auto-go-beat"]')
        await pg.click('[data-testid="auto-go-beat"]'); await pg.wait_for_selector('[data-testid="auto-done-beat"]', timeout=60000)
        r = await E("()=>{const p=" + P_ + ",v=p.tracks.filter(t=>t.kind==='video').flatMap(t=>t.clips).filter(c=>c.type==='media').sort((a,b)=>a.start-b.start);return {msg:document.querySelector('[data-testid=auto-done-beat]').textContent,beats:p.beats.slice(0,60),ends:v.map(c=>+(c.start+c.dur).toFixed(3)),durs:v.map(c=>+c.dur.toFixed(3))}}")
        g = [round(b2 - a2, 3) for a2, b2 in zip(r["beats"], r["beats"][1:])]
        chk("the beats are evenly spaced at 128 BPM (each gap within 5 % of 0.469 s)", g and max(abs(x - P) / P for x in g) < 0.05, {"gaps": g[:20]})
        chk("the result names the tempo (128 BPM)", "128" in r["msg"] or "127." in r["msg"], r["msg"])
        chk("one clip per beat: every clip is one beat long (not the 2 s it was)", all(abs(d - P) < 0.04 for d in r["durs"][1:]), r["durs"])
        nb = lambda t: min(abs(t - x) for x in r["beats"])
        chk("every cut is on a found beat (to the millisecond)", all(nb(e) < 0.0015 for e in r["ends"]), {"ends": r["ends"], "beats": r["beats"][:16]})
        # (v388, N11) what changed is listed; rejecting it brings the timeline back exactly; a locked track is left alone
        SNAP = "()=>JSON.stringify(" + P_ + ".tracks)"; done = await E(SNAP)
        rv = await E("()=>[...document.querySelectorAll('[data-testid=auto-review] li')].length"); chk("the tool lists what it changed", rv >= 13, rv)
        await pg.click('[data-testid="auto-reject"]'); await pg.wait_for_timeout(200); du = await E("()=>" + P_ + ".tracks.filter(t=>t.kind==='video').flatMap(t=>t.clips).map(c=>+c.dur.toFixed(2))"); chk("rejecting it puts every clip back", len(du) == 14 and all(d > 1.5 for d in du), du)
        await E("()=>window.__studio.editor.run('lock',p=>{for(const t of p.tracks)if(t.kind==='video')t.locked=true})"); before = await E(SNAP); await pg.click('[data-testid="auto-go-beat"]'); await pg.wait_for_selector('[data-testid="auto-done-beat"]', timeout=60000); chk("a locked track isn't touched", await E(SNAP) == before)
        await E("()=>window.__studio.editor.run('unlock',p=>{for(const t of p.tracks)delete t.locked})"); await pg.click('[data-testid="auto-go-beat"]'); await pg.wait_for_selector('[data-testid="auto-review"]', timeout=60000); await pg.click('[data-testid="auto-keep"]')
        # soft cuts: one-beat clips keep hard cuts
        await pg.click('[data-testid="auto-go-trans"]'); await pg.wait_for_selector('[data-testid="auto-done-trans"]', timeout=30000)
        tr = await E("()=>({n:" + P_ + ".transitions.length,msg:document.querySelector('[data-testid=auto-done-trans]').textContent})")
        chk("soft cuts leave one-beat clips as hard cuts (no dissolve eating the beat)", tr["n"] == 0 and "13" in tr["msg"], tr)
        # reframe (follow the person): every 16:9 clip fills the 9:16 frame, not only the first 12
        await pg.click('[data-testid="auto-go-reframe"]'); await pg.wait_for_selector('[data-testid="auto-done-reframe"]', timeout=180000)
        sc = await E("()=>" + P_ + ".tracks.flatMap(t=>t.clips).filter(c=>c.type==='media'&&" + P_ + ".assets[c.asset].kind==='video').map(c=>c.transform.scale)")
        chk("reframe fills all 14 clips (scale ≈ 3.16)", len(sc) == 14 and all(abs(s - 3.16) < 0.02 for s in sc), sc)
        # keyframed colour: the red clip goes from grey (saturation −1) to full colour (0) — preview pixels follow
        cid = await E("""()=>{const S=window.__studio,A=S.actions,p=S.editor.project;S.ui.set({panelOpen:false});const v2=p.tracks.filter(t=>t.kind==='video')[0].id;const c=A.addAsset(Object.values(p.assets).find(a=>a.name==='red'),30,v2);S.editor.select([c.id]);S.player.seek(30);return c.id}""")
        await E("()=>window.__studio.ui.set({inspector:'color'})"); await pg.wait_for_selector('[data-testid="kf-color-saturation"]')
        await E("()=>{const S=window.__studio;S.player.seek(30)}"); await pg.wait_for_timeout(300)
        await E("([id])=>{const S=window.__studio;S.editor.run('s',p=>{const c=p.tracks.flatMap(t=>t.clips).find(c=>c.id===id);c.color.saturation=-1});}", [cid])
        await pg.click('[data-testid="kf-color-saturation"]')
        await E("()=>window.__studio.player.seek(33.5)"); await pg.wait_for_timeout(300)
        await E("([id])=>{const S=window.__studio;S.actions.keyParam('color.saturation');S.editor.run('v',p=>{const c=p.tracks.flatMap(t=>t.clips).find(c=>c.id===id);const l=c.keyframes['color.saturation'];l[l.length-1].v=0});}", [cid])
        kf = await E("([id])=>" + P_ + ".tracks.flatMap(t=>t.clips).find(c=>c.id===id).keyframes['color.saturation']", [cid])
        chk("◆ by Saturation sets keyframes at the playhead", kf and len(kf) == 2 and abs(kf[0]["t"]) < 0.01 and abs(kf[1]["t"] - 3.5) < 0.01, kf)
        async def px(t):
            await E(f"()=>window.__studio.player.seek({t})"); await pg.wait_for_timeout(700); await E("()=>window.__studio.player.redraw()"); await pg.wait_for_timeout(250); return await E(PIX)
        a0, a1 = await px(30.05), await px(33.6)
        chk("grey at the first keyframe, red at the second (the colour comes back)", abs(a0["r"] - a0["g"]) < 25 and a1["r"] - a1["g"] > 45, {"start": a0, "end": a1})
        # cinema bars: keyframed 1 → 2 closes the frame (9:16 bars are 2.39:1 at 1)
        await E("([id])=>{const S=window.__studio;S.editor.select([id]);S.actions.applyEffect('letterbox');S.editor.run('lb',p=>{const c=p.tracks.flatMap(t=>t.clips).find(c=>c.id===id);const e=c.effects.find(e=>e.type==='letterbox');c.keyframes['fx.'+e.id]=[{t:0,v:1,ease:'linear'},{t:3.9,v:2,ease:'linear'}]})}", [cid])
        b1, b2 = await px(30.05), await px(33.95)
        chk("bars at 1 cover about 76 % of a 9:16 frame (2.39:1 picture)", 0.65 < b1["dark"] < 0.85, b1)
        chk("bars keyframed to 2 close the frame", b2["dark"] > 0.97, b2)
        chk("no page errors", not errs, errs)
        await b.close()
try:
    import time; time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("PASS" if not fails else f"FAIL {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
