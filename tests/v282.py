#!/usr/bin/env python3
"""v282: one menu — on a computer or tablet the top bar is the site's only menu (no side menu repeating it), and the editor
(/studio/) draws the very same sections, tools and More from what the site's bar saved. Port 8482."""
import os, sys, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8482; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v282-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
SETUP = "(a)=>{S.langAsked=true;document.getElementById('langsug')?.remove();S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(a[0]);document.getElementById('modalRoot').innerHTML='';go(a[1])}"
MAIN = "()=>{const sb=document.getElementById('sb253');return{side:sb&&sb.offsetParent?sb.offsetWidth:0,pad:parseFloat(getComputedStyle(document.querySelector('.app')).paddingInlineStart),logo:document.querySelector('.tnlogo279').offsetWidth,secs:[...document.querySelectorAll('.tni279[data-tn279sec]')].map(x=>x.dataset.tn279sec),shown:[...document.querySelectorAll('#main>.topm .tni279')].filter(x=>!x.hidden).map(x=>x.dataset.tn279sec||'more'),saved:JSON.parse(localStorage.getItem('nooi.nav282')||'null')}}"
STUDIO = "()=>({secs:[...document.querySelectorAll('.smenu-list a[data-testid^=site-]')].map(x=>x.dataset.testid.slice(5)).filter(x=>x!=='library'&&x!=='account'),cur:document.querySelector('.smenu-list [aria-current=page]')?.dataset.testid,icons:document.querySelectorAll('.smenu-list .smi svg').length})"
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, lang in ((1440, "en"), (1054, "en"), (1280, "ar")):
            ctx = b.new_context(viewport={"width": w, "height": 820}); ctx.add_init_script("window.__tn282=1"); pg = ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
            pg.evaluate(SETUP, [lang, "home"]); pg.wait_for_timeout(900)
            m = pg.evaluate(MAIN)
            ok(m["side"] == 0 and m["pad"] == 0 and m["logo"] > 0, f"{w} {lang}: no side menu beside the top bar, the page starts at the edge, the logo is Home {[m['side'], m['pad'], m['logo']]}")
            ok(m["saved"] and [s["id"] for s in m["saved"]["secs"]] == m["secs"] and all(s["svg"].startswith("<svg") for s in m["saved"]["secs"]), f"{w} {lang}: the bar's sections are saved for the editor")
            pg.evaluate(SETUP, [lang, "voice"]); pg.wait_for_timeout(700)
            ok(pg.evaluate("[...document.querySelectorAll('#main .hubtabs')].some(x=>x.offsetHeight>0)"), f"{w} {lang}: a page's own tabs show again (the side menu was their only other copy)")
            for v in ("home", "edit"):
                pg.evaluate(SETUP, [lang, v]); pg.wait_for_timeout(500)
                ok(pg.evaluate(MAIN)["secs"] == m["secs"], f"{w} {lang}: the same sections on {v}")
            # (v383: the editor draws the same row on top; what doesn't fit is under More)
            pg.goto(B + "/studio/"); pg.wait_for_function("document.querySelector('[data-testid=sitenav]')", timeout=20000); pg.wait_for_timeout(1000)
            row = pg.evaluate("[...document.querySelectorAll('.sn-row>.sn-sec:not(.more)>a')].map(x=>x.dataset.testid.slice(4))"); rest = []
            if pg.query_selector("[data-testid=nav-rest]"): pg.click("[data-testid=nav-rest]"); pg.wait_for_timeout(200); rest = pg.evaluate("[...document.querySelectorAll('[data-testid=nav-pop] a')].map(x=>x.dataset.testid.slice(9))")
            go = {x["id"]: x["go"] for x in m["saved"]["secs"]}; ok(row + rest == m["secs"][:len(row)] + [go[x] for x in m["secs"][len(row):]] and pg.evaluate("document.querySelector('.sn-row a[aria-current=page]').dataset.testid") == "nav-edit", f"{w} {lang}: the editor's row is the site's own, Edit is this page {row} + {rest}")
            pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
            ok(pg.evaluate("!document.querySelector('[data-testid=nav-pop]')"), f"{w} {lang}: Escape closes the menu")
            ok(not errs, f"{w} {lang}: no page errors {errs}"); ctx.close()
        # a phone keeps its drawer and the studio its menu button
        ctx = b.new_context(**p.devices["iPhone 13"]); ctx.add_init_script("window.__tn282=1"); pg = ctx.new_page()
        pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000); pg.evaluate(SETUP, ["en", "home"]); pg.wait_for_timeout(700)
        ok(pg.evaluate("!document.querySelector('.tn279')?.offsetParent"), "phone: no top bar sections (the Menu drawer and the bottom bar as before)")
        pg.goto(B + "/studio/"); pg.wait_for_function("document.querySelector('[data-testid=site-menu]')", timeout=20000); pg.click('[data-testid="site-menu"]'); pg.wait_for_timeout(200)
        ok(pg.evaluate("document.querySelectorAll('.sn-sheet .sn-acc>div:first-child>a').length") == 13, "phone studio: the logo lists the same 13 sections, Studios included")
        ctx.close(); b.close()
finally:
    srv.kill()
print("v282", "FAIL" if fails else "OK"); [print(" -", f) for f in fails]; sys.exit(1 if fails else 0)
