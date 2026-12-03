# v334 — nooi Studio gets the transitions, effects, text motions and sounds the owner's seven reference ads use:
#  · 13 transitions (blur slide up / down, focus pull, pass-by, light burst, film flash, coin flip, smoke, arch wipe, film strip,
#    punch-in cut, style flicker, colour glow wipe): each starts on the outgoing clip, ends on the incoming one and draws something
#    of its own in the middle
#  · 7 effects (glow border, aurora, film gate, gold frame, eye slit, style cycle, paint flow): each changes the picture
#  · 2 text motions (tracking in: the letters close in; words rise: one word after another) and 2 marquee motions
#  · 10 sounds (UI tick, soft swish, reverse whoosh, flash pop, shimmer, glass chime, tape stop, coin spin, smoke puff, page turn)
#  · "Add its sound": a transition brings its matching sound on the cut; another transition replaces it; with the box off, none
#  · the agents read the new transitions by name (English and Arabic); Arabic names; no page errors
# Run: python3 tests/v334.py
import asyncio, json, os, subprocess, sys, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8834; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v334-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
FF = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True, timeout=120, stdin=subprocess.DEVNULL)
FF("-f", "lavfi", "-i", "testsrc2=s=1280x720", "-frames:v", "1", D + "/scene.png")
FF("-f", "lavfi", "-i", "gradients=s=1280x720:c0=0x1040ff:c1=0xffd040:seed=3", "-frames:v", "1", D + "/grad.png")
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="f" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("ok   " if ok else "FAIL ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]), flush=True)
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
GRID = "()=>{const c=document.querySelector('[data-testid=preview]'),g=c.getContext('webgl2'),W=c.width,H=c.height,d=new Uint8Array(W*H*4);g.readPixels(0,0,W,H,g.RGBA,g.UNSIGNED_BYTE,d);const o=[];for(let j=0;j<18;j++)for(let i=0;i<32;i++){const x=Math.floor((i+.5)*W/32),y=Math.floor((j+.5)*H/18),k=(y*W+x)*4;o.push(d[k],d[k+1],d[k+2])}return o}"
# the bright part of the preview (white text on black): [count, min x, max x] as shares of the width
INK = "()=>{const c=document.querySelector('[data-testid=preview]'),g=c.getContext('webgl2'),W=c.width,H=c.height,d=new Uint8Array(W*H*4);g.readPixels(0,0,W,H,g.RGBA,g.UNSIGNED_BYTE,d);let n=0,x0=W,x1=-1;for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){const k=(y*W+x)*4;if(d[k]+d[k+1]+d[k+2]>330){n++;if(x<x0)x0=x;if(x>x1)x1=x}}return [n,x0/W,x1/W]}"
diff = lambda a, b: sum(abs(x - y) for x, y in zip(a, b)) / max(1, len(a))
TR = ["blurSlideU", "blurSlideD", "focusPull", "passBy", "flareBurst", "filmFlash", "discFlip", "smokeT", "archUp", "filmStrip", "punchCut", "styleFlick", "glowWipe"]
FX = ["glowEdge", "aurora", "filmGate", "goldFrame", "slit", "styleCycle", "paintFlow"]
SND = {"tick": 0.09, "swish": 0.4, "suck": 0.62, "flashPop": 0.7, "shimmer": 1.6, "chime": 2.2, "tapeStop": 1.0, "coinSpin": 1.2, "smokePuff": 1.1, "pageFlip": 0.5}

async def show(pg, t, wait=280):
    await pg.evaluate("(t)=>{window.__studio.player.seek(t);window.__studio.player.redraw()}", t); await pg.wait_for_timeout(wait)

async def two(pg):
    E = pg.evaluate
    await E("()=>{const e=window.__studio.editor;e.run('clear',p=>{for(const t of p.tracks)t.clips=[];p.transitions=[];p.assets={}});e.select([]);window.__studio.ui.set({rail:'media',panelOpen:true})}"); await pg.wait_for_timeout(200)
    await pg.set_input_files('[data-testid="file-input"]', [D + "/scene.png", D + "/grad.png"])
    await pg.wait_for_function("()=>Object.keys(" + P + ".assets).length===2", timeout=30000); await pg.wait_for_timeout(300)
    return await E("()=>{const S=window.__studio,as=Object.values(" + P + ".assets),A=as.find(a=>a.name==='scene'),G=as.find(a=>a.name==='grad');const a=S.actions.addAsset(A,0);const b=S.actions.addAsset(G,a.start+a.dur);return {a:a.id,b:b.id,cut:b.start}}")

async def run(p, lang, vw, vh):
    b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width": vw, "height": vh}, locale="ar" if lang == "ar" else "en-US")
    pg = await ctx.new_page(); errs = []; E = pg.evaluate; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.on("console", lambda m: errs.append("console: " + m.text[:300]) if m.type == "error" and ("shader" in m.text.lower() or "glsl" in m.text.lower() or "compile" in m.text.lower()) else None)
    await pg.add_init_script("try{localStorage.setItem('nooi-studio-ui',JSON.stringify({lang:'" + lang + "'}))}catch(e){}")
    await pg.goto(B + "/studio/"); await pg.wait_for_function("window.__studio&&window.__studio.player", timeout=30000)
    if lang == "ar":
        await E("()=>window.__studio.ui.set({rail:'transitions',panelOpen:true})"); await pg.wait_for_timeout(500)
        names = await E("(ids)=>ids.map(id=>{const b=document.querySelector('[data-testid=tr-'+id+']');return b?b.textContent.trim():null})", ["flareBurst", "discFlip", "smokeT", "archUp"])
        chk("Arabic: the new transitions are named in Arabic", names == ["انفجار ضوئي", "قلب العملة", "دخان", "مسح بقوس"], names)
        snd = await E("()=>{const l=document.querySelector('[data-testid=tr-sound]');return l?l.closest('label').textContent.trim():null}")
        chk("Arabic: “Add its sound” is in Arabic", bool(snd) and "صوته" in snd, snd)
        await E("()=>window.__studio.ui.set({rail:'effects',panelOpen:true,sub:{effects:'effects'}})"); await pg.wait_for_timeout(400)
        en = await E("(ids)=>ids.map(id=>{const b=document.querySelector('[data-testid=fx-'+id+']');return b?b.textContent.trim():null})", ["goldFrame", "filmGate", "aurora"])
        chk("Arabic: the new effects are named in Arabic", en == ["إطار ذهبي", "إطار فيلم قديم", "شفق ملوّن"], en)
        chk("Arabic: no page errors", not errs, errs[:3]); await b.close(); return

    # ---- the transitions panel lists all 13 (and the sound box)
    await E("()=>window.__studio.ui.set({rail:'transitions',panelOpen:true})"); await pg.wait_for_timeout(500)
    have = await E("(ids)=>ids.filter(id=>document.querySelector('[data-testid=tr-'+id+']'))", TR)
    chk("13 new transitions in the Transitions panel", have == TR, have)
    chk("“Add its sound” box, on by default", await E("()=>!!document.querySelector('[data-testid=tr-sound]')&&document.querySelector('[data-testid=tr-sound]').checked"))
    await E("()=>window.__studio.ui.set({trSound:false})")

    ids = await two(pg); cut = ids["cut"]
    await E("()=>window.__studio.ui.set({rail:'transitions',panelOpen:true})"); await pg.wait_for_timeout(400)
    await show(pg, cut - 1.0); refA = await E(GRID)
    await show(pg, cut + 1.0); refB = await E(GRID)
    chk("the two test pictures differ", diff(refA, refB) > 40, diff(refA, refB))
    bad = []
    for tr in TR:
        await E("(id)=>{const S=window.__studio;S.editor.run('x',p=>{p.transitions=[]});S.editor.select([id])}", ids["a"])
        await pg.click(f'[data-testid="tr-{tr}"]'); await pg.wait_for_timeout(150)
        d = await E("()=>" + P + ".transitions[0]?" + P + ".transitions[0].dur:0")
        if not d: bad.append([tr, "not added"]); continue
        g = {}
        for k in (0.02, 0.5, 0.985):
            await show(pg, cut - d / 2 + d * k); g[k] = await E(GRID)
        s0, s1, mA, mB = diff(g[0.02], refA), diff(g[0.985], refB), diff(g[0.5], refA), diff(g[0.5], refB)
        if not (s0 < 14 and s1 < 16 and min(mA, mB) > 8): bad.append([tr, round(d, 2), round(s0), round(s1), round(mA), round(mB)])
    chk("each new transition starts on the outgoing clip, ends on the incoming one and draws its own middle", not bad, bad)
    durs = await E("(ids)=>{const S=window.__studio;const o={};for(const t of ['discFlip','punchCut','smokeT']){S.editor.run('x',p=>{p.transitions=[]});S.editor.select([ids.a]);S.actions.applyTransition(t);o[t]=" + P + ".transitions[0].dur}return o}", ids)
    chk("each has its own length (coin flip 1.4 s, punch-in cut 0.3 s, smoke 1.2 s)", durs == {"discFlip": 1.4, "punchCut": 0.3, "smokeT": 1.2}, durs)

    # ---- the effects
    await E("()=>window.__studio.editor.run('x',p=>{p.transitions=[]})")
    await E("()=>window.__studio.ui.set({rail:'effects',panelOpen:true,sub:{effects:'effects'}})"); await pg.wait_for_timeout(400)
    fxhave = await E("(ids)=>ids.filter(id=>document.querySelector('[data-testid=fx-'+id+']'))", FX)
    chk("7 new effects in the Effects tab", fxhave == FX, fxhave)
    await show(pg, 1.0); base = await E(GRID); bad = []
    for fx in FX:
        await E("(id)=>{const S=window.__studio;S.editor.run('x',p=>{for(const t of p.tracks)for(const c of t.clips)if(c.effects)c.effects=[]});S.editor.select([id])}", ids["a"])
        await pg.click(f'[data-testid="fx-{fx}"]'); await show(pg, 1.0)
        dd = diff(await E(GRID), base)
        if dd < 3: bad.append([fx, round(dd, 1)])
    chk("each new effect changes the picture", not bad, bad)
    # the style cycle changes every few frames; the paint flows (the picture moves on its own)
    await E("(id)=>{const S=window.__studio;S.editor.run('x',p=>{for(const t of p.tracks)for(const c of t.clips)if(c.effects)c.effects=[]});S.editor.select([id]);S.actions.applyEffect('styleCycle')}", ids["a"])
    looks = []
    for t in (0.5, 0.59, 0.68, 0.77): await show(pg, t); looks.append(await E(GRID))
    chk("style cycle: the look changes every few frames", min(diff(looks[i], looks[i + 1]) for i in range(3)) > 4, [round(diff(looks[i], looks[i + 1])) for i in range(3)])
    await E("(id)=>{const S=window.__studio;S.editor.run('x',p=>{for(const t of p.tracks)for(const c of t.clips)if(c.effects)c.effects=[]});S.editor.select([id]);S.actions.applyEffect('paintFlow')}", ids["a"])
    await show(pg, 0.5); f1 = await E(GRID); await show(pg, 2.0); f2 = await E(GRID)
    chk("paint flow: the still picture moves on its own", diff(f1, f2) > 1.5, round(diff(f1, f2), 2))
    await E("()=>window.__studio.editor.run('x',p=>{for(const t of p.tracks)for(const c of t.clips)if(c.effects)c.effects=[]})")

    # ---- the sounds
    rep = await E("async(ids)=>{const m=await window.__studio.sfx();const o={};for(const [id,sec] of Object.entries(ids)){const ab=await m.sfxBuffer(id);if(!ab){o[id]=null;continue}const d=ab.getChannelData(0);let s=0,pk=0;for(const v of d){s+=v*v;pk=Math.max(pk,Math.abs(v))}o[id]=[+(ab.duration).toFixed(2),+Math.sqrt(s/d.length).toFixed(4),+pk.toFixed(3)]}return o}", SND)
    badS = [k for k, v in rep.items() if not v or abs(v[0] - SND[k]) > 0.02 or v[1] < 0.004 or v[2] > 1.0 or v[2] < 0.05]
    chk("10 new sounds, each heard (not silent, not clipping) at its length", not badS, {k: rep[k] for k in badS} or rep)
    lst = await E("(ids)=>{window.__studio.ui.set({rail:'audio',panelOpen:true,sub:{audio:'sfx'}});return new Promise(r=>setTimeout(()=>{(()=>{const b=[...document.querySelectorAll('[data-testid=sfx-src] button')].pop();b&&b.click()})();setTimeout(()=>r(ids.filter(id=>document.querySelector('[data-testid=sfx-'+id+']'))),400)},400))}", list(SND))
    chk("the new sounds are in the Sound effects panel", lst == list(SND), lst)

    # ---- "Add its sound": the cut gets the matching sound, a new transition replaces it, the box off takes it away
    SNDCL = "()=>" + P + ".tracks.flatMap(t=>t.clips).filter(c=>c.trSfx334).map(c=>[" + P + ".assets[c.asset].name,+c.start.toFixed(2)])"
    await E("()=>window.__studio.ui.set({trSound:true,rail:'transitions',panelOpen:true})"); await pg.wait_for_timeout(300)
    await E("(id)=>window.__studio.editor.select([id])", ids["a"]); await pg.click('[data-testid="tr-flareBurst"]')
    await pg.wait_for_function("()=>" + P + ".tracks.some(t=>t.clips.some(c=>c.trSfx334))", timeout=15000); await pg.wait_for_timeout(300)
    s1 = await E(SNDCL)
    chk("light burst brings a flash pop that lands on the cut", len(s1) == 1 and "flashPop" in s1[0][0] and abs(s1[0][1] - (cut - 0.04)) < 0.02, [s1, cut])
    await E("(id)=>window.__studio.editor.select([id])", ids["a"]); await pg.click('[data-testid="tr-discFlip"]')
    await pg.wait_for_function("()=>" + P + ".tracks.some(t=>t.clips.some(c=>c.trSfx334&&" + P + ".assets[c.asset].name.includes('coinSpin')))", timeout=15000); await pg.wait_for_timeout(300)
    s2 = await E(SNDCL)
    chk("a coin flip on the same cut replaces it with the coin spin (one sound per cut)", len(s2) == 1 and "coinSpin" in s2[0][0] and abs(s2[0][1] - (cut - 0.35)) < 0.02, s2)
    await E("()=>window.__studio.ui.set({trSound:false})"); await E("(id)=>window.__studio.editor.select([id])", ids["a"]); await pg.click('[data-testid="tr-smokeT"]'); await pg.wait_for_timeout(600)
    chk("with “Add its sound” off, the cut keeps no sound", await E(SNDCL) == [])
    await E("()=>{window.__studio.ui.set({trSound:true})}")

    # ---- the agents read them by name
    got = {}
    for q, want in [("add a coin flip transition between the clips", "discFlip"), ("انتقال انفجار ضوئي بين المقاطع", "flareBurst"), ("smoke transition with its sound", "smokeT"), ("أضف مسح بقوس", "archUp")]:
        await E("()=>{const S=window.__studio;S.editor.run('x',p=>{p.transitions=[];for(const t of p.tracks)t.clips=t.clips.filter(c=>!c.trSfx334)})}")
        if not await E("()=>!!document.querySelector('.mate textarea')"): await E("()=>document.querySelector('[data-testid=mate-fab]').click()")
        await pg.wait_for_selector('.mate textarea', timeout=10000); await pg.fill('.mate textarea', q); await pg.click('[data-testid="mate-go"]')
        await pg.wait_for_function("!document.querySelector('[data-testid=mate-thinking]')", timeout=30000); await pg.wait_for_timeout(300)
        await E("()=>{const b=document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]');b&&b.click()}"); await pg.wait_for_timeout(1800)
        got[q] = await E("()=>" + P + ".transitions.map(x=>x.type)")
        if q.endswith("its sound"): got[q + " · sound"] = await E(SNDCL)
    okA = all(want in got[q] for q, want in [("add a coin flip transition between the clips", "discFlip"), ("انتقال انفجار ضوئي بين المقاطع", "flareBurst"), ("smoke transition with its sound", "smokeT"), ("أضف مسح بقوس", "archUp")])
    chk("the agents read the new transitions by name (EN + AR), “with its sound” brings it", okA and any("smokePuff" in x[0] for x in got.get("smoke transition with its sound · sound", [])), got)

    # ---- text motions
    TXT = "(o)=>{const S=window.__studio,q=" + P + ";S.editor.run('t',p=>{for(const t of p.tracks)t.clips=[];p.transitions=[];const tt=p.tracks.find(t=>t.kind==='text');tt.clips=[S.core.textClip(o.t,0,{dur:3,animIn:{type:o.a,dur:o.d},animOut:{type:'none',dur:0},style:{...S.core.textClip('x',0).style,font:'Inter',size:0.11,weight:800,color:'#ffffff',shadow:null,letterSpacing:0}})]});S.editor.select([])}"
    await E(TXT, {"t": "HELLO WORLD", "a": "trackIn", "d": 1.0}); await pg.wait_for_timeout(400)
    await show(pg, 0.3, 500); w0 = await E(INK); await show(pg, 1.6, 500); w1 = await E(INK)
    chk("tracking in: the letters start wide apart and close in", (w0[2] - w0[1]) > (w1[2] - w1[1]) * 1.25 and w1[0] > 50, [w0, w1])
    await E(TXT, {"t": "one two three", "a": "wordRise", "d": 1.5}); await pg.wait_for_timeout(400)
    await show(pg, 0.35, 500); a0 = await E(INK); await show(pg, 0.9, 500); a1 = await E(INK); await show(pg, 2.2, 500); a2 = await E(INK)
    chk("words rise: one word after another (the last word not there yet at first)", a0[0] < a1[0] < a2[0] * 1.02 and a0[2] < a2[2] - 0.1 and a2[0] > 50, [a0, a1, a2])
    mq = await E("()=>{const S=window.__studio;const c=" + P + ".tracks.flatMap(t=>t.clips)[0];S.editor.select([c.id]);S.actions.applyMotion('marqueeL');const k=" + P + ".tracks.flatMap(t=>t.clips)[0].keyframes.x;return k?k.map(x=>+x.v.toFixed(2)):null}")
    chk("marquee: the title crawls across the frame (keyframes off one side to off the other)", mq == [1.15, -1.15], mq)
    chk("no page errors (and no shader errors)", not errs, errs[:3])
    await b.close()

async def main():
    for _ in range(60):
        try:
            import urllib.request; urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: await asyncio.sleep(0.5)
    async with async_playwright() as p:
        await run(p, "en", 1440, 900)
        await run(p, "ar", 390, 844)

try: asyncio.run(main())
finally: srv.terminate()
print("FAILS:", fails if fails else "none"); sys.exit(1 if fails else 0)
