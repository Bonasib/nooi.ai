#!/usr/bin/env python3
"""v385: Edit Room never slides sideways on a phone; Home asks for a film only when it plays, once, whatever the number of draws.
Port 8892. Run: python3 tests/v385.py (SHOTS=/tmp/dir)"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8892; B = f"http://localhost:{PORT}"; SH = os.environ.get("SHOTS"); D = tempfile.mkdtemp(prefix="nooi-v385-"); fails = []; ONLY = os.environ.get("ONLY", "room,home").split(",")
for x in ("data", "media"): os.makedirs(D + "/" + x)
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
def chk(n, ok, info=None):
    print(("✓ " if ok else "✗ ") + n + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:900]), flush=True)
    if not ok: fails.append(n)
ff = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
enc = ["-c:v", "libvpx-vp9", "-b:v", "600k", "-deadline", "realtime", "-cpu-used", "8"]
ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=24:d=16", "-f", "lavfi", "-i", "sine=f=330:d=16", *enc, "-c:a", "libopus", D + "/media/filmone.webm"); ff("-i", D + "/media/filmone.webm", *enc, "-c:a", "copy", D + "/media/filmone-lt383.mp4"); ff("-i", D + "/media/filmone.webm", "-frames:v", "1", D + "/media/poster.jpg")
for i in range(8): ff("-f", "lavfi", "-i", f"testsrc2=s=640x360:r=24:d=4,hue=h={i * 40}", *enc, f"{D}/media/card{i}.mp4")
open(D + "/media/broken.mp4", "w").write("x")
json.dump([{"id": "one", "name": ["one", "one"], "src": "filmone.webm", "poster": "poster.jpg", "dur": 16, "w": 640, "h": 360, "cuts": [5, 10], "edits": [{"id": "e1", "tool": "look", "a": 12, "b": 14, "o": {"mode": "free", "free": "noir"}}]}], open(D + "/ex.json", "w")); json.dump({}, open(D + "/ex365.json", "w"))
env = {k: v for k, v in os.environ.items() if not re.match("LLM_|ANTHROPIC_|NVIDIA_|OPENAI_|KIE_|FAL_|GOOGLE_|GEMMA_|FIREBASE_|NOOI_|RENDER_|MINIMAX|WHISPER", k)}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false", EX380_FILE=D + "/ex.json", EX365_FILE=D + "/ex365.json"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
for _ in range(100):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.3)
CONN = lambda t, d: "Object.defineProperty(navigator,'connection',{get:()=>({effectiveType:'%s',downlink:%s,rtt:300,saveData:false,addEventListener(){}})});" % (t, d)
SC = [{"id": f"s{i}", "url": f"/media/card{i}.mp4", "kind": "video", "slot": i if i < 6 else None, "title": [f"T{i}", "ع"], "prompt": ["p", "و"], "model": "auto", "aspect": "16:9", "cat": "motion"} for i in range(8)]

async def room(b):
    for lang in ("en", "ar"):
        for w in (360, 393, 430, 768):
            c = await b.new_context(viewport={"width": w, "height": 800}, device_scale_factor=2, has_touch=True, is_mobile=True); pg = await c.new_page(); await pg.add_init_script(CONN("3g", .75))
            await pg.goto(f"{B}/edit-room?lang={lang}"); await pg.locator("[data-testid=ex-one]").click(timeout=20000); await pg.locator("[data-testid=lite]").wait_for(timeout=15000); await pg.wait_for_timeout(1500)
            r = await pg.evaluate("""()=>{const W=innerWidth,D=document.documentElement;scrollTo({left:(document.dir==='rtl'?-1:1)*300,top:0,behavior:'instant'});const x=scrollX,vv=visualViewport.width;const out=[...document.querySelectorAll('.rctl *,.rtop *')].map(e=>[e.className&&e.className.baseVal===undefined?e.className:e.tagName,e.getBoundingClientRect()]).filter(([n,q])=>q.width>2&&(q.left<-1||q.right>W+1)).map(([n,q])=>[n,Math.round(q.left),Math.round(q.right)]);return{W,vv,x,sw:D.scrollWidth,out}}""")
            chk(f"Edit Room {lang} {w}: every button on the screen, the page doesn't slide", not r["out"] and not r["x"] and r["sw"] <= r["W"] and abs(r["vv"] - w) < 1, r)
            if SH and w == 393: await pg.screenshot(path=f"{SH}/room-{lang}.png")
            await c.close()

async def signed(pg):
    await pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
    await pg.evaluate("()=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang('en');document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();go('home')}")
async def home(b):
    for name, conn, w in (("fast", CONN("4g", 20), 1280), ("slow", CONN("3g", .75), 1280), ("phone", CONN("4g", 20), 390)):
        c = await b.new_context(viewport={"width": w, "height": 800}); pg = await c.new_page(); await pg.add_init_script(conn + "localStorage.setItem('nooi.lang279','en')"); asked = []; errs = []
        pg.on("request", lambda q: "/media/card" in q.url and asked.append(q.url.split("/media/")[1].split("#")[0])); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.route("**/v1/showcase", lambda r: r.fulfill(json={"items": SC})); await pg.goto(B + "/"); await signed(pg); await pg.wait_for_function("document.querySelector('#main video[data-p385]')", timeout=30000)
        await pg.evaluate("()=>{window.__nd=0;const l=document.querySelector('#lsb,.lsb');l&&l.remove()}"); await pg.wait_for_timeout(1500); n0 = len(asked)
        for _ in range(12): await pg.evaluate("renderView()"); await pg.wait_for_timeout(120)
        await pg.wait_for_timeout(800); chk(f"Home {name}: twelve draws ask for no film again", len(asked) - n0 <= 1, [n0, asked[n0:]])
        top = await pg.evaluate("[...document.querySelectorAll('#main video[data-p385]')].map(v=>[v.getBoundingClientRect().top>innerHeight,v.readyState,!!v.poster,v.preload])")
        chk(f"Home {name}: a film below the screen isn't asked for, its still is there", all(x[1] == 0 and x[2] for x in top if x[0]), top)
        await pg.evaluate("document.querySelector('#main .cm361 video.xpm').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(2500)
        play = "[...document.querySelectorAll('#main .cm361 video.xpm')].filter(v=>!v.paused&&v.currentTime>0).length"; p = await pg.evaluate(play)
        if name == "slow":
            chk("Home slow: the films wait for the mouse", p == 0 and not asked, [p, asked]); await pg.locator("#main .cm361 .xpcard").first.hover(); await pg.wait_for_timeout(1500); chk("…and play under it", await pg.evaluate(play) == 1)
        else:
            chk(f"Home {name}: the films on the screen play", p > 0, p); n1 = len(asked); t = await pg.evaluate("(()=>{const v=[...document.querySelectorAll('#main .cm361 video.xpm')].find(v=>!v.paused);window.__v=v;return v.currentTime})()"); await pg.evaluate("renderView()"); await pg.wait_for_timeout(500)
            chk(f"Home {name}: a draw keeps a playing film", await pg.evaluate("__v.isConnected&&!__v.paused") and len(asked) == n1, [n1, len(asked)])
        chk(f"Home {name}: no errors", not errs, errs)
        if SH: await pg.screenshot(path=f"{SH}/home-{name}.png")
        await c.close()
    c = await b.new_context(viewport={"width": 1280, "height": 800}); pg = await c.new_page(); bad = [dict(SC[0], url="/media/broken.mp4")]; await pg.route("**/v1/showcase", lambda r: r.fulfill(json={"items": bad})); await pg.goto(B + "/"); await signed(pg); await pg.wait_for_timeout(4000)
    chk("a film whose still can't be made shows its own first frame", await pg.evaluate("[...document.querySelectorAll('#main video[data-p385][src*=broken]')].every(v=>v.preload==='metadata')")); await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"]); await room(b) if 'room' in ONLY else None; await home(b); await b.close()
try: asyncio.run(main())
finally: srv.terminate()
print("v385:", "all good" if not fails else f"{len(fails)} failed: " + " | ".join(fails)); raise SystemExit(1 if fails else 0)
