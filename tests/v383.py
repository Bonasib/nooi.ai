#!/usr/bin/env python3
"""v383: one main row on every page and in both editors, one type, and Edit Room on a slow or breaking connection (waiting is said,
the light copy, trying again by itself). Ports 8890 / 8891 (a line that breaks).
Run: python3 tests/v383.py (ONLY=server,room,nav,type; SHOTS=/tmp/dir) · python3 tests/v383.py write-nav rewrites the editors' own copy
of the site's sections (studio/apps/web/src/ui/nav383.json) after the site's menu has changed."""
import asyncio, hashlib, http.server, json, os, re, subprocess, sys, tempfile, threading, time, urllib.request, urllib.error
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8890; B = f"http://localhost:{PORT}"; SH = os.environ.get("SHOTS"); WRITE = "write-nav" in sys.argv; NAVF = ROOT + "/studio/apps/web/src/ui/nav383.json"
ONLY = os.environ.get("ONLY", "server,room,nav,type").split(","); D = tempfile.mkdtemp(prefix="nooi-v383-"); fails = []
for x in ("data", "media"): os.makedirs(D + "/" + x)
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
WHY = []
def chk(n, ok, info=None):
    if not ok: WHY.append(json.dumps(info, ensure_ascii=False, default=str))
    print(("✓ " if ok else "✗ ") + n + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:900]), flush=True)
    if not ok: fails.append(n)
ff = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
# heavy films (noise: ~5 Mbit/s) and light copies this test browser can play (VP9 in an .mp4)
def film(n, light): 
    ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=24:d=16,noise=alls=60:allf=t", "-f", "lavfi", "-i", "sine=f=330:d=16", "-c:v", "libvpx-vp9", "-b:v", "5M", "-minrate", "4M", "-deadline", "realtime", "-cpu-used", "8", "-c:a", "libopus", f"{D}/media/film{n}.webm")
    if light: ff("-f", "lavfi", "-i", "testsrc2=s=320x180:r=24:d=16", "-f", "lavfi", "-i", "sine=f=330:d=16", "-c:v", "libvpx-vp9", "-b:v", "150k", "-deadline", "realtime", "-cpu-used", "8", "-c:a", "libopus", "-b:a", "32k", f"{D}/media/film{n}-lt383.mp4")
if not WRITE:
    film("one", True); film("two", False); ff("-i", D + "/media/filmone.webm", "-frames:v", "1", D + "/media/poster.jpg"); ff("-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30:d=3", "-c:v", "libx264", "-pix_fmt", "yuv420p", D + "/media/mine.mp4")
json.dump([{"id": i, "name": [i, i], "src": "film" + i + ".webm", "poster": "poster.jpg", "dur": 16, "w": 640, "h": 360, "edits": [{"id": "e1", "tool": "look", "a": 12, "b": 14, "o": {"mode": "free", "free": "noir"}}]} for i in ("one", "two")], open(D + "/ex.json", "w")); json.dump({}, open(D + "/ex365.json", "w"))
TOK, OTH = "nooi_" + "s" * 32, "nooi_" + "o" * 32
acct = lambda t: {"plan": "studio", "planUntil": 4102444800000, "credits": 900, "ledger": [], "posts": {}, "accounts": {}, "jobs": {}, "uploads": ["/media/mine.mp4"] if t == TOK else [], "tokens": [{"id": "tk", "name": "t", "hash": hashlib.sha256(t.encode()).hexdigest(), "last4": t[-4:], "created": 1, "dailyCap": 10000000, "access": "full"}]}
json.dump({"users": {"stu": acct(TOK), "oth": acct(OTH)}}, open(D + "/data/db.json", "w"))
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "RENDER_", "MINIMAX", "WHISPER"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false", EX380_FILE=D + "/ex.json", EX365_FILE=D + "/ex365.json"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
for _ in range(100):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.3)
def call(p, body=None, tok=None):
    r = urllib.request.Request(B + p, data=None if body is None else json.dumps(body).encode(), headers={"content-type": "application/json", **({"authorization": "Bearer " + tok} if tok else {})})
    try: x = urllib.request.urlopen(r, timeout=60); b = x.read(); return x.status, (json.loads(b) if "json" in (x.headers.get("content-type") or "") else b), x.headers
    except urllib.error.HTTPError as e: b = e.read(); return e.code, (json.loads(b) if b[:1] == b"{" else b), e.headers

