#!/usr/bin/env python3
"""v380: the simple editor — tools as cards, before / after, a timeline of edits, ready examples. Port 8890.
 · an empty editor opens on an example (never saved as a project until it is changed); every tool opens; free choices are on the
   video at once; the block, the seconds, hide, remove, undo; the brush sends the box that was painted
 · with AI: the price first, the right request for each tool, versions placed on the timeline, a failure said, picked up after a reload
 · an uploaded video is cut where the scene changes; cut, delete, speed; Professional shows the same project
 · computer, tablet and phone, English and Arabic, dark and light: nothing overlaps or leaves the screen"""
import asyncio, json, os, subprocess, sys, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8890; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v380-"); SHOTS = os.environ.get("SHOTS"); ONLY = os.environ.get("ONLY", "")
for x in ("data", "media", "cl"): os.makedirs(D + "/" + x)
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
EX = json.load(open(ROOT + "/lib/ex365.json")); SHOT = [("shot", k) for k in ("xwide", "wide", "medium", "close")] + [("type", k) for k in ("food", "story", "avatar", "product", "ad", "reel")] + [("genre", k) for k in ("western", "documentary", "scifi", "thriller", "musical")] + [("lightdir", k) for k in ("front", "side")]
sub = {}
def clip(out, col, dur=5):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color={col}:s=320x240:r=24:d={dur},drawbox=x=120:y=40:w=80:h=120:color=white@0.8:t=fill,format=yuv420p", "-f", "lavfi", "-i", f"sine=330:d={dur}", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-b:v", "200k", "-c:a", "libopus", out], check=True)
for i, (g, k) in enumerate(SHOT): n = EX[g][k].replace(".mp4", ".webm"); sub.setdefault(g, {})[k] = n; clip(f"{D}/media/{n}", "0x%02x%02x%02x" % ((i * 67) % 200 + 30, (i * 131) % 200 + 30, (i * 29) % 200 + 30))
json.dump(sub, open(D + "/ex.json", "w")); clip(D + "/media/made1.webm", "0x22aa44", 9)
for i, c in enumerate(("0xc03030", "0x30c050", "0x3050c0")): clip(f"{D}/cl/p{i}.webm", c, 3)
subprocess.run(["ffmpeg", "-v", "error", "-y", *sum([["-i", f"{D}/cl/p{i}.webm"] for i in range(3)], []), "-filter_complex", "[0:v][0:a][1:v][1:a][2:v][2:a]concat=n=3:v=1:a=1[v][a]", "-map", "[v]", "-map", "[a]", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-c:a", "libopus", f"{D}/cl/three.webm"], check=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=orange:s=200x200", "-frames:v", "1", f"{D}/cl/pic.png"], check=True)
fails = []
def chk(name, ok, info=None):
    print(("  ok  " if ok else "  FAIL ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]), flush=True)
    if not ok: fails.append(name)
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, PUBLIC_BASE_URL=B, FIREBASE_PROJECT_ID="", EX365_FILE=D + "/ex.json", EX365_DELAY_MS="1"), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
T = lambda x: f'[data-testid="{x}"]'
ST = "()=>{const p=window.__studio.editor.project,r=p.room380||{edits:[],tracks:[]},all=p.tracks.flatMap(t=>t.clips);return{edits:r.edits.map(e=>({tool:e.tool,s:e.s,e:e.e,cur:e.cur,vers:e.vers.length,opt:e.opt,hidden:!!e.hidden,dirty:!!e.dirty,clip:all.find(c=>c.id===e.clip)||null})),tracks:r.tracks.length,demo:r.demo||null,kept:!!r.kept,cuts:(p.tracks.filter(t=>t.kind==='video').at(-1)||{clips:[]}).clips.map(c=>[+c.start.toFixed(2),+c.dur.toFixed(2),c.speed]),w:p.width,h:p.height,fps:p.fps,name:p.name,past:window.__studio.editor.past.length}}"
LAY = """()=>{const vis=e=>{const r=e.getBoundingClientRect();return r.width>1&&r.height>1&&getComputedStyle(e).visibility!=='hidden'};const q=s=>[...document.querySelectorAll(s)].filter(vis);const R=e=>e.getBoundingClientRect();
 const boxes=['.topbar','.r380side','.r380head','.r380stage','.r380ex','.r380scr','.r380tr'].map(s=>[s,q(s)[0]]).filter(x=>x[1]).map(([s,e])=>[s,R(e)]);const over=[];for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i][1],b=boxes[j][1];if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)over.push(boxes[i][0]+' × '+boxes[j][0])}
 const out=boxes.filter(([,r])=>r.left<-1||r.right>innerWidth+1||r.bottom>innerHeight+1).map(x=>x[0]);
 const cut=q('.topbar > *,.topbar .tright > *,.r380head > *,.r380tr > *').filter(e=>{const p=R(e.closest('.topbar,.r380head,.r380tr')),r=R(e);return r.left<p.left-1||r.right>p.right+1}).map(e=>e.dataset.testid||e.className);
 const sib=(s)=>{const l=q(s).map(R);let n=0;for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++)if(l[i].left<l[j].right-1&&l[j].left<l[i].right-1&&l[i].top<l[j].bottom-1&&l[j].top<l[i].bottom-1)n++;return n};
 return {over,out,cut,sib:[sib('.topbar > *'),sib('.r380head > *'),sib('.r380tr > *'),sib('.r380grid > *')],side:document.documentElement.scrollWidth-innerWidth,down:document.documentElement.scrollHeight-innerHeight,raw:(document.body.innerText.match(/r380\\.[a-z.A-Z0-9]+/g)||[]),noname:q('.r380 button').filter(b=>!(b.getAttribute('aria-label')||b.title||b.textContent.trim())).length}}"""
clean = lambda r: not r["over"] and not r["out"] and not r["cut"] and not any(r["sib"]) and r["side"] <= 0 and r["down"] <= 0 and not r["raw"] and not r["noname"]

async def boot(b, w, h, lang, dark=True, touch=False, q=""):
    ctx = await b.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch and w < 700, color_scheme="dark" if dark else "light"); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__nooiDevUser='u%d'" % (time.time_ns() // 1000 % 10**9))   # (a new account each time: it has no projects of its own)
    await pg.add_init_script("try{if(!localStorage.getItem('nooi-studio-ui'))localStorage.setItem('nooi-studio-ui',JSON.stringify({level:'simple',theme:'%s'}))}catch(e){}" % ("dark" if dark else "light"))
    await pg.goto(f"{B}/studio/?lang={lang}{q}"); await pg.wait_for_function("window.__studio&&document.querySelector('[data-testid=room380]')", timeout=60000); return ctx, pg, errs
