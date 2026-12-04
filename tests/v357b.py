# v357b: what testing the live editor found.
#  · "lines behind the person on the second clip, lines moving with the car, a crowd sound on the fourth clip" → the speed lines
#    behind the person on clip 2 (no extra hand-drawn lines), trails on the car, the crowd murmur from clip 4's start, as long as it
#  · the person cut out over the lines is drawn with the original's place, moves, colour and effects (a cinematic move added after
#    no longer leaves a second person beside the first)
#  · with the agents open in a 1054 px window the preview keeps its room (the clip settings step aside), and come back when closed
#  · Piano & violin music is made and goes on the timeline
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8458; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v357b-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for i, c in enumerate(["0xff3020", "0x2060ff", "0x20c040", "0xc0c020"]):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={c}:s=640x360:rate=30:duration=4", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "400k", f"{M}/c{i}.webm"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_", "MINIMAX_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
async def ask(pg, text):
    E = pg.evaluate
    if not await E("()=>!!document.querySelector('.mate textarea')"): await E("()=>window.__studio.ui.set({mate:true})")
    await pg.wait_for_selector('.mate textarea', timeout=10000); await pg.fill('.mate textarea', text); await pg.click('[data-testid="mate-go"]')
    await pg.wait_for_function("!document.querySelector('[data-testid=mate-thinking]')", timeout=30000); await pg.wait_for_timeout(300)
    return await E("()=>[...document.querySelectorAll('.mate .mcard span')].map(x=>x.textContent)"), await E("()=>document.querySelector('[data-testid=mate-missed]')?.textContent||''")
async def run(b, lang):
    ctx = await b.new_context(viewport={"width": 1054, "height": 761}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c{i}.webm" for i in range(4)])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.duration>1).length>=4", timeout=60000)
    cards, missed = await ask(pg, "add all the clips" if lang == "en" else "أضف كل المقاطع")
    await E("()=>[...document.querySelectorAll('.mate button')].find(x=>/Apply|طبّق/.test(x.textContent))?.click()"); await pg.wait_for_timeout(800)
    # with the agents open the preview keeps its room
    pw = await E("()=>document.querySelector('.player')?.getBoundingClientRect().width||0"); insp = await E("()=>{const x=document.querySelector('.workspace > .inspector');return x?getComputedStyle(x).display:'none'}")
    chk(f"[{lang}] 1054 px, agents open: the preview keeps its room (the clip settings step aside)", pw > 330 and insp == "none", {"player": pw, "insp": insp})
    q = "lines behind the person on the second clip, lines moving with the car, a crowd sound on the fourth clip" if lang == "en" else "خطوط خلف الشخص في المقطع الثاني، خطوط تتحرك مع السيارة، صوت حشد في المقطع الرابع"
    cards, missed = await ask(pg, q)
    chk(f"[{lang}] three steps: lines behind the person, trails on the car, the crowd on clip 4 — no extra drawn lines, nothing unread", len(cards) == 3 and not missed and not any(("Hand-drawn" in c) or ("مرسوم" in c) for c in cards) and ("4" in cards[2]), {"cards": cards, "missed": missed})
    # the crowd card alone (the cut-out and the tracking need real people and a real car — checked live)
    await E("()=>{const b=[...document.querySelectorAll('.mate .mcard')].at(-1).querySelector('button');b.click()}")
    await pg.wait_for_function("window.__studio.editor.project.tracks.some(t=>t.kind==='audio'&&t.clips.length)", timeout=20000)
    cr = await E("()=>{const p=" + P + ",vid=p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='media'&&p.assets[c.asset].kind==='video'&&!c.twin).sort((a,b)=>a.start-b.start),au=p.tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips)[0];return {at:au.start,d:au.dur,c4:[vid[3].start,vid[3].dur]}}")
    chk(f"[{lang}] the crowd murmur starts on clip 4 and lasts no longer than it", abs(cr["at"] - cr["c4"][0]) < 0.01 and cr["d"] <= cr["c4"][1] + 0.01, cr)
    await E("()=>window.__studio.ui.set({mate:false})"); await pg.wait_for_timeout(300)
    insp2 = await E("()=>{const x=document.querySelector('.workspace > .inspector');return x?getComputedStyle(x).display:'none'}")
    chk(f"[{lang}] agents closed: the clip settings are back", insp2 != "none", insp2)
    # a twin (a cut-out copy) follows its original: move, zoom and look added after
    tw = await E("""async()=>{const S=window.__studio,p=S.editor.project,vid=p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='media'&&p.assets[c.asset].kind==='video').sort((a,b)=>a.start-b.start),o=vid[1];
      let id='';S.actions.run('twin',q=>{const f=JSON.parse(JSON.stringify(q.tracks.flatMap(t=>t.clips).find(c=>c.id===o.id)));f.id='tw'+Date.now();f.twin=o.id;f.track=null;const tr=S.core.addTrack(q,'video');S.core.addClip(q,f,tr.id);id=f.id;});
      S.actions.run('move',q=>{const c=q.tracks.flatMap(t=>t.clips).find(c=>c.id===o.id);c.transform={...c.transform,x:0.3,scale:1.5};c.keyframes={...c.keyframes,rotation:[{t:0,v:0},{t:1,v:20}]};c.effects=[...c.effects,{type:'letterbox',amount:1}];});
      const c=S.core.twinOf?S.core.twinOf(S.editor.project,S.editor.project.tracks.flatMap(t=>t.clips).find(c=>c.id===id)):null;return c?{x:c.transform.x,s:c.transform.scale,kf:Object.keys(c.keyframes),fx:c.effects.map(e=>e.type)}:null}""")
    chk(f"[{lang}] a cut-out copy is drawn with its original's place, moves and effects", tw and tw["x"] == 0.3 and tw["s"] == 1.5 and "rotation" in tw["kf"] and "letterbox" in tw["fx"], tw)
    # piano & violin
    await E("()=>window.__studio.ui.set({rail:'audio',panelOpen:true})"); await pg.wait_for_selector('[data-testid=cm-pianoviolin]', timeout=10000)
    await pg.click('[data-testid=cm-pianoviolin]'); await pg.click('[data-testid=cm-add]')
    ok = True
    try: await pg.wait_for_function("Object.values(" + P + ".assets).some(a=>/72bpm/.test(a.name))", timeout=40000)
    except Exception: ok = False
    chk(f"[{lang}] Piano & violin music is made and added", ok)
    chk(f"[{lang}] no page errors", not errs, errs)
    await ctx.close()
async def main():
    try:
        for _ in range(60):
            try:
                import urllib.request; urllib.request.urlopen(B + "/v1/health", timeout=1); break
            except Exception: await asyncio.sleep(0.25)
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for lang in ("en", "ar"): await run(b, lang)
            await b.close()
    finally: srv.kill()
    print("FAIL" if fails else "PASS"); raise SystemExit(1 if fails else 0)
asyncio.run(main())
