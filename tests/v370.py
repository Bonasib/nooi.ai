# v370: Split into layers in nooi Studio — the things in a picture found on the device, each on a layer of its own exactly where it was,
# what was behind them filled in; erase, replace with a picture, change with words (the engine stood in), the depth option; and a
# thing followed through a clip (its layer, the clip without it, a picture in its place). Computer and Arabic phone.
import asyncio, base64, io, json, os, random, subprocess, tempfile, time, urllib.request
from PIL import Image, ImageDraw, ImageChops
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8872; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v370-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
SH = os.environ.get("SHOTS"); fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]), flush=True)
    if not ok: fails.append(name)
def png(im): b = io.BytesIO(); im.save(b, "PNG"); return b.getvalue()
random.seed(5)
def wall(w=900, h=600):   # a plain textured wall
    im = Image.effect_noise((w, h), 14).convert("L"); return Image.merge("RGB", [im.point(lambda v, k=k: max(0, min(255, k + (v - 128) // 2))) for k in (205, 196, 170)])
def ball(d, x, y, r, c): d.ellipse([x - r, y - r, x + r, y + r], fill=c, outline=tuple(int(v * .55) for v in c), width=5)
base = wall(); im = base.copy(); d = ImageDraw.Draw(im); ball(d, 200, 230, 95, (214, 40, 40)); ball(d, 700, 190, 80, (30, 90, 200)); d.rectangle([390, 340, 560, 520], fill=(30, 140, 70), outline=(12, 70, 30), width=6)
open(D + "/pic.png", "wb").write(png(im)); s2 = Image.new("RGB", (500, 500), "white"); dd = ImageDraw.Draw(s2); dd.polygon([(250, 30), (470, 460), (30, 460)], fill=(150, 40, 190)); open(D + "/tri.png", "wb").write(png(s2)); open(D + "/media/tri370.png", "wb").write(png(s2))
os.makedirs(D + "/fr"); vb = wall(640, 360)
for i in range(36): f = vb.copy(); ball(ImageDraw.Draw(f), 130 + i * 9, 170 + (i % 12), 48, (235, 120, 20)); f.save(f"{D}/fr/{i:03}.png")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", "24", "-i", D + "/fr/%03d.png", "-c:v", "libvpx-vp9", "-b:v", "3M", "-deadline", "realtime", D + "/clip.webm"], check=True)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "RENDER_", "MINIMAX", "WHISPER"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
for _ in range(60):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.3)
P = "window.__studio.editor.project"
SHOT = "async(t)=>{const X=window.__studio,pl=X.player.current||X.player;pl.pause();pl.seek(t);for(let i=0;i<100;i++){await new Promise(r=>setTimeout(r,i?100:350));if(!pl.clock?.waitPic)break}pl.render&&pl.render();const c=document.querySelector('.stage canvas');return c.toDataURL('image/png').split(',')[1]}"
async def shot(pg, t, name=None):
    im = Image.open(io.BytesIO(base64.b64decode(await pg.evaluate(SHOT, t)))).convert("RGB")
    if SH and name: im.save(f"{SH}/{name}.png")
    return im
red = lambda r, g, b: r > 150 and g < 90 and b < 90
orange = lambda r, g, b: r > 190 and 80 < g < 160 and b < 80
purple = lambda r, g, b: r > 110 and g < 90 and b > 140
green = lambda r, g, b: g > 100 and r < 80 and b < 110
def spot(im, f):
    w, h = im.size; px = im.load(); xs = [(x, y) for x in range(0, w, 3) for y in range(0, h, 3) if f(*px[x, y])]
    return (round(sum(x for x, _ in xs) / len(xs) / w, 3), round(sum(y for _, y in xs) / len(xs) / h, 3), round(len(xs) * 9 / w / h, 4)) if len(xs) > 6 else None
CL = "()=>window.__studio.editor.project.tracks.flatMap((t,i)=>t.clips.map(c=>({i,id:c.id,name:c.name,bg:!!(c.split&&c.split.bg),g:c.split&&c.split.g,start:c.start,dur:c.dur,lay:c.lay&&c.lay.z,follow:!!c.follow})))"
async def one(pw, lang, w, h, phone):
    b = await pw.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"]); c = await b.new_context(viewport={"width": w, "height": h}, locale=lang, has_touch=phone, is_mobile=phone); pg = await c.new_page(); errs = []; tag = f"[{lang} {w}] "
    pg.on("pageerror", lambda e: errs.append(str(e)[:200])); jobs = {}
    async def r_scan(rt): await rt.fulfill(json={"items": [{"id": "i1", "kind": "object", "name": "كرة حمراء" if lang == "ar" else "Red ball", "en": "a red ball", "box": [.115, .22, .215, .33]}, {"id": "i2", "kind": "place", "name": "wall", "box": [0, 0, 1, 1]}]})
    async def r_jobs(rt):
        q = rt.request
        if q.url.endswith("/quote"): return await rt.fulfill(json={"cost": 5})
        if q.method == "POST": j = json.loads(q.post_data); i = f"j{len(jobs)}"; jobs[i] = j; return await rt.fulfill(json={"id": i, "kind": "image", "status": "queued"})
        i = q.url.split("?")[0].split("/")[-1]; await rt.fulfill(json={"jobs": []} if i not in jobs else {"id": i, "kind": "image", "status": "done", "resultUrl": "/media/tri370.png", "url": "/media/tri370.png"})
    await pg.route("**/v1/scan136", r_scan); await pg.route("**/v1/jobs**", r_jobs); await pg.route("**/v1/jobs/**", r_jobs)
    async def fresh(f):
        await pg.goto(f"{B}/studio/?new=1&lang={lang}"); await pg.wait_for_function("window.__studio&&window.__studio.editor.project", timeout=40000); await pg.wait_for_timeout(600)
        await pg.evaluate("()=>window.__studio.ui.set({rail:'media',panelOpen:true})"); await pg.set_input_files("input[type=file][accept*=image]", D + "/" + f); await pg.wait_for_function("(n)=>Object.values(window.__studio.editor.project.assets).some(a=>a.name.startsWith(n)&&a.w)", arg=f.split(".")[0], timeout=30000); await pg.wait_for_timeout(1200)
        await pg.evaluate("(v)=>{const S=window.__studio,a=Object.values(S.editor.project.assets)[0];S.editor.run('t',p=>{p.width=a.w>800?900:1280;p.height=a.w>800?600:720});S.actions.addAsset(a,0);S.editor.select([S.editor.project.tracks.flatMap(t=>t.clips)[0].id]);const pl=S.player.current||S.player;pl.pause();pl.seek(.75);S.ui.set(s=>({rail:'stock',panelOpen:true,sub:{...s.sub,stock:'split'}}))}")
        await pg.wait_for_selector("[data-testid=sp-look]")
    async def idle(): await pg.wait_for_timeout(250); await pg.wait_for_function("!document.querySelector('[data-testid=sp-busy]')", timeout=400000)
    async def pickname(n): await pg.locator("[data-testid=sp-thing]", has_text=n).first.click()
    await fresh("pic.png"); same0 = await shot(pg, 1); await pg.click("[data-testid=sp-look]"); await pg.wait_for_selector("[data-testid=sp-stage]", timeout=200000); await idle()
    red_n = "كرة حمراء" if lang == "ar" else "Red ball"; await pg.wait_for_function("(n)=>[...document.querySelectorAll('[data-testid=sp-thing]')].some(e=>e.textContent.includes(n))", arg=red_n, timeout=60000)
    names = await pg.locator("[data-testid=sp-thing]").all_text_contents(); chk(tag + "the three things are found and the site's AI names one; the wall isn't a thing", len(names) == 3 and sum(red_n in x for x in names) == 1, names)
    if SH: await pg.screenshot(path=f"{SH}/{lang}-found.png")
    ov = await pg.evaluate("()=>{const e=document.querySelector('[data-testid=sp370]');const r=e.getBoundingClientRect();return {page:document.documentElement.scrollWidth-innerWidth,out:[...e.querySelectorAll('button,textarea,label,canvas')].filter(x=>{const q=x.getBoundingClientRect();return q.width&&(q.left<r.left-2||q.right>r.right+2)}).map(x=>x.textContent.slice(0,30)),noname:[...e.querySelectorAll('button')].filter(x=>!(x.textContent.trim()||x.getAttribute('aria-label'))).length}}"); chk(tag + "nothing sticks out of the panel, every button has a name", ov["page"] <= 0 and not ov["out"] and not ov["noname"], ov)
    # everything on its own layer: the picture looks the same, and with the layers hidden only the wall is left
    await pg.click("[data-testid=sp-layers]"); await idle(); L = await pg.evaluate(CL); one_g = len({x["g"] for x in L}) == 1
    chk(tag + "each thing is a clip above the filled background, same time", len(L) == len(names) + 1 and one_g and [x["bg"] for x in L].count(True) == 1 and max(L, key=lambda x: x["i"])["bg"] and all(x["start"] == 0 and abs(x["dur"] - L[0]["dur"]) < .001 for x in L), L)
    same1 = await shot(pg, 1, f"{lang}-same"); df = ImageChops.difference(same0, same1).convert("L"); hist = df.histogram(); far = sum(hist[40:]) / sum(hist); chk(tag + "put together, the layers look like the picture", far < .012, round(far, 4))
    await pg.evaluate("()=>window.__studio.editor.run('hide',p=>{for(const t of p.tracks)for(const c of t.clips)if(!c.split.bg)c.opacity=0})"); wal = await shot(pg, 1, f"{lang}-behind"); chk(tag + "what was behind them is wall", not spot(wal, red) and not spot(wal, green) and not spot(wal, lambda r, g, b: b > 150 and r < 90), [spot(wal, red), spot(wal, green)])
    await pg.evaluate("()=>{const e=window.__studio.editor;e.undo();const c=e.project.tracks.flatMap(t=>t.clips).find(c=>/ball|كرة/i.test(c.name));e.run('mv',p=>{for(const t of p.tracks)for(const x of t.clips)if(x.id===c.id)x.transform.x+=.3})}"); mvd = spot(await shot(pg, 1), red); was = spot(same0, red); chk(tag + "a layer moves on its own", mvd and was and abs(mvd[0] - was[0] - .3) < .02, [was, mvd])
    if not phone:
        n = await pg.evaluate("window.__studio.editor.past.length"); await pg.evaluate("()=>{const e=window.__studio.editor;e.undo();e.undo()}"); chk(tag + "one undo brings the picture back", len(await pg.evaluate(CL)) == 1 and not spot(ImageChops.difference(same0, await shot(pg, 1)), lambda r, g, b: r + g + b > 120), await pg.evaluate(CL))
        await pg.evaluate("()=>{const e=window.__studio.editor;e.select([e.project.tracks.flatMap(t=>t.clips)[0].id])}"); await pg.wait_for_selector("[data-testid=sp-thing]")
        await pickname(red_n); await pg.click("[data-testid=sp-erase]"); await idle(); x = await shot(pg, 1); chk(tag + "erase: only the red ball goes", not spot(x, red) and bool(spot(x, green)) and len(await pg.evaluate(CL)) == 1, spot(x, red)); await pg.evaluate("()=>{const e=window.__studio.editor;e.undo();e.select([e.project.tracks.flatMap(t=>t.clips)[0].id])}"); await pg.wait_for_selector("[data-testid=sp-thing]"); await pg.wait_for_timeout(300)
        if not await pg.locator("[data-testid=sp-thing][aria-pressed=true]").count(): await pickname(red_n)
        await pg.set_input_files("[data-testid=sp-pic]", D + "/tri.png"); await idle(); x = await shot(pg, 1, "pic"); q = spot(x, purple); chk(tag + "a picture in its place: cut out, where the ball was", not spot(x, red) and q and abs(q[0] - was[0]) < .03 and abs(q[1] - was[1]) < .06, [was, q]); await pg.evaluate("()=>{const e=window.__studio.editor;e.undo();e.select([e.project.tracks.flatMap(t=>t.clips)[0].id])}"); await pg.wait_for_selector("[data-testid=sp-thing]"); await pg.wait_for_timeout(300)
        if not await pg.locator("[data-testid=sp-thing][aria-pressed=true]").count(): await pickname(red_n)
        await pg.fill("[data-testid=sp-words]", "turn it into a purple pyramid"); price = await pg.text_content("[data-testid=sp-change]"); await pg.click("[data-testid=sp-change]"); await idle(); x = await shot(pg, 1); j = list(jobs.values()); chk(tag + "changed with words: priced first, one picture job from the thing alone, put in its place", "5" in price and len(j) == 1 and "purple pyramid" in j[0]["prompt"] and j[0]["inputs"].get("iRef", "").startswith("/media/") and bool(spot(x, purple)) and not spot(x, red), [price, j])
        await pg.evaluate("()=>{const e=window.__studio.editor;e.undo();e.select([e.project.tracks.flatMap(t=>t.clips)[0].id])}"); await pg.wait_for_selector("[data-testid=sp-deep]"); await pg.check("[data-testid=sp-deep]"); await pg.click("[data-testid=sp-layers]"); await idle(); L = await pg.evaluate(CL); chk(tag + "with depth: the layers are a layered scene", all(x["lay"] is not None for x in L) and len(await pg.evaluate("Object.keys(window.__studio.editor.project.scenes369)")) == 1, L)
        # the agents open the tool
        cards = await pg.evaluate("['split this picture into layers','فكك الصورة إلى طبقات','put every clip in order'].map(q=>window.__studio.mate.understandAll(q).cards.map(c=>c.title))"); chk(tag + "the agents know it in both languages", cards[0] == cards[1] and len(cards[0]) == 1 and cards[2] != cards[0], cards)
        # a clip: the ball followed
        await fresh("clip.webm"); await pg.click("[data-testid=sp-look]"); await pg.wait_for_selector("[data-testid=sp-stage]", timeout=200000); await idle(); await pg.wait_for_timeout(1500); await pg.evaluate("()=>document.querySelectorAll('[data-testid=sp-thing][aria-pressed=true]').forEach(e=>e.click())")
        st = pg.locator("[data-testid=sp-stage]"); await st.scroll_into_view_if_needed(); bb = await st.bounding_box(); ref = spot(await shot(pg, .75), orange); await pg.mouse.click(bb["x"] + bb["width"] * ref[0], bb["y"] + bb["height"] * ref[1]); await idle(); on = await pg.locator("[data-testid=sp-thing][aria-pressed=true]").count(); chk(tag + "a tap on the frame picks the ball", on == 1, on)
        o0 = [spot(await shot(pg, t), orange) for t in (.1, .75, 1.35)]; await pg.click("[data-testid=sp-layers]"); await idle(); L = await pg.evaluate(CL); chk(tag + "the clip: its layer and the clip without it lie over the original", len(L) == 3 and [x["bg"] for x in sorted(L, key=lambda x: x["i"])] == [False, True, True], L)
        await pg.evaluate("()=>window.__studio.editor.run('hide',p=>{for(const t of p.tracks)for(const c of t.clips)if(!c.split.bg)c.opacity=0})"); gone = [spot(await shot(pg, t, f"gone-{t}"), orange) for t in (.1, .75, 1.35)]; chk(tag + "without it: no ball at any moment", not any(gone), gone)
        await pg.evaluate("()=>window.__studio.editor.run('only',p=>{p.background='#000000';for(const t of p.tracks)for(const c of t.clips)c.opacity=c.split.bg?0:1})"); al = [await shot(pg, t, f"alone-{t}") for t in (.1, .75, 1.35)]; o1 = [spot(x, orange) for x in al]; rest = [x.getpixel((8, 8)) for x in al]; chk(tag + "its layer: only the ball, following it", all(a and q and abs(a[0] - q[0]) < .012 and abs(a[2] - q[2]) < a[2] * .15 for a, q in zip(o0, o1)) and all(sum(r) < 30 for r in rest), [o0, o1, rest])
        await pg.evaluate("()=>{const e=window.__studio.editor;e.undo();e.undo();e.undo();e.select([e.project.tracks.flatMap(t=>t.clips)[0].id])}"); await pg.wait_for_timeout(400)
        if not await pg.locator("[data-testid=sp-thing][aria-pressed=true]").count(): bb = await st.bounding_box(); await st.scroll_into_view_if_needed(); bb = await st.bounding_box(); await pg.mouse.click(bb["x"] + bb["width"] * ref[0], bb["y"] + bb["height"] * ref[1]); await idle()
        await pg.set_input_files("[data-testid=sp-pic]", D + "/tri.png"); await idle(); P2 = [spot(await shot(pg, t, f"tri-{t}"), purple) for t in (.1, .75, 1.35)]; chk(tag + "a picture in its place follows it through the clip", all(P2) and all(abs(a[0] - q[0]) < .035 for a, q in zip(o0, P2)), [o0, P2])
    chk(tag + "no page errors", not errs, errs[:3]); await b.close()
async def main():
    async with async_playwright() as pw:
        await one(pw, "en", 1440, 900, False); await one(pw, "ar", 390, 844, True)
try: asyncio.run(main())
finally: srv.terminate()
print("v370:", "ALL OK" if not fails else f"{len(fails)} FAILED: {fails}"); raise SystemExit(1 if fails else 0)
