#!/usr/bin/env python3
"""v387: the top menu's live cards. A tool with a clip of its own shows its still, and the film only under the mouse / keyboard; one
at a time; nothing downloaded before; reduced motion keeps the still; the same cards in Edit Room and nooi Studio.
Port 8894. Run: python3 tests/v387_menus.py (SHOTS=/tmp/dir, CLIPS=/folder with the real clips)"""
import asyncio, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8894; B = f"http://localhost:{PORT}"; D = tempfile.mkdtemp(prefix="nooi-v387-"); SH = os.environ.get("SHOTS"); CL = os.environ.get("CLIPS"); fails = []
for x in ("data", "media"): os.makedirs(D + "/" + x)
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
def chk(n, ok, info=None):
    print(("✓ " if ok else "✗ ") + n + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:900]), flush=True)
    if not ok: fails.append(n)
ff = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
EX = json.load(open(ROOT + "/lib/ex365.json")); WANT = {m[0]: EX[m[1]][m[2]] for m in re.findall(r'(\w+): \["(\w+)", "(\w+)"[,\]]', open(ROOT + "/lib/menu387.js").read())}
F390 = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", f"import {{FILMS390 as f}} from '{ROOT}/lib/menu390.js';console.log(JSON.stringify(f))"])); FILMED = {"world", "coloring"}   # (v390)
GONE = "greet342"   # a clip that is not on the server: its tool must stay a line
for i, (v, f) in enumerate(WANT.items()):
    if v == GONE: continue
    if CL and os.path.exists(f"{CL}/{f}"): shutil.copy(f"{CL}/{f}", D + "/media/" + f)
    else: ff("-f", "lavfi", "-i", f"testsrc2=s=752x560:r=24:d=5,hue=h={i*24}", "-c:v", "libx264", "-pix_fmt", "yuv420p", D + "/media/" + f)
for i, f in enumerate(sorted({EX[c[0]][c[1]] for x in F390.values() for c in x["clips"]})):
    if os.path.exists(D + "/media/" + f): continue
    if CL and os.path.exists(f"{CL}/{f}"): shutil.copy(f"{CL}/{f}", D + "/media/" + f)
    else: ff("-f", "lavfi", "-i", f"testsrc2=s=752x560:r=24:d=5,hue=h={i*31}", "-c:v", "libx264", "-pix_fmt", "yuv420p", D + "/media/" + f)
ALL = set(WANT) - {GONE} | set(F390) | FILMED
ff("-f", "lavfi", "-i", "testsrc2=s=480x300:r=24:d=4", "-c:v", "libvpx-vp9", "-b:v", "300k", "-deadline", "realtime", "-cpu-used", "8", D + "/play.webm"); PLAY = open(D + "/play.webm", "rb").read()   # (the test browser has no H.264)
env = {k: v for k, v in os.environ.items() if not re.match("LLM_|ANTHROPIC_|NVIDIA_|OPENAI_|KIE_|FAL_|GOOGLE_|GEMMA_|FIREBASE_|NOOI_|RENDER_|MINIMAX|WHISPER", k)}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false", EX365_DELAY_MS="50"), stdout=open(D + "/log", "w"), stderr=subprocess.STDOUT)
menu = {}
for _ in range(400):
    try: menu = json.load(urllib.request.urlopen(B + "/v1/examples365", timeout=2)).get("menu") or {}
    except Exception: pass
    if len(menu) >= len(ALL): break
    time.sleep(.3)
SETUP = "()=>{S.langAsked=true;S.lang='%s';S.user={name:'T',method:'google'};AU.showAuth=false;setUILang('%s');document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();TN279.sig='';renderAll()}"
CARDS = "()=>{const p=document.getElementById('tnp279'),r=p.getBoundingClientRect();return{cards:[...p.querySelectorAll('.mc387')].map(c=>c.dataset.go),lines:[...p.querySelectorAll('.tnt279:not(.mc387)')].map(c=>c.dataset.go),in:r.left>=0&&r.right<=innerWidth&&p.scrollWidth<=p.clientWidth+1,stills:[...p.querySelectorAll('.mf387 img')].every(i=>i.naturalWidth===360),w:r.width,playing:[...p.querySelectorAll('.mc387.on387')].map(c=>c.dataset.go),shown:[...p.querySelectorAll('video.go387')].filter(v=>getComputedStyle(v).opacity>.5).length}}"
async def page(b, lang, w, h, **k):
    c = await b.new_context(viewport={"width": w, "height": h}, **k); pg = await c.new_page(); pg.errs = []; pg.films = []
    await pg.add_init_script("window.__tn279=true;window.__tn282=true"); pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    async def film(r): pg.films.append(r.request.url); await r.fulfill(body=PLAY, content_type="video/webm", headers={"accept-ranges": "none"})
    await pg.route(re.compile(r"/(media/menu387-|menu390/).*\.mp4"), film); return c, pg
async def site(b, lang, w, h, **k):
    c, pg = await page(b, lang, w, h, **k); await pg.goto(B + "/"); await pg.wait_for_function("typeof S!=='undefined'&&typeof FILM387!=='undefined'", timeout=30000); await pg.evaluate(SETUP % (lang, lang)); await pg.wait_for_timeout(500)
    if k.get("color_scheme"): await pg.evaluate("t=>{document.documentElement.dataset.theme=t}", k["color_scheme"])
    await pg.wait_for_function("Object.keys(FILM387.m).length>0", timeout=15000); return c, pg
