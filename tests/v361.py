#!/usr/bin/env python3
"""v361: Home has one line to write instead of the whole prompt box. The words go to nooi Studio, Create image or Characters; every section
is on Home once; a failed result isn't; the agents stay inside their scene; nooi Studio's box shows engine, length, format and sound, the
rest behind More options (a changed setting always shows); a character starts from words. Port 8861."""
import os, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8861; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v361-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  ✗ ") + m)
    if not c: fails.append(m)
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
OPEN = "l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();go('home')}"
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, h, lang in [(1054, 761, "en"), (1440, 900, "ar"), (768, 1024, "en"), (360, 780, "ar")]:
            pg = b.new_page(viewport={"width": w, "height": h}); errs = []; pre = f"{w}/{lang}: "
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000); pg.evaluate(OPEN, lang); pg.wait_for_timeout(1500)
            E = pg.evaluate
            r = E("()=>({box:!!document.querySelector('#main .hfbox'),b:Math.round(document.querySelector('#qkf361').getBoundingClientRect().bottom),over:document.documentElement.scrollWidth-innerWidth})")
            ok(not r["box"] and r["b"] < h - 60 and r["over"] <= 0, pre + f"one line in the first screen, no full box, no sideways scroll {r}")
            r = E("()=>({com:document.querySelectorAll('#main .cm361').length+document.querySelectorAll('#main .cm357').length,tools:document.querySelectorAll('.tc361').length,bn:!!document.querySelector('#main .bn345,#main .ft355'),pic:[...document.querySelectorAll('.tc361 img')].every(i=>{i.loading='eager';return true})})")
            ok(r["com"] == 1 and r["tools"] == 4 and not r["bn"], pre + f"each section once {r}")
            pg.wait_for_function("[...document.querySelectorAll('.tc361 img')].every(i=>i.complete&&i.naturalWidth>100)", timeout=8000)
            E("document.querySelector('.ag361').scrollIntoView({block:'center'})"); pg.wait_for_timeout(5500)
            r = E("()=>{const s=document.querySelector('.ag361 .sc352'),r=s.getBoundingClientRect();return[...document.querySelectorAll('.stn352')].map(x=>{const q=x.getBoundingClientRect();return s.contains(x)&&q.top>=r.top-4&&q.bottom<=r.bottom+30}).filter(x=>!x).length+(document.querySelectorAll('.stn352').length===9?0:99)}")
            ok(r == 0, pre + f"the nine agents stay in their scene ({r} outside)")
            # words → nooi Studio
            E("scrollTo(0,0)"); pg.fill("#qk361", "a red fox in snow"); pg.keyboard.press("Enter"); pg.wait_for_timeout(1300)
            r = E("()=>[S.view,document.getElementById('dprompt').value,S.hf.prompt]"); ok(r == ["video", "a red fox in snow", ""], pre + f"Video: the words are in nooi Studio's box {r}")
            vis = "()=>[...document.querySelectorAll('.dock98 [data-o93]')].filter(x=>x.offsetWidth).map(x=>x.dataset.o93)"
            r = E(vis); ok({"model", "length", "sound"} <= set(r) and not set(r) & {"setup337", "look", "takes", "more"} and E("()=>[...document.querySelectorAll('.dock98 .pk84c')].some(x=>x.offsetWidth&&/16:9/.test(x.textContent))"), pre + f"engine, length, format, sound {r}")
            E("()=>{S.draft.variations=3;renderView()}"); pg.wait_for_timeout(600); ok("takes" in E(vis), pre + "a changed setting shows by itself"); E("()=>{S.draft.variations=1;renderView()}"); pg.wait_for_timeout(500)
            E("document.querySelector('[data-act=adv361]').click()"); pg.wait_for_timeout(400); r = E(vis); ok({"setup337", "rig341", "look", "takes"} <= set(r), pre + "More options shows all of them")
            E("()=>renderView()"); pg.wait_for_timeout(500); ok("setup337" in E(vis) and E("()=>document.querySelectorAll('[data-act=adv361]').length") == 1, pre + "it stays open after a redraw"); E("document.querySelector('[data-act=adv361]').click()")
            # words → picture, words → character
            E("go('home')"); pg.wait_for_timeout(700); pg.click("[data-act=qk361-k][data-v=image]"); pg.fill("#qk361", "a blue cup"); pg.click("#qkf361 [type=submit]"); pg.wait_for_timeout(1200)
            r = E("()=>[S.view,document.getElementById('iprompt').value]"); ok(r == ["image", "a blue cup"], pre + f"Image: the words are in Create image {r}")
            n = E("S.chars.length"); words = "رجل عمره ٦٠ بلحية بيضاء" if lang == "ar" else "a man aged 60 with a white beard"
            E("go('home')"); pg.wait_for_timeout(700); pg.click("[data-act=qk361-k][data-v=char]"); pg.fill("#qk361", words); pg.click("#qkf361 [type=submit]"); pg.wait_for_timeout(1300)
            r = E("()=>{const c=S.chars[S.charSel];return[S.view,S.chars.length,c.look,c.gender,c.age]}"); ok(r == ["chars", n + 1, words, "male", 60], pre + f"Character: one new character with the words, age and gender {r}")
            E("()=>{S.chars.length=1;S.charSel=0;renderView()}"); pg.wait_for_timeout(600); pg.fill("#dc361", "tall sailor"); pg.keyboard.press("Enter"); pg.wait_for_timeout(900)
            ok(E("()=>S.chars.length===2&&S.chars[1].look==='tall sailor'"), pre + "Characters: describe it on the page itself")
            # recreate; a failed result stays off Home
            E("()=>xpRecreate({kind:'video',prompt:'dune ride',aspect:'9:16'})"); pg.wait_for_timeout(900); ok(E("()=>[S.view,S.draft.prompt,S.draft.aspect]") == ["video", "dune ride", "9:16"], pre + "Recreate opens nooi Studio with the words and the shape")
            E("()=>{S.jobs.unshift({id:'x361',kind:'video',status:'failed',prompt:'p',created:Date.now()});S.hf.out=['x361'];go('home')}"); pg.wait_for_timeout(700); ok(E("()=>!document.querySelector('#main .hfres')"), pre + "no failed result on Home")
            E("()=>xpRecreate({kind:'audio',sub:'music',prompt:'oud'})"); pg.wait_for_timeout(900); ok(E("()=>S.view==='home'&&!!document.querySelector('#hfq')"), pre + "a shared song still opens the sound box"); E("go('image')"); pg.wait_for_timeout(400); E("go('home')"); pg.wait_for_timeout(600); ok(E("()=>!document.querySelector('#hfq')"), pre + "Home is the one line again")
            ok(not errs, pre + f"no page errors {errs[:3]}"); pg.close()
        b.close()
finally:
    srv.terminate()
print("PASS" if not fails else f"{len(fails)} failed: {fails}"); sys.exit(1 if fails else 0)
