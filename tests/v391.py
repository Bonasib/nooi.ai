# v391: the main button of every prompt box stands beside the box (under it on a phone), with the box's corners; the balance
# answers at once for a customer (−N / +N, the server asked again after a paid request); the owner and the admins see ∞.
import asyncio, json, os, shutil, subprocess, tempfile, time, urllib.request
from playwright.async_api import async_playwright
P = 8898; B = f"http://127.0.0.1:{P}"; D = tempfile.mkdtemp(prefix="nooi-v391-"); R = []; SH = os.environ.get("SHOTS", "")
srv = subprocess.Popen(["node", "server.js"], env={**os.environ, "PORT": str(P), "DATA_DIR": D + "/data", "MEDIA_DIR": D + "/media", "PUBLIC_BASE_URL": ""}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(80):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.25)
def chk(n, ok, x=""): R.append(ok); print("✓" if ok else "✗", n, "" if ok else x, flush=True)
BOX = {"home": ("#qkf361", "#qkf361 .btn[type=submit]"), "video": (".dock98 .cz98", '.dock98 [data-act="gen-video"]'), "image": (".dock98 .cz98", '.dock98 [data-act="gen-images"]'), "old": (".hfbox.hf345", ".hf187go")}
async def page(b, w, h, lang, role):
    c = await b.new_context(viewport={"width": w, "height": h}); pg = await c.new_page(); pg.errs = []; pg.bal = {"credits": 137}; pg.asked = 0; pg.on("pageerror", lambda e: pg.errs.append(str(e)[:200]))
    async def me(r): await asyncio.sleep(.6); await r.fulfill(json={"role": role, "perms": []})
    async def bill(r): pg.asked += 1; await r.fulfill(json={**pg.bal, "plan": "pro", "free": False, "ledger": []})
    async def llm(r): pg.bal["credits"] -= 19; await r.fulfill(json={"ok": 1})
    await pg.route("**/v1/me", me); await pg.route("**/v1/billing", bill); await pg.route("**/v1/llm/json", llm)
    await pg.goto(B + "/"); await pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'&&typeof unlim391==='function'")
    await pg.evaluate("l=>{S.user=S.user||{name:'T',method:'email'};S.langAsked=1;S.lang=l;S.credits=137;return loadMe().then(()=>{persist();renderAll()})}", lang); await pg.wait_for_timeout(1200); return c, pg
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w, h, lang in ((1440, 900, "en"), (1054, 761, "ar"), (820, 1100, "en"), (390, 844, "ar"), (360, 780, "en")):
            c, pg = await page(b, w, h, lang, None)
            for v, (bx, go) in BOX.items():
                await pg.evaluate("v=>{QK361.full=v==='old';go(v==='old'?'home':v)}", v); await pg.wait_for_timeout(900)
                r = await pg.evaluate("""([bx,go])=>{const e=document.querySelector(bx),g=document.querySelector(go);if(!e||!g)return null;const a=e.getBoundingClientRect(),b=g.getBoundingClientRect(),m=document.querySelector('#main');g.scrollIntoView({block:'center'});const q=g.getBoundingClientRect(),t=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);
                  return{out:b.left>=a.right-1||b.right<=a.left+1||b.top>=a.bottom-1,below:b.top>=a.bottom-1,w:b.width,h:b.height,in:b.left>=0&&b.right<=innerWidth+.5,side:m.scrollWidth<=m.clientWidth+1,rad:[getComputedStyle(e).borderTopLeftRadius,getComputedStyle(g).borderTopLeftRadius],hit:!!t&&(t===g||g.contains(t)),cut:g.scrollWidth>g.clientWidth+1}}""", [bx, go])
                ok = r and r["out"] and r["in"] and r["side"] and r["hit"] and not r["cut"] and r["below"] == (w < 768) and (w < 768 or (.8 <= r["w"] / r["h"] <= 1.25 if v == "home" else r["h"] >= r["w"] * .8))   # (v393) as tall as the box
                chk(f"{lang} {w} {v}: the button is outside the box, " + ("under it" if w < 768 else "beside it") + ", and can be pressed", bool(ok), r)
                if SH: await pg.screenshot(path=f"{SH}/{w}-{v}.png")
            chk(f"{lang} {w}: no page errors", not pg.errs, pg.errs); await c.close()
        c, pg = await page(b, 1280, 800, "en", None); T = "()=>document.querySelector('#main .topm .crbtn2 .crn').textContent"
        chk("a customer sees the number", await pg.evaluate(T) == "137", await pg.evaluate(T))
        await pg.evaluate("()=>API.req('/v1/llm/json',{json:{x:1}})"); await pg.wait_for_selector(".topm .dl391", timeout=5000); d = await pg.inner_text(".topm .dl391"); SH and await pg.screenshot(path=SH + "/delta.png"); await pg.wait_for_timeout(1000)
        chk("something paid: −19 rises and the number goes down by itself", d == "−19" and await pg.evaluate(T) == "118", [d, await pg.evaluate(T)])
        pg.bal["credits"] = 137; await pg.evaluate("()=>statusChanged()"); await pg.wait_for_selector(".topm .dl391.up", timeout=5000); await pg.wait_for_timeout(1000)
        chk("given back when a job ends: +19", await pg.evaluate(T) == "137", await pg.evaluate(T))
        pg.bal["credits"] = 9; await pg.evaluate("()=>statusChanged()"); await pg.wait_for_selector(".topm .crbtn2.low391", timeout=5000); chk("nearly empty: the button changes colour", True); await c.close()
        for role in ("owner", "admin"):
            c, pg = await page(b, 1280, 800, "ar", role); n0 = pg.asked; await pg.evaluate("()=>API.req('/v1/llm/json',{json:{x:1}})"); await pg.wait_for_timeout(1500)
            r = [await pg.evaluate(T), await pg.get_attribute("#main .topm .crbtn2", "aria-label"), await pg.locator(".dl391").count(), pg.asked - n0]
            await pg.evaluate("()=>go('wallet')"); await pg.wait_for_timeout(700); r.append(await pg.inner_text(".wbal b"))
            chk(f"{role}: ∞, and it never moves", r[0] == "∞" and "غير محدود" in r[1] and r[2] == 0 and r[4] == "∞" and not pg.errs, [r, pg.errs]); await c.close()
        await b.close()
try: asyncio.run(main())
finally: srv.kill(); shutil.rmtree(D, ignore_errors=True)
print("v391 all good" if all(R) else "v391 FAILED"); raise SystemExit(0 if all(R) else 1)