def server():
    s, r, _ = call("/v1/room380/examples"); x = {e["id"]: e for e in r["examples"]}; chk("examples are there right after a start; the light copy named when it exists", set(x) == {"one", "two"} and x["one"].get("lite") == "/media/filmone-lt383.mp4" and not x["two"].get("lite"), r)
    s, r, _ = call("/v1/room380/light", {"src": "/media/mine.mp4"}, TOK); chk("a light copy of one's own video is asked for: answered at once", s == 200 and r.get("busy"), [s, r])
    for _ in range(60):
        s, r, _ = call("/v1/room380/light", {"src": "/media/mine.mp4"}, TOK)
        if r.get("url"): break
        time.sleep(.5)
    p = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,width,height:format=duration,bit_rate", "-of", "json", D + r.get("url", "/x")], capture_output=True, text=True).stdout or "{}"); v = (p.get("streams") or [{}])[0]
    chk("…480 px, H.264, light, the same length", v.get("codec_name") == "h264" and v.get("height") == 480 and int(p["format"]["bit_rate"]) < 800000 and abs(float(p["format"]["duration"]) - 3) < .1, [r, p])
    chk("nobody else's video", call("/v1/room380/light", {"src": "../data/db.json"}, OTH)[0] >= 400 and call("/v1/room380/light", {"src": "/media/mine.mp4"})[0] in (200, 401))
    chk("the tools' tiles aren't kept from before an update", "no-cache" in call("/v1/examples365")[2].get("Cache-Control", ""))
    s, css, _ = call("/fonts/nooi.css"); css = css.decode(); fs_ = set(re.findall(r"url\(([^)]+)\)", css)); chk("the fonts come from nooi itself", s == 200 and len(fs_) >= 6 and all(call(u.strip("'\""))[0] == 200 for u in fs_) and "http" not in "".join(fs_) and "Nooi Display" in css, fs_)

