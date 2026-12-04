#!/usr/bin/env python3
"""v353: nooi Studio's box grouped like the reference — Camera (Setup wheels · Lens & body cards · Movement) and Film setup
(Genre & tempo · Era dial) with their pictures on the chips; the owner's pictures on the styles. Port 8853."""
import os, sys, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8853; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v353-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
for k in ["realistic", "cinematic", "vintage", "cyberpunk", "watercolor", "an205sketch", "an205oil", "an205pixel", "an205lowpoly", "photo", "portrait", "concept"]:
    ok(os.path.getsize(f"{ROOT}/public/style353/{k}.webp") > 3000, f"style picture {k}")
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
            pg.evaluate("l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();S.draft.cine93={};S.studio93={open:''};go('video')}", lang); pg.wait_for_timeout(1300)
            pre = f"{w}/{lang}: "
            ch = pg.evaluate("[...document.querySelectorAll('.box93 [data-o93]')].map(b=>b.dataset.o93)")
            ok("rig341" in ch and "setup337" in ch and not any(k in ch for k in ("c_cam", "c_lens", "c_focal", "c_ap", "moves337", "era254")) and len(ch) <= 15, pre + f"one Camera and one Film setup chip; no separate lens / focal / aperture / moves / era chips {ch}")
            ok(pg.evaluate("document.querySelector('[data-o93=rig341] .o93t').textContent") in ("Camera", "الكاميرا"), pre + "the rig chip is called Camera")
            pg.evaluate("document.querySelector(\".o93[data-o93='rig341']\").click()"); pg.wait_for_timeout(400)
            r = pg.evaluate("()=>({t:[...document.querySelectorAll('#sec93-rig341 .t353')].map(x=>x.getAttribute('aria-selected')),wh:document.querySelectorAll('#sec93-rig341 .sub353:not([hidden]) .whl341').length})")
            ok(r["t"] == ["true", "false", "false"] and r["wh"] == 4, pre + f"Camera opens on Setup: three tabs, four wheels {r}")
            pg.click("#sec93-rig341 .t353[data-v='1']"); pg.wait_for_timeout(500)
            r = pg.evaluate("()=>{const v=s=>{const e=document.querySelector(s);return !!e&&!!e.offsetParent};return{lens:v('#sec93-c_lens .ph284[data-val=\"anamorphic\"] .ln284'),focal:v('#sec93-c_focal .ph284 .ln284'),cam:!!document.getElementById('sec93-c_cam'),ap:!!document.getElementById('sec93-c_ap'),wh:document.querySelectorAll('#sec93-rig341 .sub353:not([hidden]) .whl341').length}}")
            ok(r["lens"] and r["focal"] and r["cam"] and r["ap"] and r["wh"] == 0, pre + f"Lens & body: lens and focal-length cards with their pictures, camera and aperture too {r}")
            pg.click("#sec93-c_focal .ph284[data-val='85']"); pg.wait_for_timeout(700)
            r = pg.evaluate("()=>[cine93().focal,(document.querySelector('.o93[data-o93=\"rig341\"] .o93i img')||{}).src||'',(document.querySelector('#sec93-rig341 .t353[aria-selected=true]')||{}).dataset?.v]")
            ok(str(r[0]) == "85" and r[1].endswith("lens-f85.webp") and r[2] == "1", pre + f"85 mm picked: the Camera chip shows that lens, the tab stays open {r}")
            pg.click("#sec93-rig341 .t353[data-v='2']"); pg.wait_for_timeout(500)
            pg.click(".mv337>.tile[data-v='orbit']"); pg.wait_for_timeout(500); pg.click(".mv337>.tile[data-v='crane']"); pg.wait_for_timeout(600)
            r = pg.evaluate("()=>({m:cine93().moves,n:[...document.querySelectorAll('.mv337 .o353')].map(x=>x.textContent),pics:document.querySelectorAll('.mv337 img.bg284').length})")
            ok(r["m"] == ["orbit", "crane"] and r["n"] == ["1", "2"] and r["pics"] >= 15, pre + f"Movement: move pictures, numbered in tap order {r}")
            pg.click("#sec93-rig341 .t353[data-v='0']"); pg.wait_for_timeout(600)
            ok(pg.evaluate("document.querySelector('.whl341[data-k=\"focal\"]').scrollTop") > 0, pre + "back on Setup the focal wheel sits on 85 mm")
            pg.evaluate("document.querySelector(\".o93[data-o93='setup337']\").click()"); pg.wait_for_timeout(400)
            pg.click("#sec93-setup337 .t353[data-v='1']"); pg.wait_for_timeout(500)
            r = pg.evaluate("()=>({dial:!!document.querySelector('#sec93-era254 .dial284'),cards:document.querySelectorAll('#sec93-era254 .ph284 img.bg284').length})")
            ok(r["dial"] and r["cards"] >= 9, pre + f"Film setup → Era: the dial and the era pictures {r}")
            pg.click("#sec93-era254 .st284[data-v='d1980']"); pg.wait_for_timeout(1200)
            r = pg.evaluate("()=>[cine93().era,(document.querySelector('.o93[data-o93=\"setup337\"] .o93i img')||{}).src||'',document.querySelector('.o93[data-o93=\"setup337\"] .o93v').textContent]")
            ok(r[0] == "d1980" and r[1].endswith("e_d1980.webp") and ("80" in r[2] or "الثمانينات" in r[2]), pre + f"the 1980s picked: the Film setup chip shows the era picture and its name {r}")
            pg.evaluate("()=>{ST93().open='c_lens';renderView()}"); pg.wait_for_timeout(500)
            ok(pg.evaluate("[ST93().open,ST93().sub353.rig341]") == ["rig341", 1], pre + "an old saved open option (lens) opens where it now lives")
            ok(pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), pre + "nothing wider than the screen")
            # styles
            pg.evaluate("()=>{ST93().open='';renderView();[...document.querySelectorAll('.pk84row button')].find(b=>b.offsetWidth&&/Style|الأسلوب/.test(b.innerText)).click()}"); pg.wait_for_timeout(800)
            r = pg.evaluate("()=>({n:document.querySelectorAll('#modalRoot img.st353').length,real:!!document.querySelector('#modalRoot .pk84o[data-val=\"realistic\"] img.st353[src$=\"style353/realistic.webp\"],#modalRoot .pk84o[data-val=\"realistic\"] img.st353[data-s359=\"style353/realistic\"]'),loaded:[...document.querySelectorAll('#modalRoot img.st353')].every(i=>!i.complete||i.naturalWidth>0)})")
            ok(r["n"] >= 9 and r["real"] and r["loaded"], pre + f"the Style sheet shows the owner's pictures {r}")
            pg.evaluate("()=>{document.getElementById('modalRoot').innerHTML='';go('home')}"); pg.wait_for_timeout(1300)
            pg.evaluate("()=>an205Sheet()"); pg.wait_for_timeout(800)
            ok(pg.evaluate("document.querySelectorAll('.sh205 img.st353').length") >= 10, pre + "the home box's animation looks are pictures (v355: one woman in every look)")
            ok(not errs, pre + f"no page errors {errs}")
            pg.close()
        b.close()
finally:
    srv.kill()
print("v353", "OK" if not fails else "FAIL"); sys.exit(1 if fails else 0)
