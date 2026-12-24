"""v367: the characters on a film set (cut out, relit, a camera with depth, a sweep of light between shots; stills without WebGL) and the box's
choices as wheels turned with a finger, the example above following them."""
import glob, os, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8868; B = f"http://localhost:{PORT}"; bad = []
def ok(n, c, d=""):
    print(("  ok   " if c else "  FAIL ") + n + ("" if c else f"  -> {d}"))
    if not c: bad.append(n)
C = ROOT + "/public/cast/"; ids = [os.path.basename(d[:-1]) for d in glob.glob(C + "*/")]
miss = [i + "/" + k for i in ids for k in (["smile", "neutral", "threeq", "surprise", "closed", "ah", "front", "left", "back", "right"] if os.path.exists(f"{C}{i}/v-smile.webp") else ["photo"]) for t in "cnp" if not os.path.exists(f"{C}{i}/{t}-{k}.webp")]
ok("every character has its cut-out, relief and still for every shot", len(ids) == 40 and not miss, miss[:6])
tmp = tempfile.mkdtemp(prefix="nooi-v367-"); [os.makedirs(tmp + d) for d in ("/media", "/data")]; os.symlink(ROOT + "/public", tmp + "/public"); os.symlink(ROOT + "/node_modules", tmp + "/node_modules")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=tmp, env={**os.environ, "PORT": str(PORT), "PUBLIC_BASE_URL": B, "FIREBASE_PROJECT_ID": "", "NOOI_LAUNCH": "open"}, stdout=open(tmp + "/log", "w"), stderr=subprocess.STDOUT)
SUM = "()=>{const c=document.querySelector('.cn367 canvas'),d=document.createElement('canvas');d.width=d.height=24;const x=d.getContext('2d');x.drawImage(c,0,0,24,24);return[...x.getImageData(0,0,24,24).data]}"
diff = lambda a, b: sum(abs(x - y) for x, y in zip(a, b)) / len(a)
try:
    for _ in range(100):
        try: urllib.request.urlopen(B + "/v1/health", timeout=2); break
        except Exception: time.sleep(.2)
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        for (w, h, lang, still) in [(390, 760, "ar", False), (1280, 800, "en", False), (360, 640, "en", True)]:
            ph = w < 768; ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=ph, is_mobile=ph, reduced_motion="reduce" if still else "no-preference"); ctx.add_init_script("window.__w367=true;window.__tn279=true;window.__tn282=true" + (";HTMLCanvasElement.prototype.getContext=(o=>function(k){return /webgl/.test(k)?null:o.apply(this,arguments)})(HTMLCanvasElement.prototype.getContext)" if still else ""))
            pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); E = pg.evaluate; t = f"{lang} {w} "
            pg.goto(B + "/"); pg.wait_for_function("typeof S!=='undefined'&&API.mode==='server'", timeout=30000)
            E("l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();S.img.cine93={};go('image');S.adv361=true}", lang); pg.wait_for_timeout(900)
            E("()=>{ALL366.on=true;ST93().open='i_light';renderView()}"); pg.wait_for_timeout(900)
            r = E("()=>({n:document.querySelectorAll('#sec93-i_light .dw367').length,tiles:[...document.querySelectorAll('#sec93-i_light .tile')].filter(b=>b.offsetWidth).length,fit:[...document.querySelectorAll('#sec93-i_light .dr367')].every(x=>x.getBoundingClientRect().right<=innerWidth)})")
            ok(t + "light: four wheels side by side, the tiles aside", r["n"] == 4 and r["tiles"] == 0 and r["fit"], r)
            box = E("()=>{const w=document.querySelector('#sec93-i_light .dw367');w.scrollIntoView({block:'nearest'});const r=w.getBoundingClientRect();return[r.x+r.width/2,r.y+140]}"); src = E("document.querySelector('#sec93-i_light .sc357 img').src")
            if ph:
                c = ctx.new_cdp_session(pg); c.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": box[0], "y": box[1]}]})
                for d in range(8, 100, 8): c.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": box[0], "y": box[1] - d}]}); pg.wait_for_timeout(16)
                c.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            else: pg.mouse.move(*box); pg.mouse.down(); pg.mouse.move(box[0], box[1] - 78, steps=8); pg.mouse.up()
            pg.wait_for_timeout(1500); v = E("S.img.cine93.light"); ok(t + "a turn of the wheel chooses, and the example above is that light", bool(v) and E("document.querySelector('#sec93-i_light .sc357 img').src") != src and E("()=>{const w=document.querySelector('#sec93-i_light .dw367');return Math.abs(w.scrollTop/38-Math.round(w.scrollTop/38))<.05}"), v)
            E("()=>[...document.querySelectorAll('#sec93-i_light .dw367')][1].focus({preventScroll:true})"); pg.keyboard.press("ArrowDown"); pg.wait_for_timeout(1200); ok(t + "the keyboard turns it too; the first wheel keeps its choice", E("S.img.cine93.lightdir") == "front" and E("S.img.cine93.light") == v, E("S.img.cine93"))
            pg.locator("#sec93-i_light [data-act=tg367]").click(); pg.wait_for_timeout(600); ok(t + "all as pictures when you want", E("[...document.querySelectorAll('#sec93-i_light .tile')].filter(b=>b.offsetWidth).length") > 15 and E("document.querySelectorAll('.dw367').length") == 0); E("()=>{S.tiles367=false;ST93().open='';persist();renderView()}"); pg.wait_for_timeout(300)
            E("()=>[...document.querySelectorAll('.pk84c')].find(b=>/^style/.test(b.dataset.key)).click()"); pg.wait_for_timeout(900); w0 = E("S.img.style"); E("()=>{const w=document.querySelector('.pk84s .dw367');w.scrollTop+=38*2}"); pg.wait_for_timeout(700)
            ok(t + "style: the wheel under a big example, Done takes it", E("!!document.querySelector('.px367 img')") and E("S.img.style") == w0); pg.locator("[data-act=dn367]").click(); pg.wait_for_timeout(600); ok(t + "style taken", E("S.img.style") != w0 and E("!document.querySelector('.pk84s')"))
            E("()=>{ALL366.on=false;go('chars')}"); pg.wait_for_selector("#main .ch364 .cc273", timeout=15000); pg.wait_for_timeout(700)
            r = E("async()=>{const a=[...document.querySelectorAll('.ch364 .cc273 .pt364>img:first-child')];await Promise.all(a.map(i=>{i.loading='eager';return i.decode().catch(()=>{})}));return[a.length,a.filter(i=>/\\/p-/.test(i.src)&&i.naturalWidth>100).length]}"); ok(t + "every card is a still from the set", r == [40, 40], r)
            E("()=>{CAST.open='cast-omar';V366.i=0;castSheet273()}")
            if still:
                pg.wait_for_timeout(900); ok(t + "no WebGL, reduced motion: the still, no movement", E("!document.querySelector('.cn367').classList.contains('on')&&/p-smile/.test(document.querySelector('.st367').src)")); E("()=>show366(3,true)"); pg.wait_for_timeout(300); ok(t + "and the next still", E("/p-surprise/.test(document.querySelector('.st367').src)"))
            else:
                pg.wait_for_function("document.querySelector('.cn367.on')", timeout=15000); E("()=>clearInterval(GL366.t)"); pg.wait_for_timeout(500); a = E(SUM); pg.wait_for_timeout(2500); m = E(SUM); ok(t + "the shot is lit and moves", 25 < sum(m) / len(m) < 190 and diff(a, m) > .6, (sum(m) / len(m), diff(a, m)))
                E("()=>show366(3,true)"); pg.wait_for_timeout(6500); n = E(SUM); ok(t + "the next shot is another picture", diff(m, n) > 5 and E("CN367.win.n") == 3, diff(m, n)); E("()=>closeSheet()"); pg.wait_for_timeout(500); ok(t + "closing the window frees the film", E("CN367.win===null"))
            ok(t + "no page errors", not errs, errs[:3]); ctx.close()
        b.close()
finally: srv.terminate(); shutil.rmtree(tmp, ignore_errors=True)
print("v367", "PASS" if not bad else "FAIL: " + ", ".join(bad)); sys.exit(1 if bad else 0)
