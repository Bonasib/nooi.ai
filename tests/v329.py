# v329: the AI avatars have their own place in nooi Studio — a rail section "Avatars" (AI avatars · Recast), not under Audio.
#  Audio = Music & voice · Sound effects; Stock & AI no longer holds the people tools; an old saved tab falls back;
#  the AI Hub opens the new section; the phone rail still reaches it.  EN computer + AR phone.
import asyncio, os, subprocess, sys, time, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8832; B = f"http://localhost:{PORT}"
P = "window.__studio.editor.project"; FAIL = []
def chk(n, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + n + ("" if ok else f"  -> {extra}")); (None if ok else FAIL.append(n))

async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}, has_touch=w < 500); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    # an edit saved before v329 remembered "avatars" under Audio and "recast" under Stock & AI
    await pg.add_init_script("window.__studio219=true;localStorage.setItem('nooi.studio.lang','" + lang + "')")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>window.__studio.ui.set(s=>({lang:l,sub:{...s.sub,audio:'avatars',stock:'recast'}}))", lang); await pg.wait_for_timeout(300)
    T = f"[{lang} {w}]"
    rails = await E("()=>[...document.querySelectorAll('[data-testid^=rail-]')].map(b=>b.dataset.testid.slice(5))")
    chk(T + " the rail has its own Avatars section, before Auto", "people" in rails and rails.index("people") == rails.index("auto") - 1, rails)
    lbl = await E("()=>document.querySelector('[data-testid=rail-people] span')?.textContent")
    chk(T + " the section is named", lbl == ("Avatars" if lang == "en" else "الأفاتار"), lbl)
    await E("()=>window.__studio.ui.set({rail:'audio',panelOpen:true})"); await pg.wait_for_timeout(300)
    tabs = await E("()=>[...document.querySelectorAll('.panel .subtabs button')].map(b=>[b.textContent,b.getAttribute('aria-selected')])")
    chk(T + " Audio = Music & voice · Sound effects (no avatars)", len(tabs) == 2 and tabs[0][1] == "true", tabs)
    chk(T + " an old saved 'avatars' tab under Audio falls back to the first tab", await E("()=>!document.querySelector('[data-testid=avatars-panel]')"), "")
    await E("()=>window.__studio.ui.set({rail:'stock',panelOpen:true})"); await pg.wait_for_timeout(300)
    st = await E("()=>[...document.querySelectorAll('.panel .subtabs button')].map(b=>[b.textContent,b.getAttribute('aria-selected')])")
    chk(T + " Stock & AI keeps the making tools only (three groups since v380, the first group's first tab selected)", len(st) >= 3 and await E("()=>document.querySelectorAll('.stk380 button').length") == 3 and st[0][1] == "true" and not await E("()=>!!document.querySelector('[data-testid=recast-panel]')"), st)
    # the section itself, by a real tap on the rail
    btn = pg.locator('[data-testid="rail-people"]'); await btn.scroll_into_view_if_needed()
    await (btn.tap() if w < 500 else btn.click()); await pg.wait_for_timeout(300)
    if not await E("()=>!!document.querySelector('.panel .subtabs')"): await (btn.tap() if w < 500 else btn.click()); await pg.wait_for_timeout(300)
    pt = await E("()=>[...document.querySelectorAll('.panel .subtabs button')].map(b=>b.textContent)")
    chk(T + " Avatars = AI avatars · Recast", len(pt) == 2, pt)
    await pg.wait_for_selector('[data-testid="avatars-panel"]', timeout=10000)
    chk(T + " the AI avatars open first", True)
    await pg.locator('.panel .subtabs button').nth(1).click(); await pg.wait_for_selector('[data-testid="recast-panel"]', timeout=10000)
    chk(T + " Recast opens in the same section", True)
    vw = await E("()=>innerWidth"); off = await E("()=>[...document.querySelectorAll('.panel .subtabs button')].filter(b=>{const r=b.getBoundingClientRect();return r.right>innerWidth+1||r.left<-1}).length")
    chk(T + " the section's tabs fit the screen", off == 0, off)
    if w > 500:
        await E("()=>window.__studio.ui.set({rail:'media'})")
        await pg.click('[data-testid="hub"]'); await pg.click('[data-testid="hub-avatars"]'); await pg.wait_for_timeout(300)
        chk(T + " the AI Hub's 'AI avatars' opens the section", await E("()=>window.__studio.ui.get?.().rail ?? null") in ("people", None) and await E("()=>!!document.querySelector('[data-testid=avatars-panel]')"), "")
    chk(T + " no page errors", not errs, errs)
    await ctx.close()

async def main():
    tmp = tempfile.mkdtemp(prefix="nooi-v329-"); env = dict(os.environ, PORT=str(PORT), DATA_DIR=tmp + "/data", MEDIA_DIR=tmp + "/media")
    srv = subprocess.Popen(["node", "server.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                import urllib.request; urllib.request.urlopen(B + "/v1/health", timeout=1); break
            except Exception: time.sleep(0.25)
        async with async_playwright() as p:
            b = await p.chromium.launch()
            await run(b, 1440, "en"); await run(b, 390, "ar")
            await b.close()
    finally:
        srv.terminate()
    print(f"\n{'ALL PASS' if not FAIL else str(len(FAIL)) + ' FAILED'}"); sys.exit(1 if FAIL else 0)
asyncio.run(main())