async def example(pg): await pg.wait_for_function("(window.__studio.editor.project.room380?.edits.length||0)>=4", timeout=60000); await pg.wait_for_timeout(700)
async def shot(pg, n):
    if SHOTS: await pg.screenshot(path=f"{SHOTS}/{n}.png")

async def edits(b):
    ctx, pg, errs = await boot(b, 1440, 900, "en"); E = pg.evaluate; await example(pg); s = await E(ST)
    chk("an empty editor opens on an example with its edits on the timeline", s["demo"] == "oldtown" and len(s["edits"]) == 4 and all(e["clip"] for e in s["edits"]) and len(s["cuts"]) == 3 and await pg.locator(".r380edit").count() == 4, s)
    await pg.wait_for_timeout(2500); chk("an example nobody changed isn't saved as a project", not await E("()=>localStorage.getItem('nooi-studio-last')") and not s["kept"])
    chk("before and after are both shown", await pg.locator(T("r380-before")).count() == 1 and await pg.locator(T("r380-final")).count() == 1)
    px = "()=>['preview','r380-before'].map(id=>{const c=document.querySelector(`[data-testid=${id}]`),k=document.createElement('canvas');k.width=k.height=8;const x=k.getContext('2d');x.drawImage(c,0,0,8,8);return [...x.getImageData(0,0,8,8).data].filter((_,i)=>i%4<3)})"
    await E("()=>window.__studio.player.seek(7)"); await pg.wait_for_timeout(1500); a, z = await E("()=>new Promise(r=>requestAnimationFrame(()=>r((" + px + ")())))"); d = sum(abs(x - y) for x, y in zip(a, z)) / max(1, len(a)); chk("the two pictures differ where there is an edit", d > 4 and sum(z) > 0, [d, a[:6], z[:6]])
    # every example
    for x in await E("()=>[...document.querySelectorAll('.r380ex button')].map(b=>b.dataset.testid)"):
        await pg.click(T(x)); await pg.wait_for_function("(id)=>window.__studio.editor.project.room380?.demo===id&&!document.querySelector('.r380ex .spin292')", arg=x[3:], timeout=30000); s = await E(ST); chk(f"example {x}: opens with every edit placed", len(s["edits"]) >= 4 and all(e["clip"] for e in s["edits"]), s)
    # every tool opens, with its choices, its seconds and a way back
    from_ = await E("()=>[...document.querySelectorAll('.r380grid button')].map(b=>b.dataset.testid)"); chk("eleven tools", len(from_) == 11, from_)
    for t in from_:
        n0 = len((await E(ST))["edits"]); await pg.click(T(t)); await pg.wait_for_selector(T("r380-panel")); await pg.wait_for_timeout(150); s = await E(ST); r = await E(LAY); e = s["edits"][-1]
        free = t[8:] in ("light", "camera", "angle", "look"); chk(f"{t}: opens" + (", its first free choice is on the video" if free else ", waiting for a choice"), len(s["edits"]) == n0 + 1 and bool(e["clip"]) == free and clean(r), [e, r])
        await pg.click(T("r380-back")); await pg.wait_for_timeout(80); s = await E(ST); chk(f"{t}: leaving it " + ("keeps the edit" if free else "leaves no empty block"), len(s["edits"]) == n0 + (1 if free else 0))
        if free: await pg.keyboard.press("Control+z"); await pg.wait_for_timeout(60)
    # one free edit from the start to the end
    await pg.click(T("ex-chef")); await pg.wait_for_function("window.__studio.editor.project.room380?.demo==='chef'"); await pg.wait_for_timeout(500); await pg.click(T("cut-1")); await pg.click(T("cut-close")); await E("()=>window.__studio.player.seek(5.5)"); await pg.click(T("tool380-light"))
    for c in ("rembrandt", "campfire", "cyberpunk"): await pg.click(T("ch-" + c))
    s = await E(ST); e = s["edits"][-1]; chk("trying three lights leaves one version: the last", e["vers"] == 1 and e["clip"]["rig"]["setup"] == "cyberpunk" and e["clip"]["start"] >= 5, e); chk("a changed example becomes your project", s["kept"])
    await pg.fill(T("r380-to"), "8"); await pg.press(T("r380-to"), "Enter"); e = (await E(ST))["edits"][-1]; chk("typed seconds move the edit", abs(e["clip"]["start"] + e["clip"]["dur"] - 8) < .06, e["clip"])
    bx = await pg.locator(".r380edit.on .g.r").bounding_box(); await pg.mouse.move(bx["x"] + 5, bx["y"] + 20); await pg.mouse.down(); await pg.mouse.move(bx["x"] + 65, bx["y"] + 20, steps=5); await pg.mouse.up(); e2 = (await E(ST))["edits"][-1]; chk("its edge can be dragged", e2["clip"]["dur"] > e["clip"]["dur"] + .3 and e2["clip"]["start"] + e2["clip"]["dur"] <= 10.05, [e["clip"]["dur"], e2["clip"]["dur"]])
    await pg.click(T("r380-hide")); chk("hidden: off the video, still on the timeline", not (await E(ST))["edits"][-1]["clip"] and await pg.locator(".r380edit.off").count() == 1); await pg.click(T("r380-hide")); chk("… and back", bool((await E(ST))["edits"][-1]["clip"]))
    await pg.click(T("r380-back")); await pg.click(T("tool380-camera")); h0 = (await E(ST))["past"]; rg = pg.locator(T("r380-amount") + " input"); await rg.scroll_into_view_if_needed(); b0 = await rg.bounding_box(); await pg.mouse.move(b0["x"] + 40, b0["y"] + 8); await pg.mouse.down(); await pg.mouse.move(b0["x"] + b0["width"] - 20, b0["y"] + 8, steps=12); await pg.mouse.up(); s = await E(ST); k = s["edits"][-1]["clip"]["keyframes"]["scale"]; chk("the amount slider changes the move, in one step of the history", k[1]["v"] > 1.35 and s["past"] == h0 + 1, [k, h0, s["past"]])
    n = len(s["edits"]); await pg.keyboard.press("Delete") if await E("()=>document.activeElement.blur()||true") else None; chk("Delete removes the picked edit", len((await E(ST))["edits"]) == n - 1); await pg.keyboard.press("Control+z"); chk("undo brings it back", len((await E(ST))["edits"]) == n)
    await pg.click(T("r380-edits")); chk("the list of edits", await pg.locator(".r380pop li").count() == n); await pg.keyboard.press("Escape"); await pg.click(T("r380-compare")); chk("only the result", await pg.locator(T("r380-before")).count() == 0); await pg.click(T("r380-compare"))
    # cuts
    await E("()=>window.__studio.player.seek(2)"); await pg.click(T("r380-cut")); s = await E(ST); chk("Cut here splits the video only; edits stay whole", len(s["cuts"]) == 4 and len(s["edits"]) == n, s["cuts"]); await pg.click(T("cut-sp-2")); s = await E(ST); chk("a cut's speed", any(c[2] == 2 for c in s["cuts"]), s["cuts"]); await pg.click(T("cut-del")); s = await E(ST); chk("a deleted cut closes its gap", len(s["cuts"]) == 3 and s["cuts"][1][0] == s["cuts"][0][1], s["cuts"])
    # the free tools under them, and the professional editor on the same project
    for m in await E("()=>[...document.querySelectorAll('.r380more button')].map(b=>b.dataset.testid)"):
        await pg.click(T(m)); await pg.wait_for_timeout(120); r = await E(LAY); chk(f"{m}: opens in the side", await pg.locator(".r380pnl .panel").count() == 1 and clean(r), r); await pg.click(T("r380-pback"))
    n = len((await E(ST))["edits"]); clips = await E("()=>window.__studio.editor.project.tracks.flatMap(t=>t.clips).length"); await pg.click(T("lv-pro")); await pg.wait_for_selector(".workspace.w377"); chk("Professional shows the same clips, the edits above the video", await pg.locator(".timeline .clip").count() == clips); await pg.click(T("lv-simple")); await pg.wait_for_selector(T("room380")); chk("… and Simple again with every edit", await pg.locator(".r380edit").count() == n)
    for x in ("mine", "how"): await pg.click(T("r380-tab-" + x)); await pg.wait_for_timeout(300); r = await E(LAY); chk(f"the {x} page", await pg.locator(T("r380-" + x)).count() == 1 and clean(r), r); await shot(pg, "en1440-" + x)
    await pg.click(T("r380-start")); await pg.click(T("r380-export")); chk("Export opens", await pg.locator('[role="dialog"]').count() >= 1); chk("no page errors", not errs, errs); await ctx.close()

