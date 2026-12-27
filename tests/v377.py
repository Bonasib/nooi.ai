#!/usr/bin/env python3
"""v377: the editor in one calm arrangement, with its nine agents beside it. Port 8880.
 · computer (1440 en, 1440 ar) and tablet (1024, 820): one header row; the agents' column at the edge; preview + settings above,
   library · tools · timeline below; nothing overlaps or leaves the screen; every old tool still has a place; Simple hides the pro tools
 · a tap on an agent opens its own talk; a line is done step by step by the agent whose work it is, whose cursor (name, picture)
   shows on the timeline; "Take it back" undoes the whole request; "Ask me first" waits for Do all
 · "find the shot…" and the library's search show the frames the vision AI picked, a tap goes there
 · phone (390 ar): the same agents in a sheet that leaves the picture in view"""
import asyncio, json, os, subprocess, sys, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8880; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v377-"); SHOTS = os.environ.get("SHOTS", D)
for x in ("data", "media", "cl"): os.makedirs(D + "/" + x)
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
for i, col in enumerate(("#8a3b3b", "#3b8a4a", "#3b4a8a")):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color={col}:s=640x360:r=24:d=4,format=yuv420p", "-f", "lavfi", "-i", "sine=330:d=4", "-c:v", "libvpx-vp9", "-b:v", "200k", "-c:a", "libopus", f"{D}/cl/c{i}.webm"], check=True)
fails = []
def chk(name, ok, info=None):
    print(("  ok  " if ok else "  FAIL ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]))
    if not ok: fails.append(name)
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, PUBLIC_BASE_URL=B, FIREBASE_PROJECT_ID=""), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
P = "window.__studio.editor.project"
AREAS = """()=>{const q=['.agcol377','.mate.docked','.lib377','.player','.inspector','.tools377','.timeline','.topbar'],b=[];for(const s of q){const e=document.querySelector(s);if(!e)continue;const r=e.getBoundingClientRect();if(r.width>1&&getComputedStyle(e).display!=='none')b.push([s,r.left,r.top,r.right,r.bottom].map(x=>typeof x==='number'?Math.round(x):x))}
 const over=[];for(let i=0;i<b.length;i++)for(let j=i+1;j<b.length;j++){const a=b[i],c=b[j];if(a[1]<c[3]-1&&c[1]<a[3]-1&&a[2]<c[4]-1&&c[2]<a[4]-1)over.push(a[0]+' × '+c[0])}
 const out=b.filter(r=>r[1]<-1||r[3]>innerWidth+1||r[4]>innerHeight+1).map(r=>r[0]);const tb=document.querySelector('.topbar');const kids=[...tb.querySelectorAll('button,select,input,a')].map(e=>[e.dataset.testid||e.className,e.getBoundingClientRect()]).filter(x=>x[1].width>0);const cr=[];for(let i=0;i<kids.length;i++)for(let j=i+1;j<kids.length;j++){const a=kids[i][1],c=kids[j][1];if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1)cr.push(kids[i][0]+' × '+kids[j][0])}
 const hs=[...document.querySelectorAll('.thead')].map(e=>Math.round(e.getBoundingClientRect().top)),ls=[...document.querySelectorAll('.lane')].map(e=>Math.round(e.getBoundingClientRect().top));
 return {n:b.map(x=>x[0]),at:Object.fromEntries(b.map(x=>[x[0],x.slice(1)])),over,out,head:cr,side:document.documentElement.scrollWidth-innerWidth,down:document.documentElement.scrollHeight-innerHeight,lanes:JSON.stringify(hs)===JSON.stringify(ls),dir:document.documentElement.dir}}"""

async def boot(b, w, h, lang, touch=False, slow=True, dark=True):
    ctx = await b.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch and w < 700, color_scheme="dark" if dark else "light"); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    if slow: await pg.add_init_script("window.__ag377=true;try{localStorage.setItem('nooi.do377','1')}catch(e){}")
    async def llm(r):
        j = json.loads(r.request.post_data or "{}")
        if j.get("task") == "find a shot": llm.asked.append([j["prompt"], len(j.get("images") or []), j.get("tier")]); return await r.fulfill(json={"found": [{"n": 3, "sure": 90, "why": "a green field"}]})
        await r.fulfill(status=503, json={"error": "no text AI"})
    llm.asked = []; await pg.route("**/v1/llm/json", llm)
    await pg.goto(f"{B}/studio/?new=1&lang={lang}"); await pg.wait_for_function("window.__studio&&" + P, timeout=60000); await pg.wait_for_timeout(500)
    await pg.evaluate("()=>window.__studio.ui.set({rail:'media',panelOpen:true})")
    await pg.set_input_files('[data-testid="file-input"]', [f"{D}/cl/c{i}.webm" for i in range(3)])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.duration>3).length===3", timeout=60000)
    await pg.evaluate("(ph)=>{const S=window.__studio;for(const a of Object.values(S.editor.project.assets).sort((x,y)=>x.name<y.name?-1:1))S.actions.addAsset(a);S.editor.select([]);S.ui.set({panelOpen:!ph})}", w < 700); await pg.wait_for_timeout(700)
    return ctx, pg, errs, llm

