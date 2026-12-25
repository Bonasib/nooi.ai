#!/usr/bin/env python3
"""v357: a picture on every choice of nooi Studio's box (genre, atmosphere, pace, era, camera body, lens, aperture, focus, type, directing
style, shot size, angle, composition, music, ready looks), the four top cards open as a film-set dialog (title, Reset all, ×, tabs down the
side, a big example with the choices before and after it and ‹ name ›), a sheet from the bottom on phones, and the start screen in the
reference's order (promo banner → three feature cards → the box → a lime strip → a promo card beside the newest tools → the community).
Port 8857."""
import os, sys, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8857; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v357-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
SH = os.environ.get("SHOTS")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
OPEN = "l=>{QK361.pin=true;S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();S.jobs=[];S.draft.cine93={};S.studio93={open:''};go('video')}"
# every field with pictures, the box option (chip) and tab that shows it
WHERE = [("genre", "setup337", 0), ("atmo", "setup337", 0), ("pace", "setup337", 2), ("era", "setup337", 1), ("cam", "rig341", 1), ("lens", "rig341", 1), ("ap", "rig341", 1),
         ("focus", "rig341", 1), ("type", "type", -1), ("dstyle", "look", -1), ("shot", "dir254", -1), ("angle", "dir254", -1), ("comp", "dir254", -1), ("music354", "sound", -1)]
COUNT = """f=>{const s=document.querySelector('.sec93:not([hidden])');if(!s)return null;const t=[...s.querySelectorAll('[data-set$=".'+f+'"]')].filter(b=>b.dataset.val&&b.dataset.val!=='none'&&b.offsetParent);
  return{n:t.length,pic:t.filter(b=>b.querySelector('img.bg284')).length}}"""