async def ai(b):
    ctx, pg, errs = await boot(b, 1280, 800, "ar"); E = pg.evaluate; await example(pg); asked = []; jobs = {}; quotes = []; mode = {"fail": False, "hold": False}
    async def quote(r): quotes.append(json.loads(r.request.post_data)); await r.fulfill(json={"total": 30, "secs": 5, "parts": 1, "ready": True, "short": False})
    async def flat(r): quotes.append(json.loads(r.request.post_data)); await r.fulfill(json={"cost": 8})
    async def job(r):
        u = r.request.url
        if r.request.method == "POST": j = json.loads(r.request.post_data); i = f"jb{len(asked)}"; asked.append(j); jobs[i] = {"id": i, "kind": j["kind"], "status": "rendering", "progress": .4, "title": j.get("title"), "r380": j["meta"].get("r380")}; return await r.fulfill(json=jobs[i])
        if u.endswith("/v1/jobs"): return await r.fulfill(json={"jobs": list(jobs.values())})
        j = dict(jobs[u.split("/")[-1]]);
        if not mode["hold"]: j.update({"status": "failed", "error": "The engine said no", "errorAr": "رفض المحرك"} if mode["fail"] else {"status": "done", "url": "/media/made1.webm", "progress": 1}); jobs[j["id"]] = j
        await r.fulfill(json=j)
    await pg.route("**/v1/edit135/quote", quote); await pg.route("**/v1/jobs/quote", flat); await pg.route("**/v1/jobs", job); await pg.route("**/v1/jobs/jb*", job)
    async def make(tool, *do, n=1):
        await E("()=>window.__studio.player.seek(0.1)"); await pg.click(T("tool380-" + tool)); k = len(asked)
        for x in do: await x()
        await pg.wait_for_function("()=>{const b=document.querySelector('[data-testid=r380-go]');return b&&!b.disabled}", timeout=8000); price = await pg.locator(T("r380-price")).inner_text(); await pg.click(T("r380-go")); await pg.wait_for_timeout(400)
        return asked[k:], price
    c = lambda x: (lambda: pg.click(T(x)))
    a, price = await make("light", c("mode-ai"), c("ch-neon")); m = a[0]["meta"]; await pg.wait_for_function("()=>window.__studio.editor.project.room380.edits.at(-1).vers.length>0", timeout=15000); s = await E(ST); e = s["edits"][-1]
    chk("relight with AI: the price, the words and the seconds are sent", price == "30" and "نيون" in a[0]["prompt"] and m["edit135"]["from"] == e["s"] and m["edit135"]["to"] == e["e"] and m["edit135"]["eng"] == "real" and m["r380"]["e"], [a, price])
    chk("the result is a version on the timeline, at the same moment of the new file", e["clip"] and e["clip"]["asset"] == "j_jb0" and abs(e["clip"]["in"] - e["s"]) < .01 and e["clip"]["muted"], e)
    chk("the free version is still there to go back to", e["vers"] == 2 and await pg.locator(".r380vers button").count() == 2); await shot(pg, "ar1280-ai"); await pg.click(T("ver-1")); chk("… one tap", "rig" in (await E(ST))["edits"][-1]["clip"]); await pg.click(T("r380-back"))
    a, _ = await make("angle", c("mode-ai"), c("ch-left34")); chk("another angle: its name goes to the server", a[0]["meta"]["edit135"].get("angle") == "left34", a); await pg.click(T("r380-back"))
    a, _ = await make("camera", c("mode-ai"), c("ch-orbit"), lambda: pg.select_option(T("r380-n"), "2")); chk("two versions: two jobs, the camera's own words", len(a) == 2 and a[0]["meta"]["ae359"] == "camera" and "تدور" in a[0]["prompt"], a); await pg.click(T("r380-back"))
    async def paint():
        chk("the brush waits for paint", await pg.locator(T("r380-go")).is_disabled()); await pg.click(T("who-made")); q = await pg.locator(T("r380-brush")).bounding_box(); await pg.mouse.move(q["x"] + q["width"] * .4, q["y"] + q["height"] * .3); await pg.mouse.down(); await pg.mouse.move(q["x"] + q["width"] * .6, q["y"] + q["height"] * .6, steps=8); await pg.mouse.up(); await shot(pg, "ar1280-brush")
    a, _ = await make("brush", paint, c("ch-cat")); ar = a[0]["meta"]["edit135"].get("area") or []; chk("the brush sends the box around the paint", len(ar) == 4 and .25 < ar[0] < .42 and .12 < ar[1] < .3 and .2 < ar[2] < .5 and "eng" not in a[0]["meta"]["edit135"], a); await pg.click(T("r380-back"))
    async def pic(): await pg.set_input_files(T("r380-pic-in"), D + "/cl/pic.png"); await pg.wait_for_selector(".r380pics2 img", timeout=15000); chk("a person's photo needs consent first", await pg.locator(T("r380-go")).is_disabled()); await pg.check(T("r380-consent"))
    a, _ = await make("person", pic); chk("swap a person: the photo and its name in the words", a[0]["inputs"]["vRef1"].startswith("/media/") and a[0]["meta"]["refs130"] == [{"slot": "vRef1", "tag": "p1"}] and "#p1" in a[0]["prompt"], a); await pg.click(T("r380-back"))
    mode["fail"] = True; a, _ = await make("place", lambda: pg.fill(T("r380-words"), "مكتبة قديمة")); await pg.wait_for_selector(T("r380-bad"), timeout=15000); chk("your own words are sent; a failure is said in Arabic", "مكتبة قديمة" in a[0]["prompt"] and "رفض المحرك" in await pg.locator(T("r380-bad")).inner_text(), a); mode["fail"] = False; await pg.click(T("r380-back"))
    # being made while the page closes → picked up again
    mode["hold"] = True; a, _ = await make("outfit", c("ch-suit")); await pg.wait_for_selector(T("r380-making")); await shot(pg, "ar1280-making"); await pg.wait_for_timeout(1500); mode["hold"] = False; await pg.reload(); await pg.wait_for_function("()=>window.__studio?.editor.project.room380?.edits.some(e=>e.tool==='outfit'&&e.vers.length)", timeout=45000); chk("a job started before a reload is put in place after it", True)
    # upscale on your own video
    await pg.set_input_files(T("up-in"), D + "/cl/three.webm"); await pg.wait_for_function("()=>!window.__studio.editor.project.room380?.demo&&!document.querySelector('[data-testid=r380-busy]')&&document.querySelectorAll('.r380cuts li').length===3", timeout=60000)
    a, price = await make("upscale", c("ch-4x")); chk("upscale: the whole file, 4×, its flat price", a[0]["kind"] == "finish" and a[0]["meta"]["tool"] == "upscale" and a[0]["meta"]["opt"]["scale"] == "4x" and a[0]["inputs"]["fin"].startswith("/media/") and price == "8", a); await pg.click(T("r380-back"))
    a, _ = await make("fps", c("ch-60")); await pg.wait_for_function("()=>window.__studio.editor.project.fps===60", timeout=15000); chk("smoother motion: 60 fps asked for, and the project plays at 60", a[0]["meta"]["tool"] == "interp" and a[0]["meta"]["fps"] == 60)
    chk("no page errors", not errs, errs); await ctx.close()