SLOW = "Object.defineProperty(navigator,'connection',{get:()=>({effectiveType:'3g',downlink:.75,rtt:350,saveData:false,addEventListener(){}})});"
FAST = "Object.defineProperty(navigator,'connection',{get:()=>({effectiveType:'4g',downlink:20,rtt:20,saveData:false,addEventListener(){}})});"
# a line that can break: port 8891 passes everything on; the film trickles through it (1 MB/s) and is cut off while LINE["down"]
LINE = {"down": False}
class Broken(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def do_GET(self):
        film = "filmtwo.webm" in self.path; self.close_connection = True
        if film and LINE["down"]: return self.connection.close()
        r = urllib.request.Request(B + self.path, headers={k: v for k, v in self.headers.items() if k.lower() in ("range", "accept", "authorization")})
        try: x = urllib.request.urlopen(r, timeout=30)
        except urllib.error.HTTPError as e: x = e
        try:
            self.send_response(x.status); [self.send_header(k, x.headers[k]) for k in ("content-type", "content-length", "content-range", "accept-ranges", "etag") if x.headers.get(k)]; self.send_header("connection", "close"); self.end_headers()
            while d := x.read(50000):
                if film and LINE["down"]: return self.connection.close()
                self.wfile.write(d); film and time.sleep(.05)
        except OSError: pass
    def do_POST(self): self.send_response(404); self.send_header("content-length", "0"); self.end_headers()
async def room(b):
    line = http.server.ThreadingHTTPServer(("127.0.0.1", PORT + 1), Broken); line.daemon_threads = True; threading.Thread(target=line.serve_forever, daemon=True).start()
    async def opened(init, kbps=None, ex="one", at=B):
        c = await b.new_context(viewport={"width": 1280, "height": 800}); pg = await c.new_page(); await pg.add_init_script(init + "window.__nooiDevUser='local'"); cdp = await c.new_cdp_session(pg); await cdp.send("Network.enable")
        async def net(k=None, off=False): await cdp.send("Network.emulateNetworkConditions", {"offline": off, "latency": 60 if k else 0, "downloadThroughput": k * 125 if k else -1, "uploadThroughput": -1})
        await pg.goto(at + "/edit-room?lang=en"); await pg.locator("[data-testid=ex-one]").wait_for(timeout=20000)
        if kbps: await net(kbps)
        if ex != "one": await pg.locator(f"[data-testid=ex-{ex}]").click()
        return c, pg, net
    T = "()=>__stage380.t"; seen = lambda pg, i: pg.locator(f"[data-testid={i}]").count()
    c, pg, net = await opened(SLOW); await pg.wait_for_function("()=>__stage380.main.readyState>=2", timeout=20000)
    chk("a slow connection starts on the light copy, and says so", "filmone-lt383.mp4" in await pg.evaluate("()=>__stage380.main.src") and await seen(pg, "lite") == 1, await pg.evaluate("()=>__stage380.main.src"))
    await pg.wait_for_timeout(6000); got = await pg.evaluate("()=>performance.getEntriesByType('resource').map(r=>r.name.split('/').pop()).filter(n=>/^filmone/.test(n))"); chk("(v384) and nothing else takes the original's megabytes meanwhile (the timeline's small pictures)", got and all("lt383" in x for x in got), got); await c.close()
    # a fast-looking connection that turns out slow: never "playing" over a still picture
    c, pg, net = await opened(FAST); await pg.reload(); await net(700); await pg.locator("[data-testid=ex-one]").wait_for(timeout=40000); await pg.evaluate("()=>{const s=__stage380;s.bad383=0;let l=s.t,at=performance.now();setInterval(()=>{const n=performance.now();if(s.t!==l||!s.playing){l=s.t;at=n}else if(n-at>900&&!document.querySelector('[data-testid=waiting]'))s.bad383++;if(document.querySelector('[data-testid=waiting]'))s.was383=1},60)}"); await pg.locator("[data-testid=play]").click()
    await pg.wait_for_function("()=>__stage380.t>7", timeout=60000); r = await pg.evaluate("()=>[__stage380.bad383,__stage380.was383,__stage380.main.src]"); chk("a stop is shown as loading, then the light copy carries on", r[0] == 0 and r[1] == 1 and "lt383" in r[2], r)
    if SH: await pg.screenshot(path=SH + "/lite.png")
    await c.close()
    # the download breaks in the middle: it goes on by itself where it was
    c, pg, net = await opened(FAST, None, "two", f"http://localhost:{PORT + 1}"); await pg.locator("[data-testid=play]").click(); await pg.wait_for_function("()=>__stage380.t>1", timeout=40000); LINE["down"] = True; await pg.wait_for_selector("[data-testid=waiting]", timeout=30000); t0 = await pg.evaluate(T); await pg.wait_for_timeout(1500)
    if SH: await pg.screenshot(path=SH + "/broken.png")
    chk("a broken download: it says it is loading", await seen(pg, "waiting") == 1 and await pg.evaluate("()=>__stage380.playing")); LINE["down"] = False; await pg.wait_for_function("t=>__stage380.t>t+1&&__stage380.playing&&!__stage380.wait", arg=t0, timeout=60000); chk("…and goes on where it was when the connection is back", True)
    # it never comes back: said, with a button
    await pg.evaluate("()=>__stage380.pause()"); await pg.route("**/media/filmtwo.webm*", lambda r: r.abort()); await pg.evaluate("()=>{const s=__stage380;s.tries=6;s.t=0;s.main.src='/media/filmtwo.webm?x';s.main.load()}"); await pg.locator("[data-testid=redo]").wait_for(timeout=15000); chk("when it can't be brought: said so, with Try again", not await pg.evaluate("()=>__stage380.playing")); await pg.unroute("**/media/filmtwo.webm*"); await pg.locator("[data-testid=redo]").click(); await pg.wait_for_function("()=>__stage380.playing&&__stage380.t>.3&&!__stage380.bad", timeout=30000); chk("…which plays it", await seen(pg, "redo") == 0); await c.close()

INIT = "window.__tn279=1;window.__tn282=1;"
async def site(b, w=1440, h=900, lang="en", extra="", **k):
    c = await b.new_context(viewport={"width": w, "height": h}, **k); pg = await c.new_page(); pg.reqs = []; pg.errs = []; pg.on("request", lambda r: pg.reqs.append(r.url)); pg.on("pageerror", lambda e: pg.errs.append(str(e)[:300])); await pg.add_init_script(INIT + f"if(!sessionStorage.q){{sessionStorage.q=1;localStorage.setItem('nooi.lang359',JSON.stringify({{l:'{lang}',at:Date.now()}}))}}" + extra)
    await pg.goto(B + "/"); await pg.wait_for_function("typeof S!=='undefined'&&API.mode==='server'"); await pg.evaluate("l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();go('image')}", lang); await pg.wait_for_timeout(2200); return c, pg
SECS = "()=>JSON.parse(localStorage.getItem('nooi.nav282')).secs"
short = lambda l: [[s["id"], s["en"], s["ar"], [t["v"] for t in s["tools"]]] for s in l]
async def nav(b):
    c, pg = await site(b); secs = await pg.evaluate(SECS)
    if WRITE: json.dump(secs, open(NAVF, "w"), ensure_ascii=False); print("written:", len(secs), "sections"); await c.close(); return
    chk("the editors' own copy of the sections is the site's", short(secs) == short(json.load(open(NAVF))), [short(secs), "python3 tests/v383.py write-nav"])
    ids = [s["id"] for s in secs]; chk("Edit stands beside Video, in the row", ids.index("edit") == ids.index("video") + 1 and await pg.evaluate("()=>[...document.querySelectorAll('.tnr279>.tni279:not([hidden])')].some(e=>/Edit/.test(e.textContent))"), ids); await c.close()
    for lang, W in (("en", 1440), ("ar", 1054), ("en", 800)):
        c, pg = await site(b, W, 761, lang); rows = {}
        rows["site"] = await pg.evaluate("()=>[...document.querySelectorAll('.tnr279>*:not([hidden]):not(.more279) .tnb279')].map(e=>e.textContent.trim()).filter(Boolean)")
        for u in ("/edit-room", "/studio/"):
            await pg.goto(B + u); await pg.locator("[data-testid=sitenav]").wait_for(timeout=20000); await pg.wait_for_timeout(1500); rows[u] = await pg.evaluate("()=>[...document.querySelectorAll('.sn-row>.sn-sec>a')].map(e=>e.textContent.trim())")
            r = await pg.evaluate("()=>{const n=document.querySelector('.sitenav'),W=innerWidth;return[document.documentElement.dir,document.documentElement.scrollWidth>W+1,[...n.querySelectorAll('.sn-row>*:not(.sn-sizer),.sn-end>*,.sn-logo')].map(e=>e.getBoundingClientRect()).filter(r=>r.width&&(r.left<-1||r.right>W+1)).length,Math.round(n.getBoundingClientRect().height)]}"); chk(f"{u} {lang} {W}: the row fits, in the page's direction", r[0] == ("rtl" if lang == "ar" else "ltr") and not r[1] and not r[2] and r[3] <= 52, r)
            await pg.hover("[data-testid=nav-video]"); await pg.locator("[data-testid=nav-pop]").wait_for(timeout=4000); t = await pg.evaluate("()=>{const p=document.querySelector('[data-testid=nav-pop]'),r=p.getBoundingClientRect();return[[...p.querySelectorAll('a')].map(a=>a.dataset.testid.slice(9)),r.left>=0&&r.right<=innerWidth,p.querySelectorAll('small').length]}"); chk(f"{u} {lang} {W}: Video opens its own tools", t[0] == [x["v"] for x in next(s for s in secs if s["id"] == "video")["tools"]] and t[1] and t[2] > 3, t); await pg.keyboard.press("Escape"); chk(f"{u} {lang} {W}: Escape closes it", await pg.locator("[data-testid=nav-pop]").count() == 0); await pg.mouse.move(W / 2, 700)
        n = min(len(x) for x in rows.values()); full = max(rows.values(), key=len)   # (a bar with less room folds more of them; the order never changes)
        chk(f"{lang} {W}: the same sections in the same order everywhere, Edit among them", n >= 3 and all([k for k in full if k in x] == x for x in rows.values()) and all(("Edit" if lang == "en" else "التحرير") in x for x in rows.values()), rows)
        if W == 1440:
            await pg.goto(B + "/studio/"); await pg.hover("[data-testid=nav-edit]"); await pg.locator("[data-testid=nav-tool-editroom]").click(); await pg.wait_for_url("**/edit-room*"); await pg.locator("[data-testid=nav-image]").click(); await pg.wait_for_url("**view=image*"); chk("a tool and a section open their pages", True)
            await pg.goto(B + "/edit-room"); await pg.locator("[data-testid=lang]").click(); await pg.wait_for_timeout(300); chk("the language changes from the row", await pg.evaluate("()=>document.documentElement.dir") == "rtl" and (await pg.locator("[data-testid=nav-edit]").inner_text()).strip() == "التحرير"); await pg.locator("[data-testid=site-theme]").click(); await pg.wait_for_timeout(300); chk("…and the theme", await pg.evaluate("()=>/light/.test(document.documentElement.dataset.theme||document.documentElement.className)"), await pg.evaluate("()=>document.documentElement.outerHTML.slice(0,200)"))
        chk(f"{lang} {W}: no errors", not pg.errs, pg.errs); await c.close()
    for lang, w in (("en", 360), ("ar", 360), ("en", 375), ("en", 430)):
        c = await b.new_context(viewport={"width": w, "height": 740}, has_touch=True, is_mobile=True); pg = await c.new_page()
        for u, s in (("/studio/", ".topbar"), ("/edit-room", ".rtop")):
            await pg.goto(B + u + "?lang=" + lang); await pg.locator("[data-testid=export]").first.wait_for(timeout=20000); await pg.wait_for_timeout(800); r = await pg.evaluate("s=>{const k=[...document.querySelectorAll(s+' button,'+s+' a')].map(e=>e.getBoundingClientRect()).filter(r=>r.width);return[Math.min(...k.map(r=>r.left)),Math.max(...k.map(r=>r.right))]}", s); chk(f"{u} {lang} {w}: every button of the phone's top bar is on the screen", r[0] >= 0 and r[1] <= w, r)
        await c.close()
    for lang in ("en", "ar"):
        c = await b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True); pg = await c.new_page()
        for u in ("/edit-room", "/studio/"):
            await pg.goto(B + u + "?lang=" + lang); await pg.locator("[data-testid=site-menu]").tap(timeout=20000); await pg.wait_for_timeout(300); await pg.locator("[data-testid=site-more-video]").tap(); r = await pg.evaluate("()=>{const l=document.querySelector('.sn-sheet'),b=l.getBoundingClientRect();return[[...l.querySelectorAll('.sn-acc>div:first-child>a')].map(a=>a.dataset.testid.slice(5)),l.querySelectorAll('.sn-sub a').length,b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight+1,[...l.querySelectorAll('a,button')].filter(e=>e.getBoundingClientRect().height<36).length]}")
            chk(f"{u} {lang} phone: the logo opens the same sections, their tools under them", r[0] == ids and r[1] == len(next(s for s in secs if s["id"] == "video")["tools"]) and r[2] and not r[3], r)
            if SH: await pg.screenshot(path=f"{SH}/sheet-{lang}-{u.strip('/')}.png")
        await c.close()

