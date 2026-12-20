#!/usr/bin/env python3
"""v362: every template shows a picture of what it makes (its own preview, the matching example, or its drawing), no two the same; the page
opens on All whatever was picked last time, and the picked filter is in sight; the editor's split-screen templates draw their layout. Port 8862."""
import os, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8862; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v362-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  ✗ ") + m)
    if not c: fails.append(m)
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false"), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
OPEN = "l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();S.exploreType='avatar';go('home')}"
SRC = "()=>[...document.querySelectorAll('#main [data-act=use-tpl]')].map(c=>{const m=c.querySelector('.thumb>.frame');return m.getAttribute('src')||(m.querySelector('svg')?'drawing:'+c.dataset.id:'')})"
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, h, lang in [(1054, 761, "en"), (390, 844, "ar")]:
            pg = b.new_page(viewport={"width": w, "height": h}); errs = []; pre = f"{w}/{lang}: "; pg.on("pageerror", lambda e: errs.append(str(e)[:200])); E = pg.evaluate
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000); E(OPEN, lang); pg.wait_for_timeout(700)
            E("()=>{SC.items=[...new Set(Object.values(COV362).filter(c=>c[0]!=='/'))].map(id=>({id,kind:'image',cat:'motion',url:'/cast/grumpo/face.jpg?'+id})).concat({id:'coffee-pour',kind:'video',cat:'motion',url:'/x.mp4'});go('explore')}"); pg.wait_for_timeout(900)
            r = E(SRC); ok(len(r) == 16 and all(r) and len(set(r)) == 16 and not any("x.mp4" in x for x in r), pre + f"16 templates, each its own picture {len(set(r))}/{len(r)}")
            ok(E("async()=>(await Promise.all(Object.values(COV362).filter(c=>c[0]==='/').map(u=>fetch(u).then(r=>r.ok)))).every(Boolean)"), pre + "nooi's own example pictures are there")
            E("[...document.querySelectorAll('#main .tplcats button')].find(x=>x.dataset.val==='avatar').click()"); pg.wait_for_timeout(500)
            r = E("()=>{const q=document.querySelector('#main .tplcats [aria-pressed=true]').getBoundingClientRect();return{n:document.querySelectorAll('#main [data-act=use-tpl]').length,seen:q.left>=0&&q.right<=innerWidth}}"); ok(r == {"n": 1, "seen": True}, pre + f"a filter works and its chip is in sight {r}")
            E("go('home');go('explore')"); pg.wait_for_timeout(500); ok(len(E(SRC)) == 16, pre + "opened again: All")
            E("()=>{TPLPREV.t2='/cast/grumpo/photo.jpg';renderView()}"); pg.wait_for_timeout(400); ok("/cast/grumpo/photo.jpg" in E(SRC), pre + "a template's own preview comes first")
            ok(E("document.documentElement.scrollWidth<=innerWidth") and not errs, pre + f"fits, no page errors {errs[:2]}"); pg.close()
        pg = b.new_page(viewport={"width": 1280, "height": 800}); pg.add_init_script("window.__studio219=true"); pg.goto(B + "/studio/?new=1"); pg.wait_for_function("window.__studio", timeout=30000); pg.wait_for_timeout(700)
        pg.get_by_role("button", name="Templates", exact=True).first.click(); pg.wait_for_selector("[data-testid=tpl-4]")
        r = pg.evaluate("()=>{const i=[...document.querySelectorAll('[data-testid=tpl-4] .laysw i')].map(x=>x.getBoundingClientRect());return[i.length,i[0].top===i[1].top,i[2].top>i[0].bottom,i[0].width>10]}"); ok(r == [4, True, True, True], f"the editor: the 4 grid is drawn as a grid {r}")
        if os.environ.get("SHOTS"): pg.screenshot(path=os.environ["SHOTS"] + "/v362-studio.png")
        b.close()
finally:
    srv.terminate()
print("PASS" if not fails else f"{len(fails)} failed: {fails}"); sys.exit(1 if fails else 0)
