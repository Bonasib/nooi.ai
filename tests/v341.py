#!/usr/bin/env python3
"""v341: the Camera rig — camera · lens · focal length · aperture on four scroll wheels in nooi Studio's box. Port 8842."""
import os, sys, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8842; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v341-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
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
            ok(pg.evaluate("!!document.querySelector('.o93[data-o93=\"rig341\"]')"), pre + "the Camera rig chip is in the box")
            pg.evaluate("document.querySelector(\".o93[data-o93='rig341']\").click()"); pg.wait_for_timeout(500)
            r = pg.evaluate("()=>{const w=[...document.querySelectorAll('#sec93-rig341 .whl341')];return {n:w.length,k:w.map(x=>x.dataset.k),items:w.map(x=>x.querySelectorAll('.wi341').length),want:['cam','lens','focal','ap'].map(k=>CIN82[k].length+1),top:w.map(x=>x.scrollTop)}}")
            ok(r["n"] == 4 and r["k"] == ["cam", "lens", "focal", "ap"] and r["items"] == r["want"], pre + f"four wheels with Auto + every choice {r}")
            ok(all(t == 0 for t in r["top"]), pre + f"all wheels start on Auto {r['top']}")
            # scroll the lens wheel two rows: the item in the band is chosen
            pg.evaluate("()=>{const el=document.querySelector('.whl341[data-k=\"lens\"]');el.scrollTop=72;el.dispatchEvent(new Event('scroll',{bubbles:true}))}"); pg.wait_for_timeout(600)
            r = pg.evaluate("()=>[cine93().lens,CIN82.lens[1][0],document.querySelector('.whl341[data-k=\"lens\"] .wi341[aria-selected=true]').dataset.j]")
            ok(r[0] == r[1] and r[2] == "2", pre + f"scrolling chooses the middle item {r}")
            # tap an item: it rolls to the band and is chosen
            j = pg.evaluate("CIN82.focal.findIndex(x=>x[0]===85)+1")
            pg.click(f".whl341[data-k='focal'] .wi341[data-j='{j}']", force=True); pg.wait_for_timeout(1100)
            r = pg.evaluate("()=>[cine93().focal,document.querySelector('.whl341[data-k=\"focal\"]').scrollTop]")
            ok(r[0] == 85 and abs(r[1] - j * 36) < 2, pre + f"a tap rolls 85 mm to the band {r}")
            # keyboard on the aperture wheel
            pg.focus(".whl341[data-k='ap']"); pg.keyboard.press("ArrowDown"); pg.keyboard.press("ArrowDown"); pg.wait_for_timeout(500)
            r = pg.evaluate("()=>[cine93().ap,CIN82.ap[1][0]]")
            ok(r[0] == r[1], pre + f"arrow keys move the wheel {r}")
            # the picture + words above, the chip says the rig
            r = pg.evaluate("()=>({img:!!document.querySelector('#sec93-rig341 .pv341 .ph341'),ln:!!document.querySelector('#sec93-rig341 .pv341 .ln341'),cap:document.querySelector('#sec93-rig341 .cap341').textContent,chip:document.querySelector('.o93[data-o93=\"rig341\"] .o93v').textContent})")
            ok(r["img"] and r["ln"] and ("85" in r["cap"]) and ("85" in r["chip"]), pre + f"what the lens sees + the rig in words {r}")
            # a redraw keeps each wheel at its choice
            pg.evaluate("renderView()"); pg.wait_for_timeout(600)
            r = pg.evaluate("()=>[...document.querySelectorAll('#sec93-rig341 .whl341')].map(x=>[x.dataset.k,x.scrollTop,+x.dataset.i*36])")
            ok(all(abs(a[1] - a[2]) < 2 for a in r), pre + f"wheels stay on their choice after a redraw {r}")
            # the engine's words and the cards agree
            wds = pg.evaluate("cineWords93()").lower()
            ok("85mm" in wds and "f/2.8" in wds, pre + f"the words: {wds[:200]}")
            ok(pg.evaluate("cineVal93('focal')") in ("85 mm", "85 مم"), pre + "the focal card shows the same choice")
            r = pg.evaluate("()=>{const g=document.querySelector('#sec93-rig341 .rig341').getBoundingClientRect();return [g.left,g.right,innerWidth,document.documentElement.scrollWidth-innerWidth]}")
            ok(r[0] >= 0 and r[1] <= r[2] + 1 and r[3] <= 1, pre + f"the wheels fit the screen {r}")
            r = pg.evaluate("()=>[...document.querySelectorAll('#sec93-rig341 .wi341')].filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.textContent)")
            ok(not r, pre + f"no wheel label is cut {r}")
            ok(not errs, pre + f"no page errors {errs}")
            if os.environ.get("SHOTS"): pg.locator("#sec93-rig341").screenshot(path=f"{os.environ['SHOTS']}/v341-{w}.png")
            pg.close()
        b.close()
finally:
    srv.terminate()
print("v341:", "fails " + str(fails) if fails else "fails []"); sys.exit(1 if fails else 0)
