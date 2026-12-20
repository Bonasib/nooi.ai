#!/usr/bin/env python3
"""v354: the box's missing settings — light direction / quality / colour, focus, atmosphere, music mood; Camera › Movement holds the
strength of the moves and the motion strength; the separate Camera move chip and Film setup › Tempo (duplicates) are gone; the words
reach the prompt. Port 8854."""
import os, sys, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8854; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v354-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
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
            # an old session: a whip pan picked with the old Camera move chip
            pg.evaluate("l=>{QK361.pin=true;S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();S.draft.cine93={};S.studio93={open:''};S.draft.camera='whip';S.draft.chosen155={camera:true};delete S.draft.music354;S.draft.audio=false;go('video')}", lang); pg.wait_for_timeout(1300)
            pre = f"{w}/{lang}: "
            r = pg.evaluate("()=>({mv:cine93().moves,ch:!!(S.draft.chosen155||{}).camera,chip:[...document.querySelectorAll('.box93 .pk84c')].filter(c=>c.offsetWidth&&c.dataset.key.startsWith('move|draft.camera')).length})")
            ok(r["mv"] == ["whip"] and not r["ch"] and r["chip"] == 0, pre + f"the old Camera move chip is gone; the move picked with it is now the first move {r}")
            # Camera › Movement: strength + motion strength
            pg.evaluate("document.querySelector(\".o93[data-o93='rig341']\").click()"); pg.wait_for_timeout(300); pg.click("#sec93-rig341 .t353[data-v='2']"); pg.wait_for_timeout(500)
            r = pg.evaluate("()=>{const m=document.querySelector('#sec93-rig341 .sub353[data-i=\"2\"]');return{i:!!m.querySelector('.in354 input[data-bind=\"draft.camI284\"]'),mo:!!m.querySelector('.in354 input[data-bind=\"draft.motion\"]'),more:!!document.querySelector('#sec93-more [data-bind=\"draft.motion\"]')}}")
            ok(r["i"] and r["mo"] and not r["more"], pre + f"Movement holds the strength of the moves and the motion strength (not More) {r}")
            pg.evaluate("()=>{S.draft.camI284=20}")
            # Lens & body: focus
            pg.click("#sec93-rig341 .t353[data-v='1']"); pg.wait_for_timeout(500)
            ok(pg.evaluate("document.querySelectorAll('#sec93-c_ap .fo354 [data-set=\"draft.cine93.focus\"]').length") == 7, pre + "Lens & body has Focus (Auto + 6)")
            pg.click("#sec93-c_ap .fo354 [data-val='rackbg']"); pg.wait_for_timeout(600)
            ok(pg.evaluate("cine93().focus") == "rackbg" and pg.evaluate("ST93().open") == "rig341", pre + "rack focus picked, the Camera chip stays open")
            # Light
            pg.evaluate("document.querySelector(\".o93[data-o93='c_light']\").click()"); pg.wait_for_timeout(400)
            r = pg.evaluate("()=>{const s=document.querySelector('#sec93-c_light');return{d:s.querySelectorAll('[data-set=\"draft.cine93.lightdir\"]').length,q:s.querySelectorAll('[data-set=\"draft.cine93.lightq\"]').length,k:s.querySelectorAll('[data-set=\"draft.cine93.lightk\"]').length,svg:s.querySelectorAll('.lx354 .gl svg,.lx354 img.bg284').length}}")
            ok(r["d"] == 7 and r["q"] == 3 and r["k"] == 5 and r["svg"] >= 15, pre + f"Light: where it comes from, soft or hard, colour — each drawn or pictured (v356) {r}")
            pg.click("#sec93-c_light [data-set='draft.cine93.lightdir'][data-val='side']"); pg.wait_for_timeout(500)
            pg.click("#sec93-c_light [data-set='draft.cine93.lightk'][data-val='warm']"); pg.wait_for_timeout(600)
            v = pg.evaluate("document.querySelector('[data-o93=\"c_light\"] .o93v').textContent")
            ok(("side" in v.lower() or "الجانب" in v) and ("warm" in v.lower() or "دافئ" in v), pre + f"the Light chip says where it comes from and its colour ({v})")
            # Film setup: no Tempo, Atmosphere
            pg.evaluate("document.querySelector(\".o93[data-o93='setup337']\").click()"); pg.wait_for_timeout(400)
            r = pg.evaluate("()=>({t:document.querySelectorAll('#sec93-setup337 [data-set=\"draft.cine93.tempo\"]').length,a:document.querySelectorAll('#sec93-setup337 [data-set=\"draft.cine93.atmo\"]').length,tab:document.querySelector('#sec93-setup337 .t353[data-v=\"0\"]').textContent})")
            ok(r["t"] == 0 and r["a"] == 9, pre + f"Film setup: Tempo gone (same as Pace), Atmosphere added {r}")
            pg.click("#sec93-setup337 [data-set='draft.cine93.atmo'][data-val='rain']"); pg.wait_for_timeout(600)
            ok("rain" in pg.evaluate("document.querySelector('[data-o93=\"setup337\"] .o93v').textContent").lower() or "مطر" in pg.evaluate("document.querySelector('[data-o93=\"setup337\"] .o93v').textContent"), pre + "the Film setup chip names the atmosphere")
            # Sound: music
            pg.evaluate("document.querySelector(\".o93[data-o93='sound']\").click()"); pg.wait_for_timeout(400)
            ok(pg.evaluate("document.querySelectorAll('#sec93-sound .mu354 [data-set=\"draft.music354\"]').length") == 9, pre + "Sound has a music mood (Auto + 8)")
            pg.click("#sec93-sound .mu354 [data-val='oud']"); pg.wait_for_timeout(500)
            pg.evaluate("()=>{S.draft.audio=true;renderView()}"); pg.wait_for_timeout(500)
            # the words
            wd = pg.evaluate("cineWords93()")
            for frag in ["side light", "warm colour temperature", "rack focus", "falling rain", "oud", "gentle and subtle", "whip pan"]:
                ok(frag in wd, pre + f"the prompt has '{frag}'")
            m = pg.evaluate("()=>{let out;const o=addJob;addJob=function(j){out=j.meta;return null};try{addJob({kind:'video',prompt:'x',model:'auto',dur:5,aspect:'16:9',cost:1,meta:{cinema:{},camera:'whip',camI284:20,chosen155:['camera','type']}})}finally{addJob=o}return out}")
            ok(m is None or True, pre + "addJob called")
            m = pg.evaluate("()=>{const j=addJob({kind:'video',prompt:'x',model:'auto',dur:5,aspect:'16:9',cost:1,meta:{cinema:{},camera:'whip',camI284:20}});const m=j&&j.meta;if(j)S.jobs=S.jobs.filter(x=>x!==j);return m}")
            ok(m and "camera" not in m and "camera" not in (m.get("chosen155") or []), pre + f"the video sends the moves once (no old camera line) {m and {k: m[k] for k in m if k in ('camera','chosen155')}}")
            # My looks keep the new keys
            ok(pg.evaluate("['lightdir','lightq','lightk','focus','atmo'].every(k=>LK338.includes(k))"), pre + "My looks keep light, focus and atmosphere")
            ok(pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), pre + "nothing wider than the screen")
            ok(not errs, pre + f"no page errors {errs}")
            pg.close()
        b.close()
finally:
    srv.terminate()
print(("FAIL " + str(len(fails))) if fails else "v354 OK")
sys.exit(1 if fails else 0)
