#!/usr/bin/env python3
"""v338: My looks in nooi Studio's box (save the whole set-up, put it back, delete with undo) and New / Top badges on the
tool cards. Port 8838."""
import os, sys, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8839; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v338-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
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
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
            pg.evaluate("l=>{QK361.pin=true;S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';S.draft.cine93={};S.looks338=[];go('video')}", lang); pg.wait_for_timeout(1200)
            pre = f"{w}/{lang}: "
            pg.evaluate("()=>{ST93().open='look';renderView()}"); pg.wait_for_timeout(500)
            r = pg.evaluate("()=>({ml:!!document.querySelector('#sec93-look .ml338'),dis:document.querySelector('[data-act=\"look338-save\"]').disabled})")
            ok(r["ml"] and r["dis"], pre + f"My looks in the Look section, Save off with nothing set {r}")
            pg.evaluate("()=>{const c=cine93();Object.assign(S.draft.cine93,{cam:'film35',lens:'anamorphic',light:'golden',genre:'noir',tempo:'calm',pal:'teal',moves:['dollyIn','crane']});renderView()}"); pg.wait_for_timeout(500)
            pg.fill("#ml338n", "Night noir"); pg.click("[data-act='look338-save']"); pg.wait_for_timeout(500)
            r = pg.evaluate("()=>({n:S.looks338.length,name:S.looks338[0]&&S.looks338[0].n,v:S.looks338[0]&&S.looks338[0].v,on:!!document.querySelector('.mlc338.on'),chip:document.querySelector('.o93[data-o93=\"look\"] .o93v').textContent})")
            ok(r["n"] == 1 and r["name"] == "Night noir" and r["v"]["genre"] == "noir" and r["v"]["moves"] == ["dollyIn", "crane"] and r["on"] and r["chip"] == "Night noir", pre + f"saved with its name, lit, the chip says it {r}")
            pg.evaluate("()=>{S.draft.cine93={};cine93();renderView()}"); pg.wait_for_timeout(400)
            pg.click("[data-act='look338'][data-i='0']"); pg.wait_for_timeout(500)
            c = pg.evaluate("cine93()")
            ok(c.get("cam") == "film35" and c.get("lens") == "anamorphic" and c.get("pal") == "teal" and c.get("moves") == ["dollyIn", "crane"], pre + f"one tap puts the whole look back {c}")
            wds = pg.evaluate("cineWords93()").lower()
            ok("35mm" in wds and "film noir" in wds and "teal" in wds and "dolly in" in wds, pre + f"its words reach the engine: {wds[:140]}")
            pg.evaluate("()=>{S.draft.cine93.light='';renderView()}"); pg.wait_for_timeout(300)
            pg.click("[data-act='look338-del'][data-i='0']"); pg.wait_for_timeout(400)
            ok(pg.evaluate("S.looks338.length") == 0, pre + "deleted")
            pg.evaluate("()=>{const b=document.querySelector('#toast button.act,#toast [data-act],#toast button');b&&b.click()}"); pg.wait_for_timeout(400)
            ok(pg.evaluate("S.looks338.length") == 1, pre + "Undo brings it back")
            ov = pg.evaluate("document.documentElement.scrollWidth-innerWidth")
            ok(ov <= 1, pre + f"nothing sideways ({ov})")
            pg.evaluate("()=>{go('apps')}"); pg.wait_for_timeout(800)
            r = pg.evaluate("()=>{const g=k=>{const t=document.querySelector('.tool[data-go=\"'+k+'\"] .bd338');return t?t.className.split(' ')[1]:''};const t=document.querySelector('.tool .bd338'),tb=t&&t.closest('.tool').getBoundingClientRect(),bb=t&&t.getBoundingClientRect();return{video:g('video'),image:g('image'),edit:g('edit'),inside:!t||(bb.left>=tb.left-1&&bb.right<=tb.right+1),n:document.querySelectorAll('.tool .bd338').length}}")
            ok(r["image"] == "top" and r["edit"] == "new" and r["video"] == "new" and r["inside"] and r["n"] >= 3, pre + f"New / Top badges on the tool cards {r}")
            ok(not errs, pre + f"no page errors {errs}")
            pg.close()
        b.close()
finally:
    srv.terminate()
print("v338:", "OK" if not fails else f"{len(fails)} FAILED"); sys.exit(1 if fails else 0)