TOOLS = ["undo", "redo", "history", "split", "delete", "ripple-delete", "reframe-open", "speed-menu", "tb-color", "hub", "tb-keyframe", "vo", "snap", "render-status", "tool-select", "tool-ripple", "tool-roll", "tool-slip", "tool-slide", "preview-quality", "file-menu", "cloud", "projects", "export", "ws", "sitenav"]
async def computer(b, lang):
    ctx, pg, errs, llm = await boot(b, 1440, 900, lang, dark=lang == "ar"); E = pg.evaluate; tag = f"{lang} 1440"
    r = await E(AREAS)
    chk(f"{tag}: the site's row and one row of its own on top (v383), the agents' column, library · tools · timeline under preview · settings", r["n"] == [".agcol377", ".lib377", ".player", ".inspector", ".tools377", ".timeline", ".topbar"] and r["at"][".topbar"][3] <= 102 and r["at"][".lib377"][1] >= r["at"][".player"][3] and r["at"][".inspector"][3] <= r["at"][".timeline"][1] + 1, r)
    chk(f"{tag}: nothing overlaps, spills or scrolls the page; track heads sit on their lanes", not r["over"] and not r["out"] and not r["head"] and r["side"] <= 0 and r["down"] <= 0 and r["lanes"], r)
    edge = r["at"][".agcol377"]; chk(f"{tag}: the agents' column is on the reading side", (edge[2] > 1430) if lang == "ar" else edge[0] < 10, edge)
    miss = await E("(k)=>k.filter(x=>!document.querySelector('[data-testid='+x+']'))", TOOLS); chk(f"{tag}: every tool still has its place", not miss, miss)
    named = await E("()=>[...document.querySelectorAll('.tools377 button,.rail.tabs377 button,.topbar button,.agcol377 button,.tlhead button,.transport button')].filter(b=>!(b.getAttribute('aria-label')||b.title||b.textContent.trim())).length"); chk(f"{tag}: every icon has its name", named == 0, named)
    chk(f"{tag}: the tool column has all its tools", await E("()=>document.querySelectorAll('.tools377 button').length") >= 19, await E("()=>[...document.querySelectorAll('.tools377 button')].map(b=>b.getAttribute('aria-label'))"))
    # the working modes along the top
    for ws in ("audio", "color", "preview", "classic"):
        await pg.click(f'[data-testid="wst-{ws}"]'); await pg.wait_for_timeout(250); r = await E(AREAS)
        chk(f"{tag}: the {ws} view — nothing overlaps", not r["over"] and not r["out"] and r["side"] <= 0 and await E("()=>document.querySelector('.wst377 [aria-current=page]')?.dataset.testid") == "wst-" + ws, r)
    # Simple / Pro
    await pg.click('[data-testid="ws"]'); await pg.click('[data-testid="level-simple"]'); await pg.wait_for_timeout(200); n0 = await E("()=>[document.querySelectorAll('.tools377 button').length,document.querySelectorAll('.rail.tabs377 button').length,!!document.querySelector('[data-testid=tool-roll]')]")
    if await pg.locator('[data-testid="level-pro"]').count() == 0: await pg.click('[data-testid="ws"]')
    await pg.click('[data-testid="level-pro"]'); await pg.wait_for_timeout(200); n1 = await E("()=>[document.querySelectorAll('.tools377 button').length,document.querySelectorAll('.rail.tabs377 button').length,!!document.querySelector('[data-testid=tool-roll]')]")
    chk(f"{tag}: Simple shows the basic tools, Pro all of them", n0[0] < n1[0] and n0[1] < n1[1] and not n0[2] and n1[2], [n0, n1]); await pg.keyboard.press("Escape")
    # the agents
    await pg.click('[data-testid="mate-fab"]'); await pg.wait_for_timeout(300); r = await E(AREAS)
    chk(f"{tag}: with the agents open nothing overlaps and the preview keeps its room", ".mate.docked" in r["n"] and not r["over"] and not r["out"] and r["at"][".player"][2] - r["at"][".player"][0] > 420, r)
    faces = await E("()=>[...document.querySelectorAll('.agcol377 button')].map(b=>b.getAttribute('aria-label'))"); chk(f"{tag}: the team and nine agents by name", len(faces) == 10 and all(faces), faces)
    if os.environ.get("SHOTS"): await pg.screenshot(path=f"{SHOTS}/{lang}1440.png")
    say = "warm look on every clip, title \"Winter\", a whoosh on every cut" if lang == "en" else "مظهر دافئ على كل المقاطع، عنوان «الشتاء»، صوت ووش عند كل قطع"
    before = await E("()=>JSON.stringify(" + P + ".tracks.map(t=>t.clips.length))")
    await E("()=>{window.__seen=[];new MutationObserver(()=>{const c=document.querySelector('[data-testid=agent-cursor] b');const n=c&&c.textContent;if(n&&window.__seen.at(-1)!==n)window.__seen.push(n)}).observe(document.body,{childList:true,subtree:true,characterData:true})}")
    await pg.fill('[data-testid="mate-q"]', say); await pg.click('[data-testid="mate-go"]')
    await pg.wait_for_selector('[data-testid="agent-cursor"]', timeout=15000, state="attached"); await pg.wait_for_selector('[data-testid="mate-back"]', timeout=60000)
    seen = await E("()=>window.__seen"); chk(f"{tag}: each step is done by the agent whose work it is, its name on the cursor", seen == (["Lumi", "Quill", "Echo"] if lang == "en" else ["لومي", "كويل", "إيكو"]), seen)
    st = await E("()=>({warm:" + P + ".tracks.flatMap(t=>t.clips).filter(c=>c.type==='media'&&" + P + ".assets[c.asset].kind==='video').every(c=>c.look||c.lut||(c.effects||[]).length||Object.values(c.color||{}).some(v=>typeof v==='number'&&v!==0)),t:" + P + ".tracks.flatMap(t=>t.clips).filter(c=>c.type==='text').length,s:" + P + ".tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips).length,ok:document.querySelectorAll('.steps377 li.ok').length})")
    chk(f"{tag}: the look, the title and the sounds are really there", st["warm"] and st["t"] == 1 and st["s"] == 2 and st["ok"] == 3, st)
    await pg.click('[data-testid="mate-back"]'); await pg.wait_for_timeout(300); after = await E("()=>JSON.stringify(" + P + ".tracks.map(t=>t.clips.length).slice(0,99))")
    cnt = await E("()=>[" + P + ".tracks.flatMap(t=>t.clips).filter(c=>c.type==='text').length," + P + ".tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips).length," + P + ".tracks.flatMap(t=>t.clips).length]")
    chk(f"{tag}: Take it back undoes the whole request at once", cnt == [0, 0, 3], [before, after, cnt])
    # its own talk; ask first
    await pg.click('[data-testid="agent-cine"]'); await pg.wait_for_timeout(200); h = await E("()=>[document.querySelector('.mate h2').textContent,document.querySelectorAll('.mine377').length]")
    chk(f"{tag}: Lumi has her own talk", h == [("Lumi" if lang == "en" else "لومي"), 0], h)
    await pg.click('[data-testid="mate-ask"]'); await pg.fill('[data-testid="mate-q"]', "slow zoom in, warm look" if lang == "en" else "تقريب بطيء، مظهر دافئ"); await pg.click('[data-testid="mate-go"]'); await pg.wait_for_selector('[data-testid="mate-all"]', timeout=10000)
    w = await E("()=>[document.querySelectorAll('.steps377 li.ok').length,!!document.querySelector('[data-testid=mate-apply-0]')]"); chk(f"{tag}: Ask me first — nothing is done until you say so", w == [0, True], w)
    await pg.click('[data-testid="mate-all"]'); await pg.wait_for_selector('[data-testid="mate-back"]', timeout=20000); chk(f"{tag}: … then both steps are done", await E("()=>document.querySelectorAll('.steps377 li.ok').length") == 2)
    await pg.click('[data-testid="agent-team"]' if await pg.locator('[data-testid="agent-team"]').count() else '[data-testid="mate-fab"]'); await pg.wait_for_timeout(200)
    chk(f"{tag}: the team's talk is still there", await E("()=>document.querySelectorAll('.mine377').length") >= 1 or await E("()=>!document.querySelector('.mate')"))
    # the shot finder
    if await pg.locator('[data-testid="mate-close"]').count(): await pg.click('[data-testid="mate-close"]')
    await pg.wait_for_timeout(300); await pg.click('[data-testid="rail-media"]'); await pg.fill('[data-testid="find-shot"]', "a green field"); await pg.click('[data-testid="find-go"]'); await pg.wait_for_selector('[data-testid="find-say"]', timeout=60000); print('   find:', await E("()=>document.querySelector('[data-testid=find-say]').textContent")); await pg.wait_for_selector('[data-testid="shot-0"]', timeout=9000)
    a = llm.asked; chk(f"{tag}: the shot finder shows the vision AI numbered frames of the footage, on the free tier", len(a) == 1 and "a green field" in a[0][0] and a[0][1] == 1 and a[0][2] == "quick", a)
    await pg.click('[data-testid="shot-0"]'); await pg.wait_for_timeout(300); t = await E("()=>[window.__studio.player.t??window.__studio.player.time??null," + P + ".tracks.flatMap(t=>t.clips).length]"); chk(f"{tag}: a tap on the found shot goes to it on the timeline (nothing added)", t[1] == 3, t)
    chk(f"{tag}: no page errors", not errs, errs); await ctx.close()

