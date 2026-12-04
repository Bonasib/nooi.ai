# v320: product-promo motion (the 18 reference videos the owner sent) — 14 new scenes drawn here (a prompt that types itself, build
# steps, a cursor click, a rolling word list, chapter tabs, a success toast, 3D UI cards, a laptop, raw vs edited, a blob mascot, a live
# dashboard, pictures between words, a numbered list with a clock, a glowing orb), a whole product promo from one sentence, the
# agents placing each piece (quoted words never read as commands), wide or tall frames filled without black bars, and tiles that
# move: effect / transition / look tiles are six-frame loops, motion tiles in view play by themselves (phones too).
import asyncio, json, os, subprocess, tempfile, time
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8820; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v320-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M); FF = ["ffmpeg", "-v", "error", "-y"]
subprocess.run(FF + ["-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=4", "-c:v", "libvpx-vp9", "-b:v", "300k", f"{M}/a1.webm"], check=True, stdin=subprocess.DEVNULL)
for i in (1, 2):
    subprocess.run(FF + ["-f", "lavfi", "-i", f"color=c={'red' if i == 1 else 'blue'}:s=640x480:d=1", "-frames:v", "1", f"{M}/b{i}.png"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]))
    if not ok: fails.append(name)
IDS = ["pr-prompt", "pr-building", "pr-click", "pr-wordlist", "pr-tabs", "pr-toast", "pr-cards", "pr-laptop", "pr-compare", "pr-blob", "pr-dashboard", "pr-inline", "pr-listicle", "pr-orb"]
TL = "()=>{const p=window.__studio.editor.project;return p.tracks.flatMap(t=>t.clips.map(c=>({k:t.kind,m:c.motion?c.motion.tpl:null,pr:c.motion?c.motion.props:null,s:+c.start.toFixed(2),d:+c.dur.toFixed(2),n:c.type==='media'?p.assets[c.asset]?.name:c.text})))}"
async def page(b, w, lang, files=()):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}, has_touch=w < 500, is_mobile=w < 500); pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&window.__studio.editor.project", timeout=30000)
    await pg.evaluate("(l)=>window.__studio.ui.set({lang:l})", lang)
    if files:
        await pg.set_input_files('[data-testid="file-input"]', [f"{M}/{f}" for f in files]); await pg.wait_for_function("Object.values(window.__studio.editor.project.assets).length>=%d" % len(files), timeout=60000)
    return ctx, pg, errs
async def ask(pg, text):
    E = pg.evaluate
    if not await E("()=>!!document.querySelector('.mate textarea')"): await E("()=>document.querySelector('[data-testid=mate-fab]').click()")
    await pg.wait_for_selector('.mate textarea', timeout=10000); await pg.fill('.mate textarea', text); await pg.click('[data-testid="mate-go"]')
    await pg.wait_for_function("!document.querySelector('[data-testid=mate-thinking]')", timeout=30000); await pg.wait_for_timeout(300)
    cards = await E("()=>[...document.querySelectorAll('.mate .mcard span')].map(x=>x.textContent)"); missed = await E("()=>document.querySelector('[data-testid=mate-missed]')?.textContent||''")
    if cards:
        await E("()=>(document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]')).click()")
        await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return c.length&&c.every(x=>x.classList.contains('done'))})()", timeout=120000); await pg.wait_for_timeout(400)
    return cards, missed, await E(TL)
def motions(tl): return sorted([c for c in tl if c["m"]], key=lambda c: c["s"])
async def drawings(b):
    ctx, pg, errs = await page(b, 1440, "en")
    r = await pg.evaluate("""(ids)=>{const M=window.__studio.motion;const out={};for(const lang of ['en','ar'])for(const [W,H] of [[960,540],[540,960]])for(const id of ids){const t=M.templateOf(id);const p=M.defaultsOf(t,lang);
      const sh=(tt)=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');const ok=M.drawTemplate(x,id,p,tt,t.dur,W,H);return [ok,x.getImageData(0,0,W,H).data]};
      const [a,da]=sh(t.dur*0.35),[b2,db]=sh(t.dur*0.7);let diff=0;for(let i=0;i<da.length;i+=4*37)diff+=Math.abs(da[i]-db[i])+Math.abs(da[i+1]-db[i+1]);out[id+'|'+lang+'|'+W]={ok:a&&b2,diff}}return out}""", IDS)
    bad = {k: v for k, v in r.items() if not v["ok"] or v["diff"] < 200}
    chk("14 promo scenes draw in EN / AR, wide and tall, and move", len(r) == 56 and not bad, bad)
    # the gallery has the group with its tiles
    await pg.evaluate("()=>window.__studio.ui.set({rail:'titles',panelOpen:true})"); await pg.wait_for_timeout(500)
    n = await pg.evaluate("()=>document.querySelectorAll('[data-testid^=mg-pr-]').length")
    if not n:
        await pg.evaluate("()=>{const b=[...document.querySelectorAll('button')].find(x=>/motion|موشن|رسوم متحركة/i.test(x.textContent)&&x.closest('.e-sub,.chips,[role=tablist]'));b&&b.click()}"); await pg.wait_for_timeout(600)
        n = await pg.evaluate("()=>document.querySelectorAll('[data-testid^=mg-pr-]').length")
    chk("the Product promo group in the motion gallery (16 tiles since v359: AI edit in action)", n == 16, n)
    chk("no page errors (drawings)", not errs, errs); await ctx.close()