async def upload(b):
    ctx, pg, errs = await boot(b, 1280, 800, "en", q="&new=1"); E = pg.evaluate; await pg.wait_for_selector(T("up-big")); r = await E(LAY); chk("a new project waits for a video", clean(r) and await pg.locator(T("tool380-light")).is_disabled(), r); await shot(pg, "en1280-empty")
    await pg.set_input_files(T("up-big-in"), D + "/cl/three.webm"); await pg.wait_for_function("()=>document.querySelectorAll('.r380cuts li').length===3&&!document.querySelector('[data-testid=r380-busy]')", timeout=60000); s = await E(ST)
    chk("an uploaded video is cut where the scene changes, in its own shape", [round(c[0]) for c in s["cuts"]] == [0, 3, 6] and abs(s["w"] / s["h"] - 4 / 3) < .01, s); await pg.click(".toast button"); chk("Undo on the message puts it back in one piece", len((await E(ST))["cuts"]) == 1)
    await pg.click(T("tool380-place")); s = await E(ST); chk("a tool that may cross cuts takes five seconds", abs(s["edits"][-1]["e"] - s["edits"][-1]["s"] - 5) < .1, s["edits"]); chk("no page errors", not errs, errs); await ctx.close()

async def sizes(b):
    for w, h, lang, dark in ((1440, 900, "ar", True), (1054, 761, "ar", True), (1054, 761, "en", False), (1920, 1080, "en", True), (1024, 768, "ar", False), (820, 1180, "en", True), (390, 844, "ar", True), (390, 844, "en", False), (360, 740, "ar", True)):
        ctx, pg, errs = await boot(b, w, h, lang, dark, w < 1025); E = pg.evaluate; await example(pg); tag = f"{lang} {w}×{h} {'dark' if dark else 'light'}"; r = await E(LAY); chk(f"{tag}: nothing overlaps or leaves the screen", clean(r), r); await shot(pg, f"{lang}{w}-1")
        await pg.click(T("tool380-light")); await pg.wait_for_timeout(300); r = await E(LAY); v = await E("()=>{const p=document.querySelector('[data-testid=preview]').getBoundingClientRect(),l=document.querySelector('.r380cuts').getBoundingClientRect(),c=document.querySelector('.r380tile').getBoundingClientRect();return [p.height,l.top>0&&l.bottom<=innerHeight,c.top<innerHeight-30]}"); chk(f"{tag}: a tool's choices, the picture and the timeline are in view together", clean(r) and v[0] > 60 and v[1] and v[2], [r, v]); await shot(pg, f"{lang}{w}-2")
        for x in ("mine", "how"): await pg.click(T("r380-tab-" + x)); await pg.wait_for_timeout(200); r = await E(LAY); chk(f"{tag}: {x}", clean(r), r); await shot(pg, f"{lang}{w}-{x}")
        if w < 1025: await pg.click(T("r380-tab-edit")); small = await E("()=>[...document.querySelectorAll('.r380 button')].filter(b=>{const r=b.getBoundingClientRect();return r.width>1&&!b.closest('.r380line')&&Math.min(r.width,r.height)<24}).map(b=>b.dataset.testid||b.className)"); chk(f"{tag}: buttons are big enough for a finger", not small, small)
        chk(f"{tag}: no page errors", not errs, errs); await ctx.close()

async def main():
    for _ in range(160):
        try:
            if json.load(urllib.request.urlopen(B + "/v1/examples365", timeout=1)).get("lightdir"): break
        except Exception: pass
        time.sleep(.25)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
        for f in (edits, ai, upload, sizes):
            if ONLY and f.__name__ not in ONLY.split(","): continue
            print("·", f.__name__)
            try: await f(b)
            except Exception as e:
                if SHOTS:
                    for c in b.contexts:
                        for q in c.pages: await q.screenshot(path=f"{SHOTS}/crash.png")
                chk(f"{f.__name__} crashed", False, repr(e)[:600])
        await b.close()
try: asyncio.run(main())
finally: srv.terminate()
print("v380:", "ALL OK" if not fails else f"{len(fails)} FAILED"); sys.exit(1 if fails else 0)
