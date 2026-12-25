#!/usr/bin/env python3
"""v355: nooi Studio's box laid out like the reference's film-set cards — Light without the colours of the day (they moved to Palette),
Framing (Pace → Film setup › Pace, without slow motion; Directing style → Look), Length without the duplicated frames and seconds
slider, two named strength sliders, a Cast button beside @, the style pictures one woman in every look. Port 8855."""
import os, sys, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8855; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v355-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
SH = os.environ.get("SHOTS")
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
            # an old session: Golden hour as the light, Slow motion as the pace
            pg.evaluate("l=>{QK361.pin=true;S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();S.draft.cine93={light:'golden',pace:'slowmo'};S.studio93={open:''};go('video')}", lang); pg.wait_for_timeout(1300)
            pre = f"{w}/{lang}: "
            r = pg.evaluate("()=>({l:cine93().light,p:cine93().pal,pc:cine93().pace})")
            ok(not r["l"] and r["p"] == "golden" and not r["pc"], pre + f"a saved Golden hour light moved to the palette; slow-motion pace cleared {r}")
            # Light
            pg.evaluate("document.querySelector(\".o93[data-o93='c_light']\").click()"); pg.wait_for_timeout(400)
            r = pg.evaluate("()=>[...document.querySelectorAll('#sec93-c_light>.tiles [data-set=\"draft.cine93.light\"]')].map(b=>b.dataset.val)")
            ok(not ({"golden", "blue", "neon"} & set(r)) and {"window", "practical", "fire", "studio", "noir"} <= set(r), pre + f"Light: how it falls, no colours of the day {r}")
            if SH and w > 800: pg.screenshot(path=SH + "/v355-light.png")
            # Framing
            pg.evaluate("document.querySelector(\".o93[data-o93='dir254']\").click()"); pg.wait_for_timeout(400)
            r = pg.evaluate("()=>({t:document.querySelector('[data-o93=\"dir254\"] .o93t').textContent,p:document.querySelectorAll('#sec93-dir254 [data-set=\"draft.cine93.pace\"]').length,d:document.querySelectorAll('#sec93-dir254 [data-set=\"draft.cine93.dstyle\"]').length,s:document.querySelectorAll('#sec93-dir254 [data-set=\"draft.cine93.shot\"]').length})")
            ok(r["t"] in ("Framing", "التأطير") and r["p"] == 0 and r["d"] == 0 and r["s"] > 5, pre + f"Directing is Framing: shot, angle, composition only {r}")
            # Pace in Film setup
            pg.evaluate("document.querySelector(\".o93[data-o93='setup337']\").click()"); pg.wait_for_timeout(300); pg.click("#sec93-setup337 .t353[data-v='2']"); pg.wait_for_timeout(400)
            r = pg.evaluate("()=>[...document.querySelectorAll('#sec93-setup337 .sub353[data-i=\"2\"] [data-set=\"draft.cine93.pace\"]')].filter(b=>b.offsetWidth).map(b=>b.dataset.val)")
            ok("calm" in r and "slowmo" not in r and len(r) >= 4, pre + f"Film setup › Pace, no slow motion {r}")
            pg.click("#sec93-setup337 [data-set='draft.cine93.pace'][data-val='fast']"); pg.wait_for_timeout(600)
            r = pg.evaluate("()=>({p:cine93().pace,open:ST93().open,vis:!document.querySelector('#sec93-setup337 .sub353[data-i=\"2\"]').hidden,v:document.querySelector('[data-o93=\"setup337\"] .o93v').textContent})")
            ok(r["p"] == "fast" and r["open"] == "setup337" and r["vis"] and ("Fast" in r["v"] or "سريع" in r["v"]), pre + f"a pace picked stays on the Pace tab and shows on the chip {r}")
            ok("fast, energetic" in pg.evaluate("cineWords93()").lower(), pre + "the pace reaches the words")
            # Look: ready looks + directing style; Blockbuster brings the golden palette
            pg.evaluate("document.querySelector(\".o93[data-o93='look']\").click()"); pg.wait_for_timeout(400)
            ok(pg.evaluate("document.querySelectorAll('#sec93-look .ds355 [data-set=\"draft.cine93.dstyle\"]').length") >= 7, pre + "Look holds the directing styles")
            pg.evaluate("()=>{C337().pal=''}"); pg.click("#sec93-look [data-act='look93'][data-v='blockbuster']"); pg.wait_for_timeout(700)
            r = pg.evaluate("()=>({l:cine93().light,p:cine93().pal,v:document.querySelector('[data-o93=\"look\"] .o93v').textContent})")
            ok(r["l"] == "natural" and r["p"] == "golden" and ("Blockbuster" in r["v"] or "ضخم" in r["v"]), pre + f"Blockbuster: natural light + golden palette, the chip names it {r}")
            # Length
            pg.evaluate("document.querySelector(\".o93[data-o93='length']\").click()"); pg.wait_for_timeout(400)
            r = pg.evaluate("()=>{const s=document.querySelector('#sec93-length');return{f:s.querySelectorAll('.kfrow').length,sl:s.querySelectorAll('input[data-bind=\"draft.dur\"]').length,c:s.querySelectorAll('[data-act=\"len132\"]').length,t:document.querySelector('[data-o93=\"length\"] .o93t').textContent}}")
            ok(r["f"] == 0 and r["sl"] == 0 and r["c"] >= 4 and r["t"] in ("Length", "المدة"), pre + f"Length: the chips only (frames in the top row) {r}")
            # Strength sliders
            pg.evaluate("document.querySelector(\".o93[data-o93='rig341']\").click()"); pg.wait_for_timeout(300); pg.click("#sec93-rig341 .t353[data-v='2']"); pg.wait_for_timeout(500)
            r = pg.evaluate("()=>[...document.querySelectorAll('.in354 label.ctrl>span')].map(s=>s.textContent).concat([...document.querySelectorAll('.in354 .s355')].map(p=>p.textContent.length))")
            ok(len(r) == 4 and r[0] in ("Camera strength", "قوّة الكاميرا") and r[1] in ("Movement in the scene", "الحركة داخل المشهد") and r[2] > 10, pre + f"two strength sliders, each named and explained {r}")
            if SH and w > 800: pg.locator("#sec93-rig341").screenshot(path=SH + "/v355-strength.png")
            # Cast button
            pg.keyboard.press("Escape"); pg.wait_for_timeout(300); pg.click(".cast355"); pg.wait_for_timeout(600)
            r = pg.evaluate("()=>({o:ST93().open,c:!!document.querySelector('#sec93-more .cast'),t:document.querySelector('[data-o93=\"more\"] .o93t').textContent})")
            ok(r["o"] == "more" and r["c"] and r["t"] in ("Cast & avoid", "الشخصيات والتجنّب"), pre + f"the Cast button beside @ opens Cast & avoid {r}")
            # style pictures
            pg.evaluate("()=>{document.getElementById('modalRoot').innerHTML=''}")
            st = pg.locator(".pk84c").filter(has_text="Style" if lang == "en" else "الأسلوب").first
            if w < 768: pg.keyboard.press('Escape'); pg.wait_for_timeout(300); pg.evaluate("()=>{ST93().open='';renderView()}"); pg.wait_for_timeout(300)   # v366: an open option is a sheet over the box on a phone
            st.evaluate('b=>b.click()'); pg.wait_for_timeout(1200)
            r = pg.evaluate("()=>{const src=[...document.querySelectorAll('#modalRoot img.st353')].map(i=>i.getAttribute('src'));const has=k=>src.includes('style353/'+k+'.webp');return['realistic','anime','anim3d','anim2d','clay','comic','an205chibi'].map(k=>[k,has(k)])}")
            ok(all(x[1] for x in r), pre + f"every style shows the same woman's picture {r}")
            if SH and w > 800: pg.screenshot(path=SH + "/v355-styles.png")
            br = pg.evaluate("()=>Promise.all([...document.querySelectorAll('#modalRoot img.st353')].map(i=>i.decode().then(()=>i.naturalWidth).catch(()=>0)))")
            ok(br and min(br) > 0, pre + f"the pictures load ({len(br)})")
            ok(not errs, pre + f"no page errors {errs[:2]}")
            pg.close()
        b.close()
finally:
    srv.terminate()
print("FAILED:" if fails else "ALL OK", len(fails))
sys.exit(1 if fails else 0)