async def tiles(b):
    ctx, pg, errs = await page(b, 390, "ar"); E = pg.evaluate
    await E("()=>window.__studio.ui.set({rail:'effects',panelOpen:true})")
    try: await pg.wait_for_function("()=>{const i=document.querySelector('.lib278s .fxsw.anim320 img');return i&&i.naturalWidth>=900}", timeout=60000)
    except Exception: pass
    im = await E("()=>{const i=document.querySelector('.lib278s .fxsw.anim320 img');if(!i)return null;const cs=getComputedStyle(i);return {nw:i.naturalWidth,nh:i.naturalHeight,anim:cs.animationName,w:i.getBoundingClientRect().width,pw:i.parentElement.getBoundingClientRect().width}}")
    chk("effect tiles are six-frame loops that slide (phone, Arabic)", bool(im) and im["nw"] == 960 and im["anim"] == "fxs320" and abs(im["w"] / im["pw"] - 6) < 0.1, im)
    t1 = await E("()=>{const i=document.querySelector('.lib278s .fxsw.anim320 img');return getComputedStyle(i).transform}"); await pg.wait_for_timeout(700)
    t2 = await E("()=>{const i=document.querySelector('.lib278s .fxsw.anim320 img');return getComputedStyle(i).transform}")
    chk("the tile's frames change over time", t1 != t2, [t1, t2])
    # motion tiles play by themselves when in view (no pointer on a phone)
    await E("()=>window.__studio.ui.set({rail:'titles',panelOpen:true})"); await pg.wait_for_timeout(800)
    await E("()=>{const b=[...document.querySelectorAll('button')].find(x=>/motion|موشن|رسوم متحركة/i.test(x.textContent)&&x.closest('.e-sub,.chips,[role=tablist]'));b&&b.click()}"); await pg.wait_for_timeout(1500)
    pl = await E("()=>document.querySelectorAll('.mgt canvas[data-play]').length")
    chk("motion tiles in view play by themselves on a phone", pl >= 2, pl)
    chk("no page errors (tiles)", not errs, errs); await ctx.close()
