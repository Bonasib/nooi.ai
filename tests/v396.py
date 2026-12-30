#!/usr/bin/env python3
"""v396: the tools work together — every finished picture and video opens "Use it in…" and arrives in the next tool's box; every picture
box takes from the library, a paste or a drop; the main button of the longer tools stays in view; Motion studio and Community say what
to do; the hooks follow the page's language. No engine is called. Port 8397. Run: python3 tests/v396.py (SHOTS=dir, ONLY=en|ar)"""
import asyncio, json, os, signal, subprocess, sys, tempfile, time, urllib.request
from PIL import Image
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = int(os.environ.get("P396", 8397)); B = f"http://localhost:{PORT}"; SH = os.environ.get("SHOTS"); D = tempfile.mkdtemp(prefix="nooi-v396-"); fails = []
def ok(c, w, d=""): print(("✓ " if c else "✗ ") + w + ("" if c else f"  -> {str(d)[:700]}"), flush=True); c or fails.append(w)
os.makedirs(D + "/data"); os.makedirs(D + "/media")
for x in ("public", "node_modules"): os.symlink(f"{ROOT}/{x}", f"{D}/{x}")
Image.new("RGB", (800, 1000), (200, 120, 60)).save(D + "/media/pic.png"); Image.new("RGB", (600, 600), (60, 90, 200)).save(D + "/media/two.png")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=12:d=4", "-c:v", "libvpx-vp9", "-b:v", "300k", D + "/media/clip.webm"], check=True)
json.dump({"users": {"dev_u": {"plan": "studio", "planUntil": 4102444800000, "credits": 900, "jobs": {}}}}, open(D + "/data/db.json", "w"))
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env={**{k: v for k, v in os.environ.items() if not k.startswith(("KIE_", "NVIDIA", "MINIMAX", "SITE_DB"))}, "PORT": str(PORT), "SECRET_KEY": "k" * 40, "KIE_API_KEY": "x", "KIE_BASE_URL": "http://127.0.0.1:9", "NV_AUTOCHECK": "false"}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
for _ in range(120):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.25)
async def page(b, l, w, h):
    t = f"{l} {w}"; c = await b.new_context(viewport={"width": w, "height": h}, extra_http_headers={"X-Dev-User": "u"}, has_touch=w < 500); p = await c.new_page(); er = []; E = p.evaluate
    p.on("pageerror", lambda e: er.append(str(e)[:200])); p.on("console", lambda m: er.append(m.text[:200]) if "v396" in m.text else None); shot = lambda n: p.screenshot(path=f"{SH}/{l}-{n}.png")
    await p.goto(f"{B}/?lang={l}"); await p.wait_for_function("window.GO385")
    await E("""l=>{S.user=S.user||{name:'T',method:'email'};S.langAsked=1;S.myPlan='studio';S.credits=900;setUILang(l);document.querySelector('#modalRoot').innerHTML='';document.querySelector('#langsug')?.remove();
      const n=(id,kind,u)=>({id,kind,status:'complete',resultUrl:u,prompt:'a '+id,aspect:'4:5',dur:4,created:Date.now(),meta:{}});S.jobs=[n('p1','image','/media/pic.png'),n('p2','image','/media/two.png'),n('v1','video','/media/clip.webm')];renderAll()}""", l)
    g = lambda v: E("v=>{go(v)}", v); wait = p.wait_for_timeout
    miss = await E("()=>USE396.flatMap(x=>[x[2]]).concat('share','explore','library','use396','lib396').filter(k=>!ICONS[k])"); ok(not miss, f"{t}: every icon exists", miss)
    # the picture opened large → Use it in…
    await g("image"); await wait(700); await p.locator('.gc98[data-open98="p1"]').first.click(position={"x": 40, "y": 60}); await p.wait_for_selector(".lb98 .use396b"); SH and await shot("lightbox"); await p.click(".lb98 .use396b"); await p.wait_for_selector(".use396"); await wait(500)
    l1 = await E("()=>[...document.querySelectorAll('.ub396')].map(b=>b.dataset.v)"); ok(l1 == ["anim", "light", "fix", "swap", "ref", "greet", "ugc", "move", "board", "slides", "forge", "up"], f"{t}: a picture offers the tools that take a picture", l1); SH and await shot("use")
    s = await E("()=>{const s=document.querySelector('#modalRoot .sheet');return s.scrollWidth-s.clientWidth}"); ok(s <= 1, f"{t}: the sheet fits the screen", s)
    await p.click('.ub396[data-v=light]'); await p.wait_for_function("S.view==='relight344'&&M.rl344&&M.rl344.file&&!document.querySelector('.lb98')&&!document.querySelector('#modalRoot .use396')"); sz = await E("()=>[M.rl344.file.size>300,RL344().mode]"); ok(sz == [True, "light"], f"{t}: the picture arrives in Relight", sz)
    async def use(j, v): await E("j=>useSheet396(j)", j); await p.click(f'.ub396[data-v={v}]'); await p.wait_for_function("!document.querySelector('#modalRoot .use396')")
    for v, test in (("fix", "S.view==='relight344'&&RL344().mode==='fix'&&!!M.rl344.file"), ("swap", "S.view==='swap343'&&!!M.fs343t.file"), ("greet", "S.view==='greet342'&&!!M.gr342.file"), ("ugc", "S.view==='ugcads'&&!!M.ugcP.file"), ("ref", "S.view==='image'&&!!M.iRef.file"), ("anim", "S.view==='video'&&S.draft.startJob==='p1'"), ("move", "S.view==='motion'&&MC83().mode==='moves'&&/pic.png/.test(M.mcChar.remote)"), ("board", "S.view==='board347'&&pics347().length>0"), ("slides", "S.view==='slideshow'&&SS83().pics.length>0"), ("up", "S.view==='finish'&&S.tools.finish.src==='p1'")):
        await use("p1", v)
        try: await p.wait_for_function(test, timeout=9000); r = 1
        except Exception: r = await E("()=>[S.view,document.querySelector('#toast')?.textContent]")
        ok(r == 1, f"{t}: “{v}” takes the picture along", r)
    await E("useSheet396('v1')"); l2 = await E("()=>[...document.querySelectorAll('.ub396')].map(b=>b.dataset.v)"); ok(l2 == ["room", "edit", "person", "dub", "up"], f"{t}: a video offers the tools that take a video", l2)
    await p.click('.ub396[data-v=person]'); await p.wait_for_function("S.view==='motion'&&/clip.webm/.test(M.mcMove&&M.mcMove.remote)"); await use("v1", "dub"); await p.wait_for_function("S.view==='subs'&&S.subs.src.job==='v1'"); ok(True, f"{t}: the video arrives in Replace the person and in Dubbing")
    # from the library, a paste, a drop
    await E("()=>{delete M.fs343f;delete M.fs343t}"); await g("swap343"); await wait(700); n = await p.locator(".lib396").count(); await p.locator(".lib396").first.click(); await p.wait_for_selector(".lb396 [data-act=pick396]"); SH and await shot("library"); await p.locator(".lb396 [data-u$='two.png']").click(); await p.wait_for_function("M.fs343f&&M.fs343f.file"); ok(n == 2, f"{t}: Face swap: each of the two boxes takes from the library", n); await wait(400)
    await E("""async()=>{const f=new File([await(await fetch('/media/pic.png')).blob()],'x.png',{type:'image/png'}),d=new DataTransfer();d.items.add(f);document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true}))}"""); await p.wait_for_function("M.fs343t&&M.fs343t.file"); ok(await E("()=>S.view") == "swap343", f"{t}: a pasted picture goes in the empty box")
    await E("()=>{delete M.gr342}"); await g("greet342"); await wait(500); await E("async()=>routeFiles([new File([await(await fetch('/media/pic.png')).blob()],'x.png',{type:'image/png'})])"); await p.wait_for_function("M.gr342&&M.gr342.file"); ok(await E("()=>S.view") == "greet342", f"{t}: a dropped picture stays on this page")
    # the button in reach; no page wider than the screen
    for v in ("greet342", "swap343", "relight344", "drama346", "coloring"):
        await g(v); await E("()=>document.querySelector('#main').scrollTo(0,0)"); await wait(700); r = await E("()=>{const b=document.querySelector('.go118 .btn'),r=b&&b.getBoundingClientRect(),m=document.querySelector('#main'),e=b&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return b?[Math.round(r.bottom),innerHeight,b.contains(e),m.scrollWidth-m.clientWidth,innerWidth<768?Math.round(document.querySelector('#bottomnav').getBoundingClientRect().top-document.querySelector('.go118').getBoundingClientRect().bottom):0]:null}")
        ok(r and r[0] <= r[1] and r[2] and r[3] <= 1 and abs(r[4]) <= 1, f"{t}: {v}: the main button is in view without scrolling", r); SH and await shot(v)
    await g("forge388"); await wait(600); SH and await shot("forge"); await E("()=>{window.__to='';forge392.to=u=>{window.__to=u}}"); await p.locator('[data-act="idea396"]').nth(2).click(); await p.wait_for_function("window.__to"); box = await E("()=>new Promise(o=>{const q=indexedDB.open('nooi-forge-in',1);q.onsuccess=()=>{const r=q.result.transaction('in').objectStore('in').get('now');r.onsuccess=()=>o([r.result.words,r.result.seconds])}})"); ok(await p.locator(".idc396").count() == 6 and box[1] == 15 and ("app" in box[0] or "تطبيق" in box[0]), f"{t}: Motion studio starts from an idea", box)
    await g("community204"); await p.wait_for_selector(".cmg396"); await wait(300); SH and await shot("community"); ok(await p.locator(".cme396").count() == 3, f"{t}: an empty Community says how to begin")
    await g("hooks"); await wait(400); hl = await E("()=>S.hk.lang"); await p.locator('[data-act="hk-lang"][data-code="fr"]').first.click(); await g("home"); await g("hooks"); await wait(300); ok(hl == l and await E("()=>S.hk.lang") == "fr", f"{t}: hooks speak the page's language until you choose", hl)
    await g("library"); await wait(500); SH and await shot("lib"); ok(await E("()=>{const h=document.querySelector('#main h1'),p=document.querySelector('[data-act=pj-save]');return !!(h.compareDocumentPosition(p)&4)}"), f"{t}: the library's title comes first")
    if w < 500:
        for v in ("board", "story"):
            await g(v); await wait(700); r = await E("()=>{const m=document.querySelector('#main .mode93'),a=m.querySelector('[aria-selected=true],[aria-pressed=true]').getBoundingClientRect(),b=m.getBoundingClientRect();return[a.left-b.left,b.right-a.right].map(Math.round)}"); ok(min(r) >= -2, f"{t}: {v}: the open mode is in view", r)
        await g("world"); await wait(900); r = await E("()=>[...document.querySelectorAll('.nw215tabs button span')].map(s=>s.getClientRects().length)"); q = await E("()=>{const a=document.querySelector('.nw215lens').getBoundingClientRect(),b=[...document.querySelectorAll('.nw-stage button')].filter(x=>!x.closest('.nw215lens')&&x.offsetWidth).map(x=>x.getBoundingClientRect());return b.filter(r=>r.left<a.right-1&&r.right>a.left+1&&r.top<a.bottom-1&&r.bottom>a.top+1).length}"); ok(q == 0, f"{t}: the stage's buttons don't lie on each other", q); ok(r and max(r) == 1, f"{t}: 3D World's tabs keep their words whole", r); SH and await shot("world")
        await E("()=>document.querySelector('[data-act=ui-lang]').click()"); await p.wait_for_selector('#modalRoot [data-code="uk"]'); await wait(400); r = await E("()=>[...document.querySelectorAll('#modalRoot .tiles [data-code]')].filter(b=>{const l=b.querySelector('.lb')||b,q=document.createRange();q.selectNodeContents(l);const r=q.getBoundingClientRect(),o=b.getBoundingClientRect();return r.left<o.left||r.right>o.right}).map(b=>b.dataset.code)"); ok(not r, f"{t}: every language's name fits its tile", r); SH and await shot("lang")
    ok(not er, f"{t}: no page errors", er[:3]); await c.close()
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        async def one(l, w, h):
            try: await page(b, l, w, h)
            except Exception as e: import traceback; ok(False, l + " stopped", [x.line for x in traceback.extract_tb(e.__traceback__) if x.filename == __file__][-1:] + [repr(e)])
        await asyncio.gather(*[one(*x) for x in (("en", 1280, 860), ("ar", 390, 844)) if x[0] in os.environ.get("ONLY", "en,ar")]); await b.close()
try: asyncio.run(main())
finally: os.killpg(srv.pid, signal.SIGTERM)
print("v396:", "ALL OK" if not fails else f"{len(fails)} FAILED"); sys.exit(1 if fails else 0)
