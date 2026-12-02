# v319: what real footage (free Mixkit clips, uploaded on the live site) showed in the Johnny-Harris / Vox flow, fixed:
# the style asked first (paper, grain, warm, hand-held, connected pushes) now lands on the clips added later in the same sentence;
# a vertical video from wide footage fills the frame (no black bars) with the person kept in the picture; «اقطع الشخص» cuts the
# person out (no split at the playhead); "and the sound effects" alone is understood; a highlight never sits on the map's shot;
# the route map frames both places in a tall frame (also across the date line: Mexico → China); a label's tag stays inside the frame.
import asyncio, json, os, subprocess, tempfile, time
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8819; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v319-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
FF = ["ffmpeg", "-v", "error", "-y"]
# s0: the "subject" — a white square on grey that moves right (320 → 480 px in 2 s), first on the timeline · c1 green · c2 yellow · a song · a voice-over
subprocess.run(FF + ["-f", "lavfi", "-i", "color=c=0x505050:s=640x360:r=30:d=2", "-f", "lavfi", "-i", "color=c=white:s=70x70:r=30:d=2", "-filter_complex", "[0][1]overlay=x='285+t*80':y=145", "-c:v", "libvpx-vp9", "-b:v", "400k", f"{M}/a0.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(FF + ["-f", "lavfi", "-i", "color=c=green:s=640x360:r=30:d=2", "-c:v", "libvpx-vp9", "-b:v", "200k", f"{M}/c1.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(FF + ["-f", "lavfi", "-i", "color=c=yellow:s=640x360:r=30:d=2", "-c:v", "libvpx-vp9", "-b:v", "200k", f"{M}/c2.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(FF + ["-f", "lavfi", "-i", "aevalsrc=exp(-28*mod(t\\,0.5))*sin(2*PI*70*t):d=12:s=48000", "-c:a", "libopus", f"{M}/song.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(FF + ["-f", "lavfi", "-i", "aevalsrc=0.4*sin(2*PI*220*t)*(0.6+0.4*sin(2*PI*4*t)):d=4:s=48000", "-c:a", "libopus", f"{M}/voiceover.webm"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
DUMP = """()=>{const p=window.__studio.editor.project,A=p.assets;return {w:p.width,h:p.height,trans:p.transitions.map(x=>x.type),
  tr:p.tracks.map(t=>({k:t.kind,clips:t.clips.map(c=>({id:c.id,ty:c.type,s:+c.start.toFixed(2),d:+c.dur.toFixed(2),n:c.type==='media'?(A[c.asset]?.name||''):c.text,m:c.motion?c.motion.tpl:null,pr:c.motion?c.motion.props:null,
  x:c.transform&&c.transform.x,y:c.transform&&c.transform.y,sc:c.transform&&c.transform.scale,fh:!!(c.transform&&c.transform.flipH),ch:c.choppy||0,rev:!!c.reverse,sp:c.speed,fz:c.freeze,fo:c.fadeOut||0,
  fx:(c.effects||[]).map(e=>e.type),col:c.color||null,kf:Object.keys(c.keyframes||{}).filter(k=>(c.keyframes[k]||[]).length),ai:c.animIn&&c.animIn.type,z:c.style&&c.style.size,co:c.style&&c.style.color}))}))}}"""
async def ask(pg, text):
    E = pg.evaluate
    if not await E("()=>!!document.querySelector('.mate textarea')"): await E("()=>document.querySelector('[data-testid=mate-fab]').click()")
    await pg.wait_for_selector('.mate textarea', timeout=10000); await pg.fill('.mate textarea', text); await pg.click('[data-testid="mate-go"]')
    await pg.wait_for_function("!document.querySelector('[data-testid=mate-thinking]')", timeout=30000); await pg.wait_for_timeout(300)
    cards = await E("()=>[...document.querySelectorAll('.mate .mcard span')].map(x=>x.textContent)")
    missed = await E("()=>document.querySelector('[data-testid=mate-missed]')?.textContent||''")
    return cards, missed
async def fresh(pg, lang, clips=("a0", "c1", "c2"), timeline=True):
    E = pg.evaluate
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/{c}.webm" for c in clips] + [f"{M}/song.webm", f"{M}/voiceover.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).length>=%d" % (len(clips) + 2), timeout=60000)
    if timeline:   # the clips on the timeline in order, like a creator who already dropped them in
        await E("""()=>{const S=window.__studio,p=S.editor.project;const as=Object.values(p.assets).filter(a=>a.kind!=='audio').sort((a,b)=>a.name<b.name?-1:1);let t=0;for(const a of as){S.actions.addAsset(a,t);t+=2}const vo=Object.values(p.assets).find(a=>a.name==='voiceover');S.actions.addAsset(vo,0);S.editor.select([]);S.ui.set({panelOpen:false});S.player.seek(0.5)}""")
        await pg.wait_for_function("window.__studio.editor.project.tracks.filter(t=>t.kind==='video').slice(-1)[0].clips.length>=%d" % len(clips), timeout=10000)
    else: await E("()=>window.__studio.ui.set({panelOpen:false})")
def mains(d): return sorted([c for c in [t for t in d["tr"] if t["k"] == "video"][-1]["clips"] if c["ty"] == "media"], key=lambda c: c["s"])
def texts(d): return [c for t in d["tr"] if t["k"] == "text" for c in t["clips"]]
def sounds(d): return [c for t in d["tr"] if t["k"] == "audio" for c in t["clips"]]
def gfx(d, tpl): return [c for c in texts(d) if c["m"] == tpl]
def plain(d): return [c for c in texts(d) if not c["m"]]
def end(d): return max(c["s"] + c["d"] for c in mains(d))
def near(a, b, e=0.06): return abs(a - b) < e
def sfx(d, k): return sorted([c for c in sounds(d) if k in (c["n"] or "").lower()], key=lambda c: c["s"])
def music_ok(d): m = [c for c in sounds(d) if c["n"] == "song"]; return len(m) == 1 and near(m[0]["s"] + m[0]["d"], end(d))
def cuts(d): ms = mains(d); return [c["s"] for c in ms[1:]]
def lands(d, k): s = sfx(d, k); return len(s) == len(cuts(d)) and all(near(a["s"], c) for a, c in zip(s, cuts(d)))

async def build(b, w, lang, text):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await fresh(pg, lang, timeline=False)
    cards, missed = await ask(pg, text)
    await pg.click('[data-testid="mate-all"]')
    await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return c.length&&c.every(x=>x.classList.contains('done'))})()", timeout=120000)
    await pg.wait_for_timeout(600)
    return ctx, pg, cards, missed, errs
async def run(b, w, lang):
    tag = f"[{lang} {w}]"
    EN = 'johnny harris style, vertical, add all the clips, each clip 2 seconds, cut out the person in the first clip with a white border, highlight "demand doubles" with a marker, an animated map from Mexico to China, and the sound effects'
    AR = 'بأسلوب جوني هاريس عمودي: أضف كل المقاطع، كل مقطع ثانيتين، اقطع الشخص في المقطع الأول بحدود بيضاء، ظلل «الطلب يتضاعف» بالقلم، خريطة متحركة من المكسيك إلى الصين، والمؤثرات الصوتية'
    ctx, pg, cards, missed, errs = await build(b, w, lang, EN if lang == "en" else AR)
    E = pg.evaluate; d = await E(DUMP)
    chk(f"{tag} nothing unread (sound effects alone understood)", not missed, missed)
    chk(f"{tag} «cut the person» is a cut-out, never a split at the playhead", not any(("Split" in c or "اقطع عند" in c or "قسّم" in c) for c in cards), cards)
    ms = mains(d)
    chk(f"{tag} vertical, three clips of 2 s", d["w"] < d["h"] and len(ms) == 3 and all(near(c["d"], 2) for c in ms), [(c["n"], c["d"]) for c in ms])
    chk(f"{tag} the style lands on the clips added later: paper + grain on every clip", all("paper" in c["fx"] and "grain" in c["fx"] for c in ms), [c["fx"] for c in ms])
    chk(f"{tag} warm look and hand-held move on every clip", all(c["col"] and (c["col"].get("look") == "warm" or c["col"].get("temperature", 0) > 0 or c["col"].get("lut")) for c in ms) and all("x" in c["kf"] for c in ms), [(c["col"], c["kf"]) for c in ms])
    chk(f"{tag} connected push transitions between the clips", d["trans"].count("pushL") >= 2, d["trans"])
    bars = await E("()=>window.__studio.actions.barClips(window.__studio.editor.project,null)")
    chk(f"{tag} no black bars in the vertical frame (wide clips fill it)", bars == [], bars)
    mp = [c for c in texts(d) if c["m"] == "mp-route"]; hl = [c for c in texts(d) if c["m"] == "ti-marker"]
    chk(f"{tag} the map and the highlight on different shots", len(mp) == 1 and len(hl) == 1 and not (hl[0]["s"] < mp[0]["s"] + mp[0]["d"] - 0.01 and hl[0]["s"] + hl[0]["d"] > mp[0]["s"] + 0.01), (mp[:1], hl[:1]))
    cut = await E("()=>{const p=window.__studio.editor.project;return p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='media'&&(c.effects||[]).some(e=>e.type==='silWhite')).length}")
    chk(f"{tag} the person cut out with a white border", cut >= 1, cut)
    snd = len(sounds(d)) - 1
    chk(f"{tag} the pieces bring their sounds", snd >= 2, [c["n"] for c in sounds(d)])
    chk(f"{tag} no page errors", not errs, errs)
    await ctx.close()
async def drawings(b):
    ctx = await b.new_context(viewport={"width": 1200, "height": 900}); pg = await ctx.new_page(); E = pg.evaluate
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&window.__studio.motion", timeout=30000)
    await E("async()=>{const r=await fetch('/studio/map318.json');return r.ok}")
    res = await E("""async()=>{const M=window.__studio.motion;const W=540,H=960;
      const red=(img,X0,Y0,X1,Y1)=>{let n=0,x0=1e9,x1=-1,edge=0;for(let y=Y0;y<Y1;y++)for(let x=X0;x<X1;x++){const i=(y*W+x)*4,r=img.data[i],g=img.data[i+1],b=img.data[i+2];if(r>180&&g<80&&b<80){n++;x0=Math.min(x0,x);x1=Math.max(x1,x);if(x<3||x>W-4)edge++}}return {n,x0,x1,edge}};
      const out={};
      for(const [k,from,to] of [['mxcn','Mexico','China'],['shry','Shanghai','Riyadh']]){const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');const p=M.defaultsOf(M.templateOf('mp-route'),'en');p.from=from;p.to=to;
        for(let i=0;i<4;i++){M.drawTemplate(x,'mp-route',p,5.7,6,W,H);await new Promise(r=>setTimeout(r,150))}out[k]=red(x.getImageData(0,0,W,H),0,0,W,H)}
      const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');const p=M.defaultsOf(M.templateOf('co-arrow'),'en');p.label='Why do we need so much more silver now';p.tx=15;p.ty=22;p.color='#ffe600';
      M.drawTemplate(x,'co-arrow',p,2.0,4,W,H);const img=x.getImageData(0,0,W,H);let ye=0,yn=0;for(let y=0;y<H;y++)for(let xx=0;xx<W;xx++){const i=(y*W+xx)*4;if(img.data[i]>200&&img.data[i+1]>200&&img.data[i+2]<80&&img.data[i+3]>200){yn++;if(xx<2||xx>W-3)ye++}}
      out.arrow={yn,ye};return out}""")
    for k in ("mxcn", "shry"):
        r = res[k]; chk(f"route map {k}: the whole route inside a tall frame", r["n"] > 200 and r["edge"] == 0 and r["x1"] - r["x0"] > 540 * 0.25, r)
    chk("arrow label: a long label stays inside a tall frame", res["arrow"]["yn"] > 2000 and res["arrow"]["ye"] == 0, res["arrow"])
    await ctx.close()
async def main():
    try:
        for _ in range(60):
            try:
                import urllib.request; urllib.request.urlopen(B + "/v1/health", timeout=1); break
            except Exception: time.sleep(0.5)
        async with async_playwright() as p:
            b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
            await drawings(b)
            await run(b, 1440, "en"); await run(b, 390, "ar")
            await b.close()
    finally:
        srv.terminate()
    print("PASS" if not fails else "FAIL: " + ", ".join(fails)); raise SystemExit(1 if fails else 0)
asyncio.run(main())