async def agents(b, w, lang):
    tag = f"[{lang} {w}]"; ar = lang == "ar"
    ctx, pg, errs = await page(b, w, lang)
    cards, missed, tl = await ask(pg, 'إعلان تطبيق «نوي» «اصنع موقعاً حديثاً لمشروعي»' if ar else 'product promo for my app "nooi" "Build a modern website for my project"')
    ms = [c["m"] for c in motions(tl)]
    chk(f"{tag} a whole product promo from one sentence (6 scenes in order, back to back)", ms == ["pr-prompt", "pr-building", "pr-dashboard", "pr-click", "pr-toast", "in-logo"] and all(abs(a["s"] + a["d"] - b2["s"]) < 0.02 for a, b2 in zip(motions(tl), motions(tl)[1:])), ms)
    pp = motions(tl)[0]["pr"] if motions(tl) else {}
    chk(f"{tag} the prompt types what was asked, the logo says the name", (pp.get("text") or "").startswith("اصنع" if ar else "Build") and motions(tl)[-1]["pr"].get("brand") == ("نوي" if ar else "nooi"), [pp, motions(tl)[-1]["pr"] if motions(tl) else None])
    x = await pg.evaluate("""async()=>{const S=window.__studio;const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:'webm',res:'720p',fps:30,quality:'medium',width:320,height:180});
      const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(r.blob);await new Promise(x=>v.onloadedmetadata=x);if(!isFinite(v.duration)){v.currentTime=1e6;await new Promise(x=>v.ontimeupdate=x)}
      const c=document.createElement('canvas');c.width=320;c.height=180;const g=c.getContext('2d');const sd=[];for(const t of [2,6,10,14.5,18,20.5]){v.currentTime=t;await new Promise(x=>v.onseeked=x);g.drawImage(v,0,0,320,180);const d=g.getImageData(0,0,320,180).data;let m=0,q=0,n=0;for(let i=0;i<d.length;i+=16){const y=(d[i]+d[i+1]+d[i+2])/3;m+=y;q+=y*y;n++}m/=n;sd.push(Math.sqrt(q/n-m*m))}return {dur:v.duration,sd}}""")
    chk(f"{tag} the exported promo is 22 s and every scene shows something (not a blank frame)", abs(x["dur"] - 22) < 0.3 and all(s > 6 for s in x["sd"]), x)
    await ctx.close()
    ctx, pg, errs2 = await page(b, w, lang)
    cards, missed, tl = await ask(pg, 'لوحة بيانات داكنة «السعر: 1.001$ | الحجم: 239 ألف»، ثم مؤشر يضغط «اشترِ» «تم الشراء»، ثم تنبيه نجاح «تمت العملية بنجاح»' if ar else 'dark dashboard "Price: $1.001 | Volume: 239K", then cursor clicks "Buy" "Bought", then success toast "Transaction successful"')
    mm = motions(tl)
    chk(f"{tag} dashboard → click → toast, one after another, dark, with the words asked", [c["m"] for c in mm] == ["pr-dashboard", "pr-click", "pr-toast"] and all(c["pr"].get("theme") == "dark" for c in mm) and mm[1]["pr"].get("after") == ("تم الشراء" if ar else "Bought") and not missed, [(c["m"], c["s"], c["pr"]) for c in mm])
    await ctx.close()
    ctx, pg, errs3 = await page(b, w, lang)
    cards, missed, tl = await ask(pg, 'تميمة سعيدة، ثم تميمة متفاجئة، ثم تميمة نعسانة «أعمال التصميم»' if ar else 'a happy mascot, then a surprised mascot, then a sleepy mascot "Design works"')
    chk(f"{tag} three mascots, three feelings (not merged into one)", [c["pr"].get("mood") for c in motions(tl)] == ["happy", "surprised", "sleepy"], [c["pr"] for c in motions(tl)])
    await ctx.close()
    ctx, pg, errs4 = await page(b, w, lang)
    cards, missed, tl = await ask(pg, 'مربع يكتب «هل تريد أن أجد مكتبك؟»، ثم قائمة كلمات «يبحث» «يحلل» «يكتب»، ثم مؤشر يضغط «افتح الخريطة» «تم»' if ar else 'prompt box typing "Would you like me to find your desk?", then a rolling word list "Researching", "Analyzing", "Writing", then cursor clicks "Open the map" "Pinned"')
    bad = [c for c in cards if any(w2 in c for w2 in ("Found", "وُجد", "عثر", "Checklist", "قائمة المهام", "Animated map", "خريطة متحركة"))]
    chk(f"{tag} quoted words are never read as commands (no search, no checklist, no map)", not bad and [c["m"] for c in motions(tl)] == ["pr-prompt", "pr-wordlist", "pr-click"], {"cards": cards, "ms": [c["m"] for c in motions(tl)]})
    chk(f"{tag} no page errors", not (errs + errs2 + errs3 + errs4), errs + errs2 + errs3 + errs4)
    await ctx.close()
async def bars(b):
    ctx, pg, errs = await page(b, 1440, "en", ("a1.webm", "b1.png", "b2.png"))
    cards, missed, tl = await ask(pg, "horizontal, add all the clips, each clip 2 seconds")
    n = await pg.evaluate("()=>window.__studio.actions.barClips(window.__studio.editor.project,null)")
    chk("a wide video from 4:3 pictures fills the frame (no black bars)", n == [], n)
    await ctx.close()
async def main():
    try:
        for _ in range(60):
            try:
                import urllib.request; urllib.request.urlopen(B + "/v1/health", timeout=1); break
            except Exception: time.sleep(0.5)
        async with async_playwright() as p:
            b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
            await drawings(b); await tiles(b); await agents(b, 1440, "en"); await agents(b, 390, "ar"); await bars(b)
            await b.close()
    finally:
        srv.terminate()
    print("PASS" if not fails else "FAIL: " + ", ".join(fails)); raise SystemExit(1 if fails else 0)
asyncio.run(main())