OPENSEC = """([k,t])=>{ST93().open=k;if(t>=0){const s=ST93();s.sub353=s.sub353||{};s.sub353[k]=t}renderView()}"""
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
            pg.evaluate(OPEN, lang); pg.wait_for_timeout(1300); pre = f"{w}/{lang}: "
            # ---- a picture on every choice
            for f, k, t in WHERE:
                pg.evaluate("([k,t])=>{const s=ST93();s.open=k;renderView();if(t>=0){const b=document.querySelectorAll('#sec93-'+k+' [data-act=sub353]')[t];b&&b.click()}}", [k, t]); pg.wait_for_timeout(700)
                r = pg.evaluate(COUNT, f)
                ok(r and r["n"] > 0 and r["pic"] == r["n"], pre + f"{f}: every choice has its picture {r}")
            pg.evaluate("()=>{ST93().open='look';renderView()}"); pg.wait_for_timeout(700)
            r = pg.evaluate("()=>{const t=[...document.querySelectorAll('#sec93-look [data-act=look93]')].filter(b=>b.dataset.v&&b.offsetParent);return{n:t.length,pic:t.filter(b=>b.querySelector('img.bg284')).length}}")
            ok(r["n"] >= 6 and r["pic"] == r["n"], pre + f"the ready looks have pictures {r}")
            if w > 800:
                bad = pg.evaluate("""async()=>{const n=Object.values(PX357).flat().map(x=>x[1]);const bad=[];for(const k of [...new Set(n)]){const ok=await new Promise(z=>{const i=new Image();i.onload=()=>z(i.naturalWidth>=300);i.onerror=()=>z(false);i.src=X357(k)});if(!ok)bad.push(k)}return bad}""")
                ok(bad == [], pre + f"all the example pictures load at their size {bad[:8]}")
            pg.evaluate("()=>{ST93().open='';renderView()}"); pg.wait_for_timeout(500)
            # ---- Film setup as a dialog
            pg.click(".o93[data-o93='setup337']"); pg.wait_for_timeout(1000)
            pg.click("#sec93-setup337 [data-act=sub353][data-v='0']"); pg.wait_for_timeout(900)
            r = pg.evaluate("""()=>{const s=document.getElementById('sec93-setup337'),r=s.getBoundingClientRect(),cs=getComputedStyle(s);return{on:document.documentElement.classList.contains('dlg357'),pos:cs.position,
              l:Math.round(r.left),rgt:Math.round(innerWidth-r.right),top:Math.round(r.top),bot:Math.round(innerHeight-r.bottom),title:(s.querySelector('.dh357 b')||{}).textContent,rs:!!s.querySelector('[data-act=rs357]'),x:!!s.querySelector('[data-act=x357]'),
              stage:!!s.querySelector('.stg357 .sc357 img'),gs:[...s.querySelectorAll('.sg357 button')].length}}""")
            if w > 800:
                ok(r["on"] and r["pos"] == "fixed" and abs(r["l"] - r["rgt"]) < 4 and r["top"] > 0 and r["bot"] > 0, pre + f"Film setup opens in the middle of the screen {r}")
            else:
                ok(r["on"] and r["pos"] == "fixed" and r["bot"] == 0 and r["l"] == 0, pre + f"Film setup opens as a sheet from the bottom {r}")
            ok(r["title"] and r["rs"] and r["x"] and r["stage"] and r["gs"] == 2, pre + f"title, Reset all, ×, the big example, Genre | Atmosphere {r}")
            pg.click("#sec93-setup337 [data-set$='cine93.genre'][data-val='action']"); pg.wait_for_timeout(900)
            r = pg.evaluate("()=>({g:C337().genre,n:document.querySelector('.stg357 .sn357 b').textContent,src:document.querySelector('.stg357 .sc357 img').getAttribute('src'),open:ST93().open})")
            ok(r["g"] == "action" and "g_action" in r["src"] and r["open"] == "setup337", pre + f"a pick shows in the big example and the dialog stays open {r}")
            pg.click(".stg357 .sn357 button:last-child"); pg.wait_for_timeout(900)
            ok(pg.evaluate("C337().genre") == "thriller", pre + "› steps to the next genre")
            pg.click(".stg357 .sn357 button:first-child"); pg.wait_for_timeout(900)
            ok(pg.evaluate("C337().genre") == "action", pre + "‹ steps back")
            pg.click(".stg357 .sg357 button[data-f=atmo]"); pg.wait_for_timeout(500)
            pg.click(".stg357 .sn357 button:last-child"); pg.wait_for_timeout(900)
            r = pg.evaluate("()=>({a:C337().atmo,ov:(document.querySelector('.stg357 .ov357')||{}).dataset})")
            ok(r["a"] == "mist" and r["ov"] and r["ov"].get("ov") == "mist", pre + f"the Atmosphere tab steps through the atmospheres, the picture moves with its air {r}")
            r = pg.evaluate("()=>({rain:!!document.querySelector('[data-set$=\"cine93.atmo\"][data-val=rain] .ov357[data-ov=rain]'),run:getComputedStyle(document.querySelector('.stg357 .sc357 img')).animationName})")
            ok(r["rain"] and r["run"] not in ("none", ""), pre + f"rain falls on the rain picture, the example moves {r}")
            if w > 800:
                pg.hover("#sec93-setup337 [data-set$='cine93.genre'][data-val='western']"); pg.wait_for_timeout(500)
                ok("g_western" in pg.evaluate("document.querySelector('.stg357 .sc357 img').getAttribute('src')"), pre + "pointing at a genre shows it in the example")
                pg.mouse.move(5, 450); pg.wait_for_timeout(500)
                ok("g_action" in pg.evaluate("document.querySelector('.stg357 .sc357 img').getAttribute('src')") or pg.evaluate("ST357.g.setup337") == "atmo", pre + "leaving the tiles shows the chosen one again")
            if SH: pg.screenshot(path=f"{SH}/v357-setup-{lang}.png")
            pg.click("#sec93-setup337 [data-act=rs357]"); pg.wait_for_timeout(900)
            r = pg.evaluate("()=>({g:C337().genre||'',a:C337().atmo||'',open:ST93().open})")
            ok(r["g"] == "" and r["a"] == "" and r["open"] == "setup337", pre + f"Reset all clears Film setup {r}")
            pg.click("#sec93-setup337 [data-act=x357]"); pg.wait_for_timeout(700)
            ok(pg.evaluate("ST93().open") == "" and not pg.evaluate("document.documentElement.classList.contains('dlg357')"), pre + "× closes the dialog")
            # Camera › Lens & body, Light, Palette as dialogs too; Escape closes
            for k in ["rig341", "c_light", "pal337"]:
                pg.click(f".o93[data-o93='{k}']"); pg.wait_for_timeout(1100)
                r = pg.evaluate(f"()=>({{on:document.documentElement.classList.contains('dlg357'),pos:getComputedStyle(document.getElementById('sec93-{k}')).position}})")
                ok(r["on"] and r["pos"] == "fixed", pre + f"{k} opens as a dialog {r}")
                if SH and k == "rig341": pg.screenshot(path=f"{SH}/v357-{k}-{lang}.png")
                pg.keyboard.press("Escape"); pg.wait_for_timeout(600)
                ok(pg.evaluate("ST93().open") == "", pre + f"Escape closes {k}")
            # the other options stay where they were (inline above the box)
            pg.click(".o93[data-o93='type']"); pg.wait_for_timeout(900)
            ok(pg.evaluate("document.documentElement.classList.contains('dlg357')") == (w < 768), pre + "Type opens in place (a bottom sheet on a phone, v366), with its pictures")
            pg.evaluate("()=>{ST93().open='';renderView()}")
            ok(errs == [], pre + f"no page errors {errs[:3]}")
            # ---- the start screen
            pg.evaluate("()=>go('home')"); pg.wait_for_timeout(2200)
            r = pg.evaluate("""()=>{const v=document.querySelector('#main .view'),h=v.querySelector('.hfhero'),k=[...h.children].map(c=>c.classList[0]);const top=[...v.children].map(c=>c.classList[0]);
              const sp=v.querySelector('.split357');return{hero:k.slice(0,3),top:top.slice(0,5),cta:!!v.querySelector('.pb357 [data-act=hm357]'),hl:!!v.querySelector('.pb357 h1 .hl121'),
              fc:v.querySelectorAll('.fc357 .bnc345').length,tiles:sp?sp.querySelectorAll('.ftg355 .ft355i').length:0,pr:!!(sp&&sp.querySelector('.pr357 .h357[role=heading]')),cm:v.querySelectorAll('.cm357 .xpcard').length,
              ls:!!v.querySelector('.ls357 [data-go=edit]')}}""")
            ok(r["hero"] == ["hero355", "bn345", "hfbox"] and r["top"][:4] == ["hfhero", "ls357", "ft355", "cm357"], pre + f"the reference's order: banner → feature cards → box → strip → split → community {r}")
            ok(r["cta"] and r["hl"] and r["fc"] >= 3 and r["tiles"] == 6 and r["pr"] and r["cm"] >= 5 and r["ls"], pre + f"banner CTA, highlighted word, feature cards, promo + 6 tools, community, editor strip {r}")
            if SH: pg.screenshot(path=f"{SH}/v357-home-{lang}.png")
            pg.click(".pb357 [data-act=hm357]"); pg.wait_for_timeout(900)
            r = pg.evaluate("()=>{const b=document.querySelector('#main .hfbox').getBoundingClientRect();return{inview:b.top<innerHeight&&b.bottom>0,focus:document.activeElement&&document.activeElement.id}}")
            ok(r["inview"] and r["focus"] == "hfq", pre + f"Start creating brings the box into view and puts the cursor in it {r}")
            pg.click(".split357 .pr357 [data-go=crew]"); pg.wait_for_timeout(900)
            ok(pg.evaluate("S.view") in ("crew", "video"), pre + "Make a film opens the 9 agents")
            ok(errs == [], pre + f"no page errors {errs[:3]}")
            pg.close()
        b.close()
finally:
    srv.kill()
print("v357:", "FAIL" if fails else "OK", len(fails))
sys.exit(1 if fails else 0)
