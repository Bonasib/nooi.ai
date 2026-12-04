#!/usr/bin/env python3
"""v356: examples on the choices — every palette shown on the same woman (made on the device), a big example that follows the
palette you point at or pick and your own colours while you drag them, the Palette card with its picture, light pictures on the
light choices, the new style and camera-move pictures, the phone's mode tabs in one sideways row, the example ideas above the
box on short screens. Port 8856."""
import os, sys, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8856; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v356-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
SH = os.environ.get("SHOTS")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
OPEN = "l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();S.jobs=[];S.draft.cine93={};S.studio93={open:''};go('video')}"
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
            # Palette
            pg.evaluate("document.querySelector(\".o93[data-o93='pal337']\").click()"); pg.wait_for_timeout(1800)
            r = pg.evaluate("()=>{const s=document.getElementById('sec93-pal337'),t=[...s.querySelectorAll('[data-set$=\"cine93.pal\"]')].filter(b=>b.dataset.val);return{n:t.length,pic:t.filter(b=>b.querySelector('img.bg284[src^=\"data:image\"]')).length,sw:t.filter(b=>b.querySelector('.sw356')).length,pv:!!s.querySelector('.pv356 img'),auto:s.querySelector('.pv356').classList.contains('auto356')}}")
            ok(r["n"] >= 12 and r["pic"] == r["n"] and r["sw"] == r["n"] and r["pv"] and r["auto"], pre + f"every palette on the woman with its colours, an example at the top {r}")
            # the pictures differ (a real recolour, not one picture)
            r = pg.evaluate("async()=>{const px=async k=>{const u=await palPic356(palCols356(k),60),i=new Image();await new Promise(z=>{i.onload=z;i.src=u});const c=document.createElement('canvas');c.width=60;c.height=45;const g=c.getContext('2d');g.drawImage(i,0,0);const d=g.getImageData(0,0,60,45).data;let s=[0,0,0];for(let j=0;j<d.length;j+=4){s[0]+=d[j];s[1]+=d[j+1];s[2]+=d[j+2]}return s.map(v=>Math.round(v/(d.length/4)))};return{mono:await px('mono'),neon:await px('neon'),forest:await px('forest')}}")
            m, n_, f = r["mono"], r["neon"], r["forest"]
            ok(max(m) - min(m) < 6 and n_[2] > n_[1] + 20 and f[1] > f[0], pre + f"black & white is grey, neon leans blue/magenta, forest green {r}")
            # picking teal: the example names it, the card shows it
            pg.click("#sec93-pal337 [data-set$='cine93.pal'][data-val='teal']"); pg.wait_for_timeout(1500)
            r = pg.evaluate("()=>({p:cine93().pal,cap:document.querySelector('.pv356 b').textContent,card:!!document.querySelector('.cd355[data-o93=\"pal337\"] .o93i.pi356 img'),open:!document.getElementById('sec93-pal337').hidden})")
            ok(r["p"] == "teal" and ("Teal" in r["cap"] or "تركوازي" in r["cap"]) and r["card"] and r["open"], pre + f"teal picked: the example names it, the Palette card shows the picture {r}")
            if w > 800:
                pg.hover("#sec93-pal337 [data-set$='cine93.pal'][data-val='neon']"); pg.wait_for_timeout(700)
                r = pg.evaluate("document.querySelector('.pv356 b').textContent")
                ok("Neon" in r, pre + f"pointing at a palette shows it in the example {r}")
                pg.mouse.move(5, 5); pg.wait_for_timeout(700)
                ok("Teal" in pg.evaluate("document.querySelector('.pv356 b').textContent"), pre + "leaving the palettes shows the chosen one again")
            if SH: pg.screenshot(path=f"{SH}/v356-pal-{lang}.png")
            # own colours: live while dragging
            pg.click("#sec93-pal337 .pal337own"); pg.wait_for_timeout(1500)
            before = pg.evaluate("document.querySelector('.pv356 img').src.length")
            pg.evaluate("()=>{const i=document.querySelector('[data-pal337=\"0\"]');i.value='#ff0000';i.dispatchEvent(new Event('input',{bubbles:true}))}"); pg.wait_for_timeout(900)
            r = pg.evaluate("()=>({cap:document.querySelector('.pv356 b').textContent,c:own337()[0],sw:document.querySelector('.pv356 .sw356').getAttribute('style'),own:!!document.querySelector('.pal337own img.own356')})")
            ok(r["c"] == "#ff0000" and "#ff0000" in r["sw"] and r["own"] and ("Your" in r["cap"] or "ألوانك" in r["cap"]), pre + f"your own colours: the example follows the colour picker {r}")
            # Light pictures
            pg.evaluate("document.querySelector(\".o93[data-o93='c_light']\").click()"); pg.wait_for_timeout(1000)
            r = pg.evaluate("()=>{const q=s=>[...document.querySelectorAll('#sec93-c_light [data-set$=\"'+s+'\"]')].filter(b=>b.dataset.val);const pic=a=>a.filter(b=>b.querySelector('img.bg284[src*=\"ex356/l_\"],img.bg284[data-s359^=\"ex356/l_\"]')).length;const L=q('cine93.light'),D=q('cine93.lightdir'),K=q('cine93.lightk'),Q=q('cine93.lightq');return{l:[L.length,pic(L)],d:[D.length,pic(D)],k:[K.length,pic(K)],q:[Q.length,pic(Q)]}}")
            ok(all(v[0] and v[0] == v[1] for v in r.values()), pre + f"every light choice has its picture {r}")
            r = pg.evaluate("async()=>{const ks=['natural','studio','noir','window','practical','fire','front','side','back','top','under','silhouette','warm','cool','mixed'];const bad=[];for(const k of ks){const ok=await new Promise(z=>{const i=new Image();i.onload=()=>z(i.naturalWidth>=200);i.onerror=()=>z(false);i.src='ex356/l_'+k+'.webp'});if(!ok)bad.push(k)}return bad}")
            ok(r == [], pre + f"the light pictures load {r}")
            # styles and moves
            r = pg.evaluate("async()=>{const ks=['ex356/an205felt','ex356/an205toy','ex356/an205cel','ex356/an205retro','ex356/an205neon','ex356/an205paper','ex356/productshot','ex356/m_zoomin','ex356/m_crashzoom','ex356/m_aerial','ex356/m_fpv'];const bad=[];for(const k of ks){const ok=await new Promise(z=>{const i=new Image();i.onload=()=>z(i.naturalWidth>=200);i.onerror=()=>z(false);i.src=k+'.webp'});if(!ok)bad.push(k)}return bad}")
            ok(r == [], pre + f"the new style and move pictures load {r}")
            pg.evaluate("document.querySelector(\".o93[data-o93='rig341']\").click()"); pg.wait_for_timeout(300); pg.click("#sec93-rig341 .t353[data-v='2']"); pg.wait_for_timeout(800)
            r = pg.evaluate("()=>['zoomIn','crashZoom','aerial','fpv'].map(k=>{const b=document.querySelector('#sec93-rig341 [data-act=\"mv337\"][data-v=\"'+k+'\"],#sec93-rig341 [data-v=\"'+k+'\"]');const i=b&&b.querySelector('img.bg284');return i?i.dataset.mv355||'':'none'})")
            ok(all(x and x != "none" for x in r), pre + f"zoom in, crash zoom, aerial and FPV have moving pictures {r}")
            # the phone's mode tabs: one sideways row
            if w < 800:
                r = pg.evaluate("()=>{const m=document.querySelector('#main .view .mode93');const bs=[...m.querySelectorAll('button')];return{h:m.getBoundingClientRect().height,tops:[...new Set(bs.map(b=>Math.round(b.getBoundingClientRect().top)))].length,scroll:m.scrollWidth>m.clientWidth,wrap:bs.some(b=>b.getBoundingClientRect().height>44)}}")
                ok(r["tops"] == 1 and not r["wrap"] and r["h"] < 56, pre + f"mode tabs in one row, no word wrapped {r}")
            ok(not errs, pre + f"no page errors {errs}")
            pg.close()
        # short computer screen: the example ideas stay above the box
        pg = b.new_page(viewport={"width": 1280, "height": 620})
        pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
        pg.evaluate(OPEN, "en"); pg.wait_for_timeout(1500)
        r = pg.evaluate("()=>{const d=document.querySelector('.dock98').getBoundingClientRect().top,ex=[...document.querySelectorAll('.ex98b')].filter(b=>b.offsetParent);return{n:ex.length,bottom:Math.max(...ex.map(b=>b.getBoundingClientRect().bottom)),dock:d}}")
        ok(r["n"] >= 1 and r["bottom"] <= r["dock"] + 1, f"1280x620: the example ideas sit above the box {r}")
        if SH: pg.screenshot(path=f"{SH}/v356-short.png")
        b.close()
finally:
    srv.terminate()
print("FAIL" if fails else "ALL OK", len(fails))
sys.exit(1 if fails else 0)
