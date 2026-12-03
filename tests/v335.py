# v335 — checked after v334, the tools it adds reach the editor, and what the reference ads still lacked:
#  · sound effects (40 now) in groups with a search box (English and Arabic names)
#  · arched text (Inspector → Arch, a rainbow or a smile; Arabic stays joined) — the line really bends on the preview
#  · "Photos burst toward the camera" (Product promo): your pictures fly out of the depth past the lens, then the words land
#  · the agents: "arched title" / «عنوان مقوّس», "photos burst toward the camera" / «صور تندفع نحو الكاميرا»
#  · the new text motions are in the Inspector's lists; the new transitions in the Transitions panel and the phone clip bar
# Run: python3 tests/v335.py
import asyncio, json, os, subprocess, sys, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8835; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v335-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
FF = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True, timeout=120, stdin=subprocess.DEVNULL)
for i, c in enumerate(["0xff3050", "0x3080ff", "0x30d060"]): FF("-f", "lavfi", "-i", f"color=c={c}:s=800x600", "-frames:v", "1", f"{D}/p{i}.png")
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="f" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("ok   " if ok else "FAIL ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]), flush=True)
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
# rows of the preview that hold bright pixels: for each of 9 columns, the first bright row (as a share of the height)
# for 9 bands across the frame, the mean height of the bright pixels (0 = top, 1 = bottom), or null
TOPS = "()=>{const c=document.querySelector('[data-testid=preview]'),g=c.getContext('webgl2'),W=c.width,H=c.height,d=new Uint8Array(W*H*4);g.readPixels(0,0,W,H,g.RGBA,g.UNSIGNED_BYTE,d);const o=[];for(let i=0;i<9;i++){const xa=Math.floor(W*(0.14+i*0.09)),xb=Math.floor(W*(0.20+i*0.09));let s=0,n=0;for(let x=xa;x<xb;x++)for(let y=0;y<H;y++){const k=(y*W+x)*4;if(d[k]+d[k+1]+d[k+2]>500){s+=1-y/H;n++}}o.push(n>3?s/n:null)}return o}"
TXT = "(o)=>{const S=window.__studio;S.editor.run('t',p=>{for(const t of p.tracks)t.clips=[];p.transitions=[];const tt=p.tracks.find(t=>t.kind==='text');const c=S.core.textClip(o.t,0,{dur:3,style:{...S.core.textClip('x',0).style,font:'Inter',size:o.sz||0.1,weight:800,color:'#ffffff',shadow:null,letterSpacing:0,arc:o.arc}});tt.clips=[c]});S.editor.select([])}"

async def show(pg, t, wait=350):
    await pg.evaluate("(t)=>{window.__studio.player.seek(t);window.__studio.player.redraw()}", t); await pg.wait_for_timeout(wait)

async def mate(pg, q):
    E = pg.evaluate
    if not await E("()=>!!document.querySelector('.mate textarea')"): await E("()=>document.querySelector('[data-testid=mate-fab]').click()")
    await pg.wait_for_selector('.mate textarea', timeout=10000); await pg.fill('.mate textarea', q); await pg.click('[data-testid="mate-go"]')
    await pg.wait_for_function("!document.querySelector('[data-testid=mate-thinking]')", timeout=30000); await pg.wait_for_timeout(300)
    cards = await E("()=>[...document.querySelectorAll('.mate [data-testid^=mate-apply-]')].map(b=>b.closest('li,div')?.textContent.trim().slice(0,80))")
    await E("()=>{const b=document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]');b&&b.click()}"); await pg.wait_for_timeout(2200)
    return cards

async def run(p, lang, vw, vh):
    b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width": vw, "height": vh}, locale="ar" if lang == "ar" else "en-US")
    pg = await ctx.new_page(); errs = []; E = pg.evaluate; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("try{localStorage.setItem('nooi-studio-ui',JSON.stringify({lang:'" + lang + "'}))}catch(e){}")
    await pg.goto(B + "/studio/"); await pg.wait_for_function("window.__studio&&window.__studio.player", timeout=30000)
    tag = "AR phone: " if lang == "ar" else ""

    # ---- sounds: groups and search
    await E("()=>window.__studio.ui.set({rail:'audio',panelOpen:true,sub:{audio:'sfx'}})"); await pg.wait_for_timeout(500)
    if not await E("()=>!!document.querySelector('[data-testid=sfx-search]')"):
        await E("()=>{const b=[...document.querySelectorAll('button')].find(x=>/sound effects|المؤثرات الصوتية|مؤثرات صوتية/i.test(x.textContent)&&x.closest('.e-sub,.chips,[role=tablist]'));b&&b.click()}"); await pg.wait_for_timeout(500)
    await E("()=>(()=>{const b=[...document.querySelectorAll('[data-testid=sfx-src] button')].pop();b&&b.click()})()"); await pg.wait_for_timeout(400)
    heads = await E("()=>[...document.querySelectorAll('.sfxh335')].map(h=>h.textContent).filter(Boolean)")
    n = await E("()=>document.querySelectorAll('[data-testid^=sfx-]:not([data-testid=sfx-search]):not([data-testid=sfx-src])').length")
    chk(tag + "sound effects in 7 groups, all 40 there", len(heads) == 7 and n == 40, [heads, n])
    await pg.fill('[data-testid=sfx-search]', "عملة" if lang == "ar" else "coin"); await pg.wait_for_timeout(250)
    hit = await E("()=>[...document.querySelectorAll('[data-testid^=sfx-]:not([data-testid=sfx-search]):not([data-testid=sfx-src])')].map(b=>b.dataset.testid)")
    chk(tag + "searching finds the coin sounds only", sorted(hit) == ["sfx-coin", "sfx-coinSpin"], hit)
    await pg.fill('[data-testid=sfx-search]', "zzqq"); await pg.wait_for_timeout(200)
    chk(tag + "a search with no match says so", await E("()=>document.querySelectorAll('[data-testid^=sfx-]:not([data-testid=sfx-search]):not([data-testid=sfx-src])').length===0&&/sound|صوت/.test(document.querySelector('.e-body,.panel,body').textContent)"))
    await pg.fill('[data-testid=sfx-search]', "")

    # ---- arched text: the middle of the line sits higher than its ends (a rainbow), lower for a smile
    word = "قوس قزح جميل" if lang == "ar" else "RAINBOW WORDS"
    tops = {}
    for a in (0, 0.8, -0.8):
        await E(TXT, {"t": word, "arc": a, "sz": 0.16 if lang == "ar" else 0.1}); await show(pg, 1.0); tops[a] = await E(TOPS)
        if lang == "ar" and a == 0.8: await pg.locator("[data-testid=preview]").screenshot(path="/tmp/v335-arc-ar.png")
        if lang == "en" and a == 0.8: await pg.locator("[data-testid=preview]").screenshot(path="/tmp/v335-arc-en.png")
    def bend(a):   # (middle − ends) of the arched line's height minus the straight line's, per band both have; < 0 = the middle is higher
        v = [(x - y) for x, y in zip(tops[a], tops[0]) if x is not None and y is not None]; return (v[len(v) // 2] - (v[0] + v[-1]) / 2) if len(v) >= 3 else None
    bu, bd = bend(0.8), bend(-0.8)
    chk(tag + "arched text bends: a rainbow is higher in the middle, a smile lower", bu is not None and bd is not None and bu < -0.03 and bd > 0.03, [bu, bd, tops])
    # the Inspector has the Arch slider for a picked text
    await E("()=>{const S=window.__studio,c=" + P + ".tracks.find(t=>t.kind==='text').clips[0];S.editor.select([c.id]);S.ui.set({inspector:'text',panelOpen:true})}"); await pg.wait_for_timeout(500)
    if lang == "ar": await E("()=>{const b=document.querySelector('[data-testid=cb-edit]');b&&b.click()}"); await pg.wait_for_timeout(600)
    await E("()=>{const d=[...document.querySelectorAll('details')].filter(x=>!x.open);d.forEach(x=>x.open=true)}"); await pg.wait_for_timeout(300)
    chk(tag + "the Inspector has the Arch slider", await E("()=>!!document.querySelector('[data-testid=text-arc]')"))
    anims = await E("()=>[...document.querySelectorAll('select')].flatMap(s=>[...s.options].map(o=>o.value)).filter(v=>v==='trackIn'||v==='wordRise')")
    chk(tag + "tracking in and words rise in the text motion lists", "trackIn" in anims and "wordRise" in anims, anims)

    # ---- photos burst toward the camera: draws, moves, the pictures grow as they come
    r = await E("""()=>{const M=window.__studio.motion,t=M.templateOf('pr-burst');if(!t)return null;const p=M.defaultsOf(t,'""" + lang + """');const out=[];for(const [W,H] of [[960,540],[540,960]]){
      const sh=(tt)=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');M.drawTemplate(x,'pr-burst',p,tt,t.dur,W,H);return x.getImageData(0,0,W,H).data};
      const a=sh(1.0),b2=sh(2.2),e=sh(4.4);let d=0,dd=0;for(let i=0;i<a.length;i+=4*41){d+=Math.abs(a[i]-b2[i]);dd+=Math.abs(b2[i]-e[i])}out.push([d,dd])}return out}""")
    chk(tag + "photos burst toward the camera: draws and moves (wide and tall)", r is not None and all(x[0] > 1500 and x[1] > 1500 for x in r), r)

    # ---- the agents
    await E("()=>{const e=window.__studio.editor;e.run('clear',p=>{for(const t of p.tracks)t.clips=[];p.transitions=[];p.assets={}});e.select([])}")
    await E("()=>window.__studio.ui.set({rail:'media',panelOpen:true})"); await pg.wait_for_timeout(200)
    await pg.set_input_files('[data-testid="file-input"]', [f"{D}/p0.png", f"{D}/p1.png", f"{D}/p2.png"])
    await pg.wait_for_function("()=>Object.keys(" + P + ".assets).length===3", timeout=30000); await pg.wait_for_timeout(400)
    q = "صور تندفع نحو الكاميرا «صُنعت في ثوانٍ»، وعنوان «أفضل الأيام» مقوّس" if lang == "ar" else 'photos burst toward the camera "Made in seconds", and an arched title "Best days"'
    cards = await mate(pg, q)
    tl = await E("()=>" + P + ".tracks.flatMap(t=>t.clips.map(c=>({m:c.motion?c.motion.tpl:null,pics:c.motion?(c.motion.props.pics||[]).length:0,txt:c.motion?c.motion.props.text:c.text,arc:c.style?c.style.arc:null})))")
    burst = [c for c in tl if c["m"] == "pr-burst"]
    arched = [c for c in tl if not c["m"] and c.get("arc")]
    chk(tag + "the agents build the photo burst with your 3 pictures and its words", len(burst) == 1 and burst[0]["pics"] == 3 and ("ثوان" in str(burst[0]["txt"]) or "seconds" in str(burst[0]["txt"])), [cards, tl])
    chk(tag + "the agents arch the title", len(arched) >= 1 and arched[0]["arc"] > 0.3, [cards, tl])

    # ---- phone: the clip bar opens the transitions
    if lang == "ar":
        await E("()=>{const S=window.__studio,as=Object.values(" + P + ".assets),a=S.actions.addAsset(as[0],0),b=S.actions.addAsset(as[1],a.start+a.dur);S.editor.select([a.id])}"); await pg.wait_for_timeout(500)
        chk(tag + "the clip bar has a Transition tool", await E("()=>!!document.querySelector('[data-testid=cb-transition]')"))
    chk(tag + "no page errors", not errs, errs[:3])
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
print("v335:", "ALL OK" if not fails else f"{len(fails)} FAILED: {fails}")
sys.exit(1 if fails else 0)