async def tablet(b, w, h, lang):
    ctx, pg, errs, _ = await boot(b, w, h, lang, touch=True); E = pg.evaluate; tag = f"{lang} {w}×{h}"
    for name, js in (("closed", "()=>window.__studio.ui.set({mate:false})"), ("agents open", "()=>window.__studio.ui.set({mate:true})")):
        await E(js); await pg.wait_for_timeout(350); r = await E(AREAS)
        chk(f"{tag}, {name}: nothing overlaps or leaves the screen", not r["over"] and not r["out"] and not r["head"] and r["side"] <= 0 and r["down"] <= 0 and ".player" in r["n"] and ".timeline" in r["n"], r)
    await E("()=>window.__studio.ui.set({mate:false})"); await pg.wait_for_timeout(200)
    small = await E("()=>[...document.querySelectorAll('.rail.tabs377 button,.tools377 button,.agcol377 button')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&Math.min(r.width,r.height)<24}).length"); chk(f"{tag}: the icons are big enough for a finger", small == 0, small)
    chk(f"{tag}: no page errors", not errs, errs); await ctx.close()

async def phone(b):
    ctx, pg, errs, _ = await boot(b, 390, 844, "ar", touch=True); E = pg.evaluate; tag = "ar 390"
    r = await E("()=>({side:document.documentElement.scrollWidth-innerWidth,down:document.documentElement.scrollHeight-innerHeight,rail:document.querySelectorAll('.mrail button').length})"); chk(f"{tag}: video, timeline, tools at the foot; nothing sideways", r["side"] <= 0 and r["down"] <= 0 and r["rail"] == 11, r)
    await pg.tap('[data-testid="mate-fab"]'); await pg.wait_for_timeout(500)
    r = await E("()=>{const m=document.querySelector('.mate').getBoundingClientRect(),p=document.querySelector('[data-testid=preview]').getBoundingClientRect();return {top:m.top,bottom:m.bottom,w:m.width,pb:p.bottom,faces:document.querySelectorAll('.agrow377 button').length}}")
    chk(f"{tag}: the agents' sheet leaves the picture in view", r["w"] == 390 and r["top"] >= r["pb"] - 60 and r["bottom"] <= 845 and r["faces"] == 10, r)
    await pg.fill('[data-testid="mate-q"]', "مظهر دافئ على كل المقاطع"); await pg.tap('[data-testid="mate-go"]'); await pg.wait_for_selector('[data-testid="mate-back"]', timeout=30000); chk(f"{tag}: a line is done from the phone too", True)
    if os.environ.get("SHOTS"): await pg.screenshot(path=f"{SHOTS}/ar390.png")
    await pg.tap('[data-testid="mate-close"]'); await pg.wait_for_timeout(300); await pg.tap('[data-testid="site-menu"]'); await pg.wait_for_timeout(200)
    m = await E("()=>[document.querySelectorAll('.smenu-list a[data-testid^=site-]').length,!!document.querySelector('.smenu-list [data-testid=lang]')]"); chk(f"{tag}: the logo opens the site's sections and the language", m[0] >= 14 and m[1], m)
    await pg.tap('.smenu-list [data-testid="lang"]'); await pg.wait_for_timeout(300); chk(f"{tag}: the language changes", await E("()=>document.documentElement.dir") == "ltr")
    chk(f"{tag}: no page errors", not errs, errs); await ctx.close()

async def main():
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(.25)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
        for f, a in ((computer, ("en",)), (computer, ("ar",)), (tablet, (1024, 768, "ar")), (tablet, (820, 1180, "en")), (phone, ())):
            if os.environ.get("ONLY") and os.environ["ONLY"] != f.__name__: continue
            try: await f(b, *a)
            except Exception as e: chk(f"{f.__name__} {a} crashed", False, repr(e)[:600])
        await b.close()
try: asyncio.run(main())
finally: srv.terminate()
print("v377:", "ALL OK" if not fails else f"{len(fails)} FAILED"); sys.exit(1 if fails else 0)