FONT = "s=>{const e=document.querySelector(s);if(!e)return null;const c=getComputedStyle(e);return[c.fontFamily.split(',')[0].replace(/\"/g,''),parseFloat(c.fontSize),c.textTransform]}"
async def type_(b):
    for lang, w in (("en", 1280), ("ar", 390)):
        ph = w < 700; c, pg = await site(b, w, 844, lang, has_touch=ph, is_mobile=ph); f = lambda s: pg.evaluate(FONT, s); got = {}
        for v in ("home", "image", "chars", "apps", "video", "voice"):
            await pg.evaluate("v=>go(v)", v); await pg.wait_for_timeout(900); got[v] = await f("#main>.view h1"); x = await pg.evaluate("()=>[document.documentElement.scrollWidth>innerWidth+1,[...document.querySelectorAll('#main>.view h1,#main>.view h2')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+3).map(e=>e.textContent.slice(0,40))]"); chk(f"{lang} {v}: titles fit", not x[0] and not x[1], x)
        chk(f"{lang}: every page's title in the one display type", all(x and x[0] == "Nooi Display" for x in got.values()), got); await pg.evaluate("go('apps')"); await pg.wait_for_timeout(700); chk(f"{lang}: section titles too", (await f("#main .view .ln383"))[0] == "Nooi Display")
        chk(f"{lang}: the {'Arabic' if lang == 'ar' else 'Latin'} face is really there", await pg.evaluate("t=>document.fonts.check('24px \"Nooi Display\"',t)", "ماذا" if lang == "ar" else "Create"))
        await pg.evaluate("go('home')"); await pg.wait_for_timeout(1500); g = await pg.evaluate("()=>{const l=[...document.querySelectorAll('.hero361 h1 .w121')].map(e=>e.getBoundingClientRect());return l.length}"); chk(f"{lang}: the words of the title rise one after another", g >= 4, g)
        for u in ("/edit-room", "/studio/"):
            await pg.goto(B + u); await pg.locator(".ns-promo").first.wait_for(timeout=20000); r = await f(".ns-promo"); chk(f"{lang} {u}: the same display type", r and r[0] == "Nooi Display", r)
        chk(f"{lang}: the pages ask no other site for their type", not [x for x in pg.reqs if "fonts.googleapis" in x and "studio" not in x and "Inter" not in x and "Luckiest" not in x], [x for x in pg.reqs if "googleapis" in x][:3]); await c.close()
    c, pg = await site(b, reduced_motion="reduce"); await pg.evaluate("go('home')"); await pg.wait_for_timeout(300); chk("nothing moves when the device asks for less motion", await pg.evaluate("()=>[...document.querySelectorAll('.hero361 h1,.hero361 h1 *')].every(e=>getComputedStyle(e).animationName==='none')")); await c.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        if WRITE: await nav(b)
        else:
            if "room" in ONLY: await room(b)
            if "nav" in ONLY: await nav(b)
            if "type" in ONLY: await type_(b)
        await b.close()
try:
    if "server" in ONLY and not WRITE: server()
    asyncio.run(main())
finally: srv.terminate()
if not WRITE: print("v383:", "OK" if not fails else f"FAILED {len(fails)}: " + "; ".join(fails) + " · " + " | ".join(WHY)[:1800])
sys.exit(1 if fails else 0)
