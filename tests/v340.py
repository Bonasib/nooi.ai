#!/usr/bin/env python3
"""v340: model spec pills — every engine in the home engine list and on the Video page shows its best quality, its longest
shot and whether it makes sound, with TOP on the three strongest and NEW on new ones. Port 8841."""
import os, sys, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8841; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v340-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, lang in [(1440, "en"), (390, "ar")]:
            pg = b.new_page(viewport={"width": w, "height": 900 if w > 800 else 844}); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'&&API.cfg&&API.cfg.caps187", timeout=30000)
            pg.evaluate("l=>{QK361.pin=true;S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';S.hf.tab='video';go('home')}", lang); pg.wait_for_timeout(1200)
            pre = f"{w}/{lang}: "
            pg.evaluate("hfModelSheet()"); pg.wait_for_timeout(500)
            r = pg.evaluate("""()=>{const rows=[...document.querySelectorAll('.hfsheet .hfmodel[data-v]')];const g=v=>rows.find(b=>b.dataset.v===v);
              const txt=b=>b?[...b.querySelectorAll('.sp340')].map(x=>x.textContent.trim()):[];
              return {n:rows.length,withP:rows.filter(b=>b.dataset.v!=='auto'&&b.querySelector('.sps340')).length,top:document.querySelectorAll('.hfsheet .sp340.top').length,
                k40:txt(g('kling40')),auto:txt(g('auto')),
                snd:rows.filter(b=>b.dataset.v!=='auto').every(b=>{const off=cap187(b.dataset.v).audio===false;return !!b.querySelector('.sp340.'+(off?'off':'snd'))}),
                res:rows.filter(b=>b.dataset.v!=='auto').every(b=>txt(b).includes(res340(b.dataset.v))),over:rows.some(b=>b.scrollWidth>b.clientWidth+2)}}""")
            ok(r["n"] > 5 and r["withP"] == r["n"] - 1, pre + f"every engine has pills ({r['withP']}/{r['n']-1})")
            ok(r["top"] == 3, pre + f"TOP on the three strongest ({r['top']})")
            k = " ".join(r["k40"])
            ok(("30" in k) and ("1080p" in k or "4K" in k or "2K" in k), pre + f"Kling 4.0 says 30 s and its quality {r['k40']}")
            ok(r["snd"] and r["res"], pre + "each engine's sound and best quality match the server's table (caps187)")
            ok(len(r["auto"]) == 0 or all(("s" not in x and "ث" not in x) for x in r["auto"][1:]), pre + f"nooi Auto has no specs {r['auto']}")
            ok(not r["over"], pre + "pills don't overflow the rows")
            # picture engines: badges only
            pg.evaluate("document.getElementById('modalRoot').innerHTML='';S.hf.tab='image';hfModelSheet()"); pg.wait_for_timeout(500)
            r = pg.evaluate("()=>({n:document.querySelectorAll('.hfsheet .sp340').length,spec:[...document.querySelectorAll('.hfsheet .sp340')].filter(x=>!x.classList.contains('top')&&!x.classList.contains('new')).length})")
            ok(r["n"] >= 3 and r["spec"] == 0, pre + f"picture engines get TOP / NEW only {r}")
            # Video page cards
            pg.evaluate("document.getElementById('modalRoot').innerHTML='';go('video')"); pg.wait_for_timeout(1200)
            r = pg.evaluate("""()=>{const c=[...document.querySelectorAll('button.model[data-set="draft.model"]')];return {n:c.length,p:c.filter(b=>b.querySelector('.sps340')).length}}""")
            ok(r["n"] > 3 and r["p"] >= r["n"] - 1, pre + f"Video page engine cards carry pills {r}")
            ok(not errs, pre + f"no page errors {errs[:2]}")
            if os.environ.get("SHOTS"): pg.evaluate("S.hf.tab='video';go('home');setTimeout(hfModelSheet,300)"); pg.wait_for_timeout(900); pg.screenshot(path=f"{os.environ['SHOTS']}/v340-{w}.png")
            pg.close()
        b.close()
finally:
    srv.terminate()
print("v340:", "fails " + str(fails) if fails else "fails []"); sys.exit(1 if fails else 0)
