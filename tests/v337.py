#!/usr/bin/env python3
"""v337: nooi Studio's box — Film setup (genre · tempo), Colour palette (named + your own), Camera moves in order; the words
reach the engine. Port 8837."""
import os, sys, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8837; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v337-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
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
            pg.evaluate("l=>{QK361.pin=true;S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';S.draft.cine93={};go('video')}", lang); pg.wait_for_timeout(1200)
            pre = f"{w}/{lang}: "
            r = pg.evaluate("()=>['setup337','pal337','rig341'].map(k=>!!document.querySelector('.o93[data-o93=\"'+k+'\"]'))")
            ok(all(r), pre + f"three new chips in the box {r}")
            # film setup
            pg.evaluate("document.querySelector(\".o93[data-o93='setup337']\").click()"); pg.wait_for_timeout(400)
            r = pg.evaluate("()=>({g:document.querySelectorAll('#sec93-setup337 [data-set=\"draft.cine93.genre\"]').length,t:document.querySelectorAll('#sec93-setup337 [data-set=\"draft.cine93.tempo\"]').length})")
            ok(r["g"] == 13 and r["t"] == 0, pre + f"genre 12 + auto; no tempo (v354: same as Directing › Pace) {r}")
            pg.click("#sec93-setup337 [data-set='draft.cine93.genre'][data-val='noir']"); pg.wait_for_timeout(500)
            pg.evaluate("()=>{cine93();S.draft.cine93.tempo='calm';persist();renderView()}"); pg.wait_for_timeout(500)   # (v354: a tempo kept from before still goes in the words)
            r = pg.evaluate("()=>[cine93().genre,cine93().tempo,document.querySelector('.o93[data-o93=\"setup337\"]').textContent]")
            ok(r[0] == "noir" and r[1] == "calm" and ("Noir" in r[2] or "نوار" in r[2]), pre + f"genre + tempo picked, chip says it {r}")
            # palette
            pg.evaluate("()=>{ST93().open='pal337';renderView()}"); pg.wait_for_timeout(500)
            n = pg.evaluate("document.querySelectorAll('#sec93-pal337 [data-set=\"draft.cine93.pal\"]').length")
            ok(n == 13, pre + f"12 palettes + auto ({n})")
            pg.click("#sec93-pal337 [data-act='pal337own']"); pg.wait_for_timeout(500)
            ok(pg.evaluate("cine93().pal") == "own" and pg.evaluate("document.querySelectorAll('#sec93-pal337 input[data-pal337]').length") == 3, pre + "your own colours: three pickers")
            pg.evaluate("()=>{const i=document.querySelector('#sec93-pal337 input[data-pal337=\"1\"]');i.value='#123456';i.dispatchEvent(new Event('change',{bubbles:true}))}"); pg.wait_for_timeout(500)
            ok(pg.evaluate("cine93().own337[1]") == "#123456", pre + "a colour changed")
            # moves in order
            pg.evaluate("()=>open353('moves337')"); pg.wait_for_timeout(500)
            for k in ["dollyIn", "orbit", "crane"]:
                pg.click(f"#sec93-moves337 [data-act='mv337'][data-v='{k}']"); pg.wait_for_timeout(400)
            r = pg.evaluate("()=>({m:cine93().moves,dis:document.querySelector('#sec93-moves337 [data-act=\"mv337\"][data-v=\"pan\"]').disabled,seq:document.querySelectorAll('#sec93-moves337 .st337').length,n2:(document.querySelector('#sec93-moves337 [data-v=\"orbit\"] .n337')||{}).textContent})")
            ok(r["m"] == ["dollyIn", "orbit", "crane"] and r["dis"] and r["seq"] == 3 and r["n2"] == "2", pre + f"three moves in tap order, a fourth refused {r}")
            pg.click("#sec93-moves337 [data-act='mv337'][data-v='orbit']"); pg.wait_for_timeout(400)
            ok(pg.evaluate("cine93().moves") == ["dollyIn", "crane"], pre + "tapping a chosen move takes it out")
            pg.click("#sec93-moves337 [data-act='mv337'][data-v='orbit']"); pg.wait_for_timeout(400)
            # words to the engine
            wds = pg.evaluate("cineWords93()")
            ok("film noir" in wds.lower() and "calm, slow tempo" in wds and "#123456" in wds and all(x in wds.lower() for x in ("first a slow dolly in (", "then a crane up (", "then an orbit")), pre + f"the words: {wds}")
            ov = pg.evaluate("document.documentElement.scrollWidth-innerWidth")
            ok(ov <= 1, pre + f"nothing sideways ({ov})")
            m = pg.evaluate("()=>{let got=null;const ad=addJob;addJob=function(j){got=j;return null};try{S.draft.prompt='a man walks in the rain';makeVideo()}catch(e){}finally{addJob=ad}return got&&{p:got.prompt,c:got.meta&&got.meta.cinema}}")
            ok(m and "crane up" in m["p"] and m["c"] and m["c"].get("genre") == "noir" and m["c"].get("moves") == ["dollyIn", "crane", "orbit"], pre + f"the video job carries the words and the choices {m and m['p'][:160]}")
            ok(not errs, pre + f"no page errors {errs}")
            pg.close()
        b.close()
finally:
    srv.terminate()
print("v337:", "OK" if not fails else f"{len(fails)} FAILED"); sys.exit(1 if fails else 0)
