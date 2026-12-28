#!/usr/bin/env python3
"""v386 (found by walking the live site): tiles show small copies of pictures; the site's own takes stay out of the library;
Edit Room shows the chosen example at once and never "sign in" before it knows; nooi Studio keeps the last picture while the next
clip arrives, plays light copies on a slow connection, and "Loading…" goes away after a pause.
Port 8893. Run: python3 tests/v386.py (ONLY=server,site,room,pro)"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request, urllib.error
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8893; B = f"http://localhost:{PORT}"; D = tempfile.mkdtemp(prefix="nooi-v386-"); fails = []; ONLY = [x for x in os.environ.get("ONLY", "").split(",") if x]
for x in ("data", "media"): os.makedirs(D + "/" + x)
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
def chk(n, ok, info=None):
    print(("✓ " if ok else "✗ ") + n + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:900]), flush=True)
    if not ok: fails.append(n)
ff = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
M = D + "/media/"; enc = ["-c:v", "libvpx-vp9", "-b:v", "500k", "-deadline", "realtime", "-cpu-used", "8"]
ff("-f", "lavfi", "-i", "testsrc2=s=1280x960,noise=alls=30", "-frames:v", "1", "-q:v", "3", M + "pic1.jpg"); ff("-f", "lavfi", "-i", "color=red:s=200x100", "-frames:v", "1", M + "tiny.png"); open(M + "bad.jpg", "w").write("not a picture")
for n, c in (("red", "0xE02020"), ("blue", "0x2030E0"), ("green", "0x20C040")): ff("-f", "lavfi", "-i", f"color={c}:s=640x360:r=24:d=4", *enc, M + n + "clip.webm")
for n, c in (("red", "0xE02020"), ("blue", "0x2030E0")): ff("-f", "lavfi", "-i", f"color={c}:s=640x360", "-frames:v", "1", M + n + "post.jpg")
json.dump([{"id": n, "name": [n, n], "src": n + "clip.webm", "poster": n + "post.jpg", "dur": 4, "w": 640, "h": 360, "cuts": [], "edits": [{"id": "e1", "tool": "look", "a": 2.5, "b": 3.5, "o": {"mode": "free", "free": "noir"}}]} for n in ("red", "blue")], open(D + "/ex.json", "w"))
env = {k: v for k, v in os.environ.items() if not re.match("LLM_|ANTHROPIC_|NVIDIA_|OPENAI_|KIE_|FAL_|GOOGLE_|GEMMA_|FIREBASE_|NOOI_|RENDER_|MINIMAX|WHISPER", k)}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false", EX380_FILE=D + "/ex.json"), stdout=open(D + "/log", "w"), stderr=subprocess.STDOUT)
for _ in range(100):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.3)
CONN = lambda t, d: "Object.defineProperty(navigator,'connection',{get:()=>({effectiveType:'%s',downlink:%s,rtt:300,saveData:false,addEventListener(){}})});" % (t, d)
def get(u):
    try: r = urllib.request.urlopen(B + u, timeout=30); return r.status, r.headers.get("content-type"), r.read()
    except urllib.error.HTTPError as e: return e.code, "", b""

def server():
    big = os.path.getsize(M + "pic1.jpg"); s, t, b = get("/v1/small/pic1.jpg?w=240"); chk(f"a small copy is WebP and far lighter ({big} → {len(b)})", s == 200 and t == "image/webp" and len(b) * 8 < big, [s, t])
    s, t, b = get("/v1/small/pic1.jpg?w=9999"); open(D + "/o.webp", "wb").write(b); w = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=width", "-of", "csv=p=0", D + "/o.webp"], text=True).strip(); chk("never wider than 640", w == "640", w)
    s, t, b = get("/v1/small/tiny.png?w=640"); open(D + "/o.webp", "wb").write(b); w = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=width", "-of", "csv=p=0", D + "/o.webp"], text=True).strip(); chk("a small picture isn't enlarged", w == "200", w)
    chk("a video gives its frame, small", get("/v1/small/redclip.webm?w=240")[1] == "image/webp"); chk("a picture that can't be read is sent as it is", get("/v1/small/bad.jpg")[2] == b"not a picture")
    chk("only names of pictures in /media", all(get("/v1/small/" + x)[0] == 404 for x in ("none.jpg", "..%2Fdata%2Fdb.json", ".env", "..%2f..%2fpackage.json")))

async def site(b):
    c = await b.new_context(viewport={"width": 1280, "height": 860}); pg = await c.new_page(); errs = []; asked = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("request", lambda q: asked.append(q.url)); await pg.goto(B + "/"); await pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
    await pg.evaluate("""()=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang('en');document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();
      const j=(id,t,u,k)=>({id,remote:'r'+id,kind:k||'image',status:'complete',progress:1,title:t,prompt:t,resultUrl:u,created:Date.now(),aspect:'4:3',model:'nano',seed:1,pal:['#111','#222']});
      S.jobs=[j('a1','A lighthouse','/media/pic1.jpg'),j('a2','ex365 shot.wide','/media/pic1.jpg'),j('a3','A red clip','/media/redclip.webm','video')]}""")
    for v in ("library", "image", "slideshow"):
        asked.clear(); await pg.evaluate(f"go('{v}')"); await pg.wait_for_timeout(1500); r = await pg.evaluate("[...document.querySelectorAll('#main img')].filter(i=>/pic1/.test(i.src)).map(i=>[i.src.includes('/v1/small/'),i.naturalWidth])")
        chk(f"{v}: the finished picture is a small copy, once (the site's own take is left out)", len(r) == 1 and r[0][0] and r[0][1] > 0 and not any("/media/pic1" in x for x in asked), [r, [x for x in asked if "pic1" in x]])
    chk("the picture picker's tiles have names", await pg.evaluate("[...document.querySelectorAll('.ss83t')].every(b=>/lighthouse/.test(b.getAttribute('aria-label')||''))"))
    await pg.evaluate("go('library')"); await pg.wait_for_timeout(500); await pg.evaluate("document.querySelector('#main img[data-f386]').src='/v1/small/none.jpg'"); await pg.wait_for_timeout(700); chk("a copy that fails shows the picture itself", await pg.evaluate("(()=>{const i=document.querySelector('#main img[data-f386]');return i.naturalWidth===1280})()"))
    await pg.evaluate("viewMedia80&&document.querySelector('#main [data-act=view-media][data-kind=image]').click()"); await pg.wait_for_timeout(800); chk("opened large, it is the whole picture", await pg.evaluate("[...document.querySelectorAll('.mv80 img')].some(i=>/\\/media\\/pic1/.test(i.src))"))
    chk("no errors on the site", not errs, errs); await c.close()

PV, RC = "[data-testid=preview]", "[data-testid=final]"
async def px(pg, sel):
    from PIL import Image; import io
    x = await pg.locator(sel).first.bounding_box(); im = Image.open(io.BytesIO(await pg.screenshot())).convert("RGB"); return list(im.getpixel((int(x["x"] + x["width"] * .5), int(x["y"] + x["height"] * .75))))
async def room(b):
    c = await b.new_context(viewport={"width": 1280, "height": 860}); pg = await c.new_page(); gate = asyncio.Event(); cfg = asyncio.Event(); await pg.add_init_script(CONN("4g", 20))
    async def late(r): await gate.wait(); await r.continue_()
    async def lcfg(r): await cfg.wait(); await r.continue_()
    await pg.route("**/media/blueclip*", late); await pg.route("**/v1/billing", lcfg); await pg.route("**/v1/config", lcfg)
    await pg.goto(B + "/edit-room?lang=en"); u = pg.locator("[data-testid=upload]"); await u.wait_for(timeout=20000); t = await u.inner_text(); chk("before it knows who is here it says it is checking, not 'sign in'", "Checking" in t and await u.is_disabled(), t); cfg.set()
    await pg.wait_for_function("document.querySelector('[data-testid=upload]').innerText.includes('Upload')", timeout=20000); chk("then the upload is open", True)
    await pg.locator("[data-testid=ex-red]").click(); await pg.wait_for_function("__stage380.room&&__stage380.room.example==='red'"); await pg.wait_for_timeout(2500); r = await px(pg, RC); os.environ.get("SHOTS") and await pg.screenshot(path=os.environ["SHOTS"] + "/room.png"); chk("the red example is on the screen", r and r[0] > 120 and r[2] < 110, r)
    await pg.wait_for_function("document.querySelectorAll('.rtrack img').length>0", timeout=15000); await pg.locator("[data-testid=ex-blue]").click(); await pg.wait_for_timeout(700); r = await px(pg, RC); n = await pg.evaluate("[...document.querySelectorAll('.rtrack img')].map(i=>i.parentElement.className+i.closest('button,div').className)")
    chk("another example shows its own still at once, while its video is still far", r and r[2] > 110 and r[0] < 110, r); chk("…and the last video's small pictures are gone", not n, n); gate.set(); await pg.wait_for_function("document.querySelectorAll('.rtrack img').length>0", timeout=20000); chk("…then its own come", True); await c.close()

async def pro(b):
    c = await b.new_context(viewport={"width": 1280, "height": 860}); pg = await c.new_page(); gate = asyncio.Event(); light = []; errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); await pg.add_init_script(CONN("4g", 20) + "localStorage.setItem('nooi.lang359',JSON.stringify({l:'en',at:Date.now()}))")
    async def late(r): await gate.wait(); await r.continue_()
    await pg.route("**/media/blueclip.webm", late); await pg.route("**/v1/room380/light", lambda r: (light.append(json.loads(r.request.post_data)["src"]), r.fulfill(json={"url": "/media/greenclip.webm"}))[1])
    await pg.goto(B + "/studio/?lang=en"); await pg.wait_for_function("window.__studio&&__studio.player&&__studio.api.me.signedIn", timeout=30000)
    await pg.evaluate("""()=>{const s=__studio,E=s.editor,P=()=>E.project;E.run('t',p=>{const a=(id,n)=>{p.assets[id]={id,name:n,kind:'video',src:'/media/'+n+'.webm',w:640,h:360,duration:4,frames:96,size:1,thumb:''}};a('A','redclip');a('B','blueclip')});
      const clip=()=>P().tracks.flatMap(t=>t.clips).filter(c=>c.type==='media').sort((a,b)=>a.start-b.start);s.actions.addAsset(P().assets.A,0);s.actions.addAsset(P().assets.B,4);E.run('t',p=>{const c=p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='media');const A=c.find(x=>x.asset==='A'),Bb=c.find(x=>x.asset==='B');A.start=0;A.dur=1.5;Bb.start=1.5;Bb.dur=2})}""")
    await pg.wait_for_timeout(1200); await pg.evaluate("__studio.player.seek(0);__studio.player.play()"); await pg.wait_for_function("__studio.player.clock.buffering&&__studio.player.clock.t>1.4", timeout=20000); await pg.wait_for_timeout(300); r = await pg.evaluate("()=>({t:__studio.player.clock.t,b:__studio.player.clock.buffering})"); c3 = await px(pg, PV)
    os.environ.get("SHOTS") and await pg.screenshot(path=os.environ["SHOTS"] + "/pro.png"); chk("while the next clip is on its way the clock waits and says so", r["b"] and 1.4 < r["t"] < 1.7 and await pg.locator("[data-testid=pv-loading]").count() == 1, r); chk("…and the last picture stays (it was black)", c3 and c3[0] > 120 and c3[2] < 110, c3)
    await pg.wait_for_function("__studio.player.clock.t>1.9", timeout=15000); chk("it stood still: light copies of what comes next are asked for", "/media/blueclip.webm" in light, light); c3 = await px(pg, PV); r = await pg.evaluate("__studio.player.clock.t"); chk("the light copy plays instead", r > 1.8 and c3[1] > c3[0] and c3[1] > c3[2], [r, c3])
    chk("the project still points to the original", await pg.evaluate("__studio.editor.project.assets.B.src") == "/media/blueclip.webm"); gate.set()
    await pg.evaluate("()=>{const P=__studio.player;P.seek(0.2);P.play()}"); await pg.wait_for_timeout(300); await pg.evaluate("()=>{__studio.player.clock.buffering=true;__studio.player.pause()}"); await pg.wait_for_timeout(900); chk("after a pause 'Loading…' is gone", await pg.locator("[data-testid=pv-loading]").count() == 0); chk("no errors in the editor", not errs, errs); await c.close()

async def main():
    if not ONLY or "server" in ONLY: await asyncio.to_thread(server)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        for n, f in (("site", site), ("room", room), ("pro", pro)):
            if not ONLY or n in ONLY:
                try: await f(b)
                except Exception as e: chk(n + " ran to its end", False, str(e))
        await b.close()
try: asyncio.run(main())
finally: srv.kill()
print("v386: " + ("ALL GOOD" if not fails else f"{len(fails)} FAILED: " + "; ".join(fails))); raise SystemExit(1 if fails else 0)
