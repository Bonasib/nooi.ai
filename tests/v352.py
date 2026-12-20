#!/usr/bin/env python3
"""v352: the page sent in parts (each kept a year by the browser; an update changes one or two) and the crew scene above the
home box — the nine agents come out of the door and go to their places on a small film set. Port 8852."""
import os, sys, subprocess, tempfile, time, urllib.request, json, re
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8852; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v352-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
# an update that changes the last block changes only the last parts
r = subprocess.run(["node", "-e", """
import('./lib/static124.js').then(m=>{const fs=require('fs');const src=fs.readFileSync('public/index.html','utf8');
const a=m.splitPage352(Buffer.from(src)),b=m.splitPage352(Buffer.from(src.replace("const DOING352={","const DOING352X=1;const DOING352={")));
const an=a.parts.map(p=>p.name),bn=b.parts.map(p=>p.name);console.log(JSON.stringify({n:an.length,changed:bn.filter(x=>!an.includes(x)).length,html:a.html.length,first:a.parts[0].code.length}))})"""], cwd=ROOT, capture_output=True, text=True)
sp = json.loads(r.stdout.strip() or "{}")
ok(sp.get("n", 0) >= 10 and sp.get("changed") == 1 and sp.get("html", 1e9) < 60000, f"the page is cut into parts; a change in one block changes one part {sp}")
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    html = urllib.request.urlopen(B + "/").read().decode("utf8")
    srcs = re.findall(r'<script src="(/p/[0-9a-f]{16}\.js)"', html); css = re.findall(r'<link rel="stylesheet" href="(/p/[0-9a-f]{16}\.css)"', html)
    ok(len(srcs) >= 10 and len(css) == 1 and 'class="boot279"' in html, f"the page names {len(srcs)} script parts and {len(css)} style sheet; the first picture is still in it")
    rq = urllib.request.Request(B + srcs[-1], headers={"accept-encoding": "br"}); rs = urllib.request.urlopen(rq)
    cc = rs.headers.get("cache-control", ""); et = rs.headers.get("etag")
    ok("immutable" in cc and "31536000" in cc and rs.headers.get("content-encoding") in ("br", "gzip", None), f"a part is kept a year ({cc}, {rs.headers.get('content-encoding')})")
    try: urllib.request.urlopen(urllib.request.Request(B + srcs[-1], headers={"if-none-match": et})); c304 = 200
    except urllib.error.HTTPError as e: c304 = e.code
    ok(c304 == 304, "asked again with its tag: 304")
    try: urllib.request.urlopen(B + "/p/0000000000000000.js"); c404 = 200
    except urllib.error.HTTPError as e: c404 = e.code
    ok(c404 == 404, "an unknown part: 404")
    time.sleep(.5); ok(len(os.listdir(D + "/data/pcache")) >= len(srcs), "the parts are also kept on disk (a page opened before a restart still finds them)")
    with sync_playwright() as p:
        b = p.chromium.launch()
        SET = "l=>{QK361.pin=true;S.langAsked=true;document.getElementById('langsug')?.remove();S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';go('home');renderAll();setTimeout(()=>{document.getElementById('modalRoot').innerHTML=''},50)}"
        ctx = b.new_context(viewport={"width": 1440, "height": 900}); pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000); pg.wait_for_timeout(800)
        ok(pg.evaluate("()=>typeof scene352==='function'&&typeof renderView==='function'&&BOTS.length===9&&document.querySelectorAll('script[src^=\"/p/\"]').length>=10"), "the page runs from its parts")
        pg.reload(); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
        t = pg.evaluate("()=>performance.getEntriesByType('resource').filter(e=>/\\/p\\/[0-9a-f]{16}\\./.test(e.name)).map(e=>[e.name.slice(-8),e.transferSize])"); t=[x[1] for x in t]
        ok(len(t) >= 10 and all(x == 0 for x in t), f"opened again: every part comes from the browser's own copy ({sum(t)} bytes over the network)")
        pg.evaluate(SET, "en"); pg.wait_for_selector(".sc352")
        pg.wait_for_timeout(250)
        r = pg.evaluate("""()=>{const st=document.querySelector('.sc352').getBoundingClientRect(),d=document.querySelector('.dor352').getBoundingClientRect();
          const a=[...document.querySelectorAll('.sc352 .ag352')].map(e=>{const r=e.getBoundingClientRect();return Math.hypot(r.left+r.width/2-(d.left+d.width/2),r.bottom-d.bottom)});return {n:a.length,nearDoor:a.filter(x=>x<st.width*.12).length,anims:document.getAnimations().length}}""")
        ok(r["n"] == 9 and r["nearDoor"] >= 5 and r["anims"] > 9, f"the agents start at the door {r}")
        pg.wait_for_timeout(6500)
        r = pg.evaluate("""()=>{const q=s=>document.querySelector(s),R=e=>e.getBoundingClientRect();const st=R(q('.sc352'));
          const ag=id=>R(q('.s-'+id+' .ag352'));const tw=R(q('.s-proof .pb352')),mx=ag('director'),iris=ag('proof');
          const all=[...document.querySelectorAll('.sc352 .ag352')].map(R);
          return {inside:all.every(r=>r.left>=st.left-2&&r.right<=st.right+2&&r.top>=st.top-2&&r.bottom<=st.bottom+2),irisHigh:iris.bottom<st.top+st.height*.45,maxUp:mx.bottom<R(q('.s-director .pb352')).bottom-8,
            walking:document.querySelectorAll('.walk352').length,imgs:[...document.querySelectorAll('.ag352 img')].every(i=>i.naturalWidth>300&&i.naturalWidth/i.naturalHeight>1.2),over:document.documentElement.scrollWidth-innerWidth}}""")
        ok(r["inside"] and r["irisHigh"] and r["maxUp"] and r["walking"] == 0 and r["imgs"] and r["over"] <= 0, f"at their places: the proofreader on the tower, the director on his chair, all inside the stage {r}")
        pg.screenshot(path=D + "/scene.png", clip=pg.locator(".sc352").bounding_box())
        pg.locator(".s-cine .ag352").click(force=True); pg.wait_for_timeout(400)
        ok(pg.evaluate("()=>{const s=document.querySelector('.s-cine');return s.classList.contains('say352')&&getComputedStyle(s.querySelector('.bub352')).opacity>.5&&/Framing the shot/.test(s.querySelector('.bub352').textContent)}"), "a tap: the agent says what it is doing")
        pg.evaluate("()=>document.querySelector('.sc352').scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        pg.locator(".dor352").click(force=True); pg.wait_for_timeout(200)
        ok(pg.evaluate("()=>document.querySelectorAll('.walk352').length>=5"), "a tap on the door calls them in again")
        pg.evaluate("()=>{S.jobs.unshift({id:'jb352',kind:'video',status:'rendering',created:Date.now(),model:'kling30',prompt:'x',meta:{}});liveBots()}"); pg.wait_for_timeout(300)
        r = pg.evaluate("()=>{const b=busyBots();return {b:Object.keys(b),on:[...document.querySelectorAll('.stn352.busy352')].map(s=>s.dataset.bot)}}")
        ok(len(r["on"]) >= 1 and set(r["on"]) <= set(r["b"]), f"the agents busy with your job light up and say so {r}")
        pg.evaluate("()=>{S.jobs=S.jobs.filter(j=>j.id!=='jb352')}")
        pg.wait_for_timeout(300); pg.evaluate("()=>renderView()"); pg.wait_for_timeout(300)
        ok(pg.evaluate("()=>!!document.querySelector('.sc352 .stk352 .stk345w')"), "the stickers sit in their own row on the stage")
        ok(not errs, f"no page errors {errs}"); ctx.close()
        # phone, Arabic
        ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000); pg.wait_for_timeout(600)
        pg.evaluate(SET, "ar"); pg.wait_for_selector(".sc352.narrow"); pg.wait_for_timeout(7000)
        r = pg.evaluate("""()=>{const R=e=>e.getBoundingClientRect(),st=R(document.querySelector('.sc352'));const all=[...document.querySelectorAll('.sc352 .ag352')].map(R);
          return {n:all.length,inside:all.every(r=>r.left>=st.left-2&&r.right<=st.right+2&&r.top>=st.top-2&&r.bottom<=st.bottom+2),h:st.height,over:document.documentElement.scrollWidth-innerWidth,lbl:document.querySelector('.s-writer .ag352').getAttribute('aria-label')}}""")
        ok(r["n"] == 9 and r["inside"] and 250 < r["h"] < 380 and r["over"] <= 0 and "يكتب القصة" in r["lbl"], f"ar 390: the scene fits the phone {r}")
        wide = pg.evaluate("()=>[...document.querySelectorAll('.sc352 *')].filter(e=>!e.closest('.agc201s,.bns345')&&(e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left<-1)).map(e=>(e.getAttribute('class')||e.tagName)+'#'+(e.closest('[class]:not(path):not(svg):not(g)')?.className||'')+'<'+(e.closest('.stn352')?.dataset.bot||'')+'>'+(e.getAttribute('d')||'').slice(0,30)+':'+Math.round(e.getBoundingClientRect().left)+'..'+Math.round(e.getBoundingClientRect().right))")
        ok(not wide, f"ar 390: nothing in the scene reaches past the screen's edges {wide}")
        pg.screenshot(path=D + "/scene-ar.png", clip=pg.locator(".sc352").bounding_box())
        pg.locator(".s-proof .ag352").tap(); pg.wait_for_timeout(300)
        ok(pg.evaluate("()=>document.querySelector('.s-proof').classList.contains('say352')"), "ar 390: a tap shows what the proofreader is doing")
        ok(not errs, f"ar 390: no page errors {errs}"); ctx.close()
        # reduced motion: they are at their places at once
        ctx = b.new_context(viewport={"width": 1280, "height": 800}, reduced_motion="reduce"); pg = ctx.new_page()
        pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000); pg.wait_for_timeout(600)
        pg.evaluate(SET, "en"); pg.wait_for_selector(".sc352"); pg.wait_for_timeout(400)
        ok(pg.evaluate("()=>document.querySelectorAll('.walk352').length===0&&document.querySelector('.sc352').getAnimations({subtree:true}).filter(a=>a.playState==='running').length===0"), "reduced motion: no walking, nothing moving")
        ctx.close(); b.close()
finally:
    srv.terminate()
print("shots:", D)
print("v352:", "PASS" if not fails else f"FAIL {len(fails)}"); sys.exit(1 if fails else 0)
