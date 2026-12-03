# v336 in a real browser with a real nooi server: the "New drops" icon (count of unseen drops, panel, the count goes once opened,
# a drop opens its tool) and the "Studios" section of the top bar (the label opens the panel, the category tabs filter the cards,
# a card opens its tool and the panel closes), English and Arabic at 1440 px; nothing on a tablet bar; no page errors.
# Run: python3 tests/v336.py   (port 8336)
import asyncio, json, os, subprocess, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8336
D = tempfile.mkdtemp(prefix="nooi-v336-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
json.dump({"users": {"local": {"plan": "studio", "credits": 5000, "ledger": [], "posts": {}, "accounts": {}, "jobs": {}}}}, open(D + "/data/db.json", "w"))
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
SETUP = "(l)=>{window.__tn279=1;S.langAsked=true;document.getElementById('langsug')?.remove();S.user={name:'T',method:'google'};AU.showAuth=false;S.drops336=[];setUILang(l);document.getElementById('modalRoot').innerHTML='';go('home');renderAll()}"
async def main():
    srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(os.environ, PORT=str(PORT), DATA_DIR=D + "/data", MEDIA_DIR=D + "/media"), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(80):
            try: urllib.request.urlopen(f"http://localhost:{PORT}/v1/health"); break
            except Exception: time.sleep(.5)
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for lang, W in (("en", 1440), ("ar", 1440), ("en", 900)):
                ctx = await b.new_context(viewport={"width": W, "height": 900}); await ctx.add_init_script("window.__tn279=1"); pg = await ctx.new_page(); errs = []
                pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
                await pg.goto(f"http://localhost:{PORT}/"); await pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
                await pg.evaluate(SETUP, lang); await pg.wait_for_timeout(900)
                ND = await pg.evaluate("DROPS336.length")
                r = await pg.evaluate("()=>{const v=e=>!!e&&e.getBoundingClientRect().width>0;const row=document.querySelector('.tnr279');return {d:v(document.querySelector('.drops336')),n:document.querySelector('.n336')?.textContent||'',s:v(document.querySelector('.tni279[data-tn279sec=studios336] .tnb279')),fit:!row||row.scrollWidth<=row.clientWidth+1}}")
                tag = f"{lang} {W}"
                if W < 1024:
                    ok(not r["d"] and r["fit"], f"{tag}: a tablet bar has no New drops icon and nothing is cut {r}")
                    await pg.evaluate("()=>document.querySelector('.more279 .tnm279')?.click()"); await pg.wait_for_timeout(300)
                    await pg.evaluate("()=>document.querySelector('#tnp279 [data-studios336]')?.click()"); await pg.wait_for_timeout(300)
                    st = await pg.evaluate("()=>({open:TN279.open,cards:document.querySelectorAll('#tnp279:not([hidden]) .stcard336').length,view:S.view})")
                    ok(st["open"] == "studios336" and st["cards"] >= 10 and st["view"] == "home", f"{tag}: Studios inside More opens its own panel {st}")
                    ok(not errs, f"{tag}: no page errors {errs}"); await ctx.close(); continue
                ok(r["d"] and r["n"] == str(ND) and r["s"] and r["fit"], f"{tag}: New drops with {ND} unseen, Studios in the bar, nothing cut {r}")
                await pg.click(".drops336"); await pg.wait_for_timeout(300)
                q = await pg.evaluate("()=>{const p=document.getElementById('pop336'),r=p&&p.getBoundingClientRect();return p&&{n:p.querySelectorAll('.dr336').length,inside:r.left>=0&&r.right<=innerWidth,count:!!document.querySelector('.n336'),seen:(S.drops336||[]).length}}")
                ok(q and q["n"] == ND and q["inside"] and not q["count"] and q["seen"] >= ND, f"{tag}: the panel lists the drops on screen, the count goes {q}")
                await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
                ok(await pg.evaluate("()=>!document.getElementById('pop336')"), f"{tag}: Esc closes the drops panel")
                await pg.click(".drops336"); await pg.wait_for_timeout(200); await pg.click("#pop336 .dr336 >> nth=%d" % await pg.evaluate("DROPS336.findIndex(d=>d[0]==='motion')")); await pg.wait_for_timeout(500)
                ok(await pg.evaluate("()=>S.view==='motion'&&!document.getElementById('pop336')"), f"{tag}: a drop opens its tool")
                await pg.evaluate("()=>{go('home')}"); await pg.wait_for_timeout(1500)   # (going Home scrolls the page to the top; the bar closes its panels on a scroll)
                await pg.mouse.move(W // 2, 860); await pg.wait_for_timeout(300)   # (the pointer away from the bar: its hover open/close timers stay out of the checks)
                await pg.evaluate("()=>document.querySelector('.tni279[data-tn279sec=studios336] .tnb279').click()"); await pg.wait_for_timeout(300)
                st = await pg.evaluate("()=>({open:TN279.open,hidden:document.getElementById('tnp279')?.hidden})")
                ok(st["open"] == "studios336" and st["hidden"] is False, f"{tag}: the Studios label opens its panel {st}")
                n_all = await pg.evaluate("()=>document.querySelectorAll('#tnp279:not([hidden]) .stcard336').length")
                await pg.evaluate("()=>document.querySelector('#tnp279 [data-stc336=shop]').click()")  # (a pointer jump from the label to the panel can fire the bar's 220 ms hover-close on a slow runner; a person's mouse passes over the panel); await pg.wait_for_timeout(250)
                n_shop = await pg.evaluate("()=>document.querySelectorAll('#tnp279:not([hidden]) .stcard336').length")
                ok(n_all >= 10 and 0 < n_shop < n_all, f"{tag}: Studios opens its panel, a category filters the cards ({n_all} → {n_shop})")
                await pg.evaluate("()=>document.querySelector('#tnp279:not([hidden]) .stcard336').click()"); await pg.wait_for_timeout(500)
                st = await pg.evaluate("()=>[S.view,document.getElementById('tnp279').hidden,TN279.open]"); ok(st[0] == "ugcads" and st[1], f"{tag}: a card opens its tool, the panel closes {st}")
                ok(not errs, f"{tag}: no page errors {errs}"); await ctx.close()
            await b.close()
    finally:
        srv.kill()
asyncio.run(main())
print("v336 " + ("OK" if not fails else "FAIL"))
for f in fails: print(" -", f)
raise SystemExit(1 if fails else 0)