async def open_(pg, sec):
    e = pg.locator(f'#main>.topm .tni279[data-tn279sec="{sec}"]'); await pg.mouse.move(5, 600); await pg.wait_for_timeout(350)
    if await e.is_visible(): await e.hover(); await pg.wait_for_timeout(700)
    else: await pg.evaluate(f"tnOpen279('{sec}',document.querySelector('#main>.topm .more279'))"); await pg.wait_for_timeout(500)
async def main():
    chk("every clip that is there has its small film and still, the missing one is left out", set(menu) == ALL, [sorted(menu), sorted(ALL)])
    big = max(os.path.getsize(D + ("/public" if m["src"].startswith("/menu390/") else "") + m["src"]) for m in menu.values()); chk(f"a menu film is light (the largest: {big//1024} KB)", big < 700_000, big)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang, w, h, k in (("en", 1440, 860, {}), ("ar", 1280, 800, {}), ("en", 1054, 761, {}), ("ar", 800, 1000, {"color_scheme": "light"})):
            c, pg = await site(b, lang, w, h, **k); T = f"{lang} {w}: "
            for sec in ("explore", "video", "image", "edit", "audio", "chars", "calendar", "more", "studios336"):
                pg.films.clear(); await open_(pg, sec); r = await pg.evaluate(CARDS);
                chk(T + f"{sec}: films as cards, the rest as lines, inside the window", len(r["cards"]) >= 2 and set(r["cards"]) <= set(menu) and not set(r["lines"]) & set(menu) and r["in"] and r["stills"], r)
                if sec == "video": chk(T + "a tool whose clip is gone keeps its line", GONE in r["lines"], r)
                chk(T + f"{sec}: no film asked for before the mouse is on a card", not pg.films, pg.films); SH and await pg.screenshot(path=f"{SH}/{lang}{w}-{sec}.png")
            await open_(pg, "video"); cs = pg.locator("#tnp279 .mc387"); await cs.nth(0).hover(); await pg.wait_for_timeout(900); r1 = await pg.evaluate(CARDS); await cs.nth(1).hover(); await pg.wait_for_timeout(900); r2 = await pg.evaluate(CARDS)
            chk(T + "the film plays on the card under the mouse, one at a time", r1["playing"] == r1["cards"][:1] and r1["shown"] == 1 and r2["playing"] == r2["cards"][1:2] and len(pg.films) >= 2, [r1, r2, pg.films])
            v = await cs.nth(2).get_attribute("data-go"); await cs.nth(2).click(); await pg.wait_for_timeout(500); chk(T + "a card opens its tool", await pg.evaluate("ALIAS82[S.view]||S.view") == v and await pg.evaluate("document.getElementById('tnp279').hidden"), v); chk(T + "no page errors", not pg.errs, pg.errs)
            if w == 1440:
                await pg.mouse.move(5, 600); await pg.wait_for_timeout(400); await pg.locator('#main>.topm [data-tn279="video"]').focus(); await pg.keyboard.press("ArrowDown"); await pg.wait_for_timeout(700); r = await pg.evaluate(CARDS); await pg.keyboard.press("ArrowDown"); await pg.wait_for_timeout(700); r2 = await pg.evaluate(CARDS); chk("keyboard: the arrows walk the cards and play them", r["playing"] == r["cards"][:1] and r2["playing"] == r2["cards"][1:2], [r, r2]); await pg.keyboard.press("Escape"); chk("Escape closes it and stops the film", await pg.evaluate("document.getElementById('tnp279').hidden&&!document.querySelector('.on387')"))
                await open_(pg, "studios336"); await pg.locator('#tnp279 [data-stc336="ecom"],#tnp279 [data-stc336="shop"]').first.click(); await pg.wait_for_timeout(300); r = await pg.evaluate(CARDS); chk("a Studios category keeps the cards", len(r["cards"]) >= 2 and r["in"], r); await c.close()
            else: await c.close()
        c, pg = await site(b, "en", 1280, 800, reduced_motion="reduce"); await open_(pg, "video"); await pg.locator("#tnp279 .mc387").first.hover(); await pg.wait_for_timeout(600); chk("reduced motion: the still stays, no film is asked for", not pg.films, pg.films); await c.close()
        for u in ("/edit-room", "/studio/"):
            for lang, w in (("en", 1280), ("ar", 1054)):
                c, pg = await page(b, lang, w, 800); await pg.goto(B + u + "?lang=" + lang); await pg.locator("[data-testid=sitenav]").wait_for(timeout=30000); await pg.wait_for_timeout(3600); await pg.hover("[data-testid=nav-video]"); await pg.locator(".sn-card").first.wait_for(timeout=6000); await pg.wait_for_timeout(300); before = list(pg.films)
                r = await pg.evaluate("()=>{const p=document.querySelector('[data-testid=nav-pop]'),r=p.getBoundingClientRect();return[[...p.querySelectorAll('a')].map(a=>a.dataset.testid.slice(9)),p.querySelectorAll('.sn-card').length,r.left>=0&&r.right<=innerWidth&&p.scrollWidth<=p.clientWidth+1]}"); await pg.locator(".sn-card").nth(1).hover(); await pg.wait_for_timeout(800); on = await pg.evaluate("document.querySelectorAll('.sn-film video.on').length")
                chk(f"{u} {lang} {w}: the same cards, the film under the mouse only", r[1] >= 4 and r[2] and len(r[0]) == 9 and not before and on == 1 and not pg.errs, [r, before, on, pg.errs]); SH and await pg.screenshot(path=f"{SH}/{u.strip('/')}-{lang}.png"); await c.close()
        await b.close()
try: asyncio.run(main())
finally: srv.kill(); shutil.rmtree(D, ignore_errors=True)
print(f"{len(fails)} failed" if fails else "v387 all good"); sys.exit(bool(fails))
