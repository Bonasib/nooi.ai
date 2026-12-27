"""v364: the top menus without repeated words, icons that move like what they are, characters picked inside the prompt box
   (portraits, stickers, up to three, "Make a character"), and the Characters page as a gallery."""
import os, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8864; B = f"http://localhost:{PORT}"; bad = []
def ok(n, c, d=""):
    print(("  ok   " if c else "  FAIL ") + n + ("" if c else f"  -> {d}"))
    if not c: bad.append(n)
tmp = tempfile.mkdtemp(prefix="nooi-v364-")
env = {**os.environ, "PORT": str(PORT), "DATA_DIR": tmp + "/data", "MEDIA_DIR": tmp + "/media", "PUBLIC_BASE_URL": B, "FIREBASE_PROJECT_ID": "", "NOOI_LAUNCH": "open"}
srv = subprocess.Popen(["node", "server.js"], cwd=ROOT, env=env, stdout=open(tmp + "/log", "w"), stderr=subprocess.STDOUT)
try:
    for _ in range(100):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(.2)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox"])
        for (w, h, lang) in [(1054, 900, "en"), (390, 844, "ar")]:
            ctx = b.new_context(viewport={"width": w, "height": h}, locale="ar-SA" if lang == "ar" else "en-US", has_touch=w < 768, is_mobile=w < 768)
            ctx.add_init_script("window.__tn279=true;window.__tn282=true"); pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(B + "/"); pg.wait_for_function("typeof S!=='undefined'&&API.mode==='server'", timeout=20000)
            pg.evaluate("l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();go('chars')}", lang)
            pg.wait_for_function("document.querySelector('.ch364 .cast273')", timeout=20000); E = pg.evaluate; t = lang + " "
            r = E("()=>{const y=s=>document.querySelector(s).getBoundingClientRect().top;return{o:y('.hr364')<y('.my364')&&y('.my364')<y('.gatos280'),ed:document.querySelector('.ed364').hidden,w:document.querySelector('#main').scrollWidth,g:document.querySelector('.gatos280').getBoundingClientRect().width/document.querySelector('.hr364').getBoundingClientRect().width,f:!!document.querySelector('.hr364 #dc361')&&!!document.querySelector('.hr364 [data-chphoto=new]')}}")
            ok(t + "Characters: make one, yours, then the ready ones across the page", r["o"] and r["ed"] and r["f"] and r["g"] > .97 and r["w"] <= w, r)
            pg.locator("[data-act=pick-char]").first.click(); pg.wait_for_timeout(500)
            ok(t + "a tap opens the character's settings, × closes them", E("!document.querySelector('.ed364').hidden&&!!document.querySelector('.ed364 #look159')")); pg.locator("[data-act=ch364-close]").click(); pg.wait_for_timeout(300); ok(t + "closed", E("document.querySelector('.ed364').hidden"))
            n0 = E("S.chars.length"); pg.fill("#dc361", "رجل في الخمسين بلحية" if lang == "ar" else "a man in his fifties with a beard"); pg.locator("#dcf361 button").click(); pg.wait_for_timeout(600)
            ok(t + "a character from words is added and opened", E("S.chars.length") == n0 + 1 and E("!document.querySelector('.ed364').hidden"))
            for v in ["video", "image"]:
                E("v=>{S.draft.charId='';S.img.charId='';S.draft.prompt='';S.img.prompt='';go(v)}", v); pg.wait_for_selector(".cx364", timeout=8000)
                pg.locator("[data-act=cx364-open]").first.click(); pg.wait_for_selector("#cxg364 .cc364")
                ok(f"{t}{v}: the picker starts with Make a character, then yours, then the ready ones", E("()=>{const c=[...document.querySelectorAll('#cxg364 .cc364')];return c[0].dataset.act==='cx364-make'&&c.length>=41&&!!c[1].querySelector('.k-new')}"))
                for c in ["cast-yui", "cast-omar"]: pg.locator(f'[data-cxp="{c}"]').click()
                o = "S.img" if v == "image" else "S.draft"
                ok(f"{t}{v}: two picked — both go with the job", E(f"[{o}.charId,charsIn87({o}.prompt).map(c=>c.id).join()].join('|')") == "cast-yui|cast-omar", E(f"[{o}.charId,{o}.prompt]"))
                pg.locator('[data-cxp="cast-nora"]').click(); pg.locator('[data-cxp="cast-mei"]').click(); ok(f"{t}{v}: three at most", E(f"used364('{v}').length") == 3)
                pg.locator("[data-act=close-sheet].primary").click(); pg.wait_for_timeout(300)
                ok(f"{t}{v}: their portraits are in the box", pg.locator("#main .cu364 img").count() >= 3 and E("document.querySelector('#main').scrollWidth") <= w)
                pg.locator(".rm364").first.click(); pg.wait_for_timeout(200); pg.locator(".rm364").first.click(); pg.wait_for_timeout(200)
                ok(f"{t}{v}: × takes one out", E(f"used364('{v}').length") == 1, E(f"used364('{v}').map(c=>c.name)"))
            pg.locator("[data-act=cx364-open]").first.click(); pg.locator("[data-act=cx364-make]").click(); pg.wait_for_timeout(500)
            ok(t + "Make a character opens the Characters page on the words box", E("S.view+document.activeElement.id") == "charsdc361")
            if w > 1000:
                r = E("tnSecs279().filter(s=>s[4].some(x=>x[1]===s[2]||x[2]===s[3])).map(s=>s[2])"); ok("no tool carries its section's own name", r == [], r)
                pg.hover("#main>.topm .tni279[data-tn279sec=image] .tnb279"); pg.wait_for_selector("#tnp279:not([hidden])"); r = E("()=>{const p=document.getElementById('tnp279');return[p.querySelectorAll('.tnph279').length,p.getAttribute('aria-label'),p.querySelector('.tnt279 b').textContent]}")
                ok("the opened menu starts with its tools", r == [0, "Image", "Create image"], r); pg.keyboard.press("Escape")
                r = E("Object.keys(ICONS).filter(k=>String(ICONS[k]).startsWith('<')&&!MOV364[k])"); ok("every icon has a motion chosen for it", r == [], r)
                r = E("()=>['home','chev279','calendar','search','mic','bell','eye','undo'].map(k=>{const b=document.createElement('button');b.innerHTML=ic(k);document.body.appendChild(b);motionIcons(b);const m=b.firstChild.dataset.mo;b.remove();return m}).join()"); ok("each motion says what the icon is", r == "nod,down,open,seek,sound,ring,blink,undo", r)
                r = E("()=>{const s=document.querySelector('#main>.topm>.row .btn:not(.st224m) svg[data-mo]');s.classList.add('ic-play');const a=s.getAnimations();return a.length===1&&a[0].animationName.startsWith('m364-')&&a[0].effect.getTiming().iterations===1}"); ok("an icon moves once", r)
            else: ok("phone: no icon stands without a motion", E("[...document.querySelectorAll('#main button svg[viewBox=\"0 0 24 24\"][data-i]:not([data-mo])')].filter(s=>!s.closest(art364)).length") == 0)
            ok(t + "no page errors", not errs, errs[:3]); ctx.close()
        b.close()
finally:
    srv.terminate(); shutil.rmtree(tmp, ignore_errors=True)
print("v364", "PASS" if not bad else "FAIL: " + ", ".join(bad)); sys.exit(1 if bad else 0)
