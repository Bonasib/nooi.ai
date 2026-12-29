# v393: nooi Studio's and Create image's boxes — nothing behind "More options"; a choice closes its panel, a window with several has Done and
# never blinks; the palettes flow; the main button is as tall as the box; one credits sign; and everything chosen reaches the server.
import asyncio, json, os, subprocess, tempfile, time, urllib.request
from playwright.async_api import async_playwright
P = 8933; B = f"http://127.0.0.1:{P}"; D = tempfile.mkdtemp(prefix="nooi-v393-"); R = []; SH = os.environ.get("SHOTS", "")
srv = subprocess.Popen(["node", "server.js"], env={**os.environ, "PORT": str(P), "DATA_DIR": D + "/data", "MEDIA_DIR": D + "/media", "PUBLIC_BASE_URL": ""}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(80):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.25)
def chk(n, ok, x=""): R.append(bool(ok)); print("✓" if ok else "✗", n, "" if ok else x, flush=True)
async def page(b, w, h, lang, view):
    c = await b.new_context(viewport={"width": w, "height": h}, has_touch=w < 700); await c.add_init_script("window.__w367=true;window.__tn279=true;window.__tn282=true"); pg = await c.new_page(); pg.errs = []; pg.jobs = []; pg.on("pageerror", lambda e: pg.errs.append(str(e)[:200]))
    async def jobs(r):
        if r.request.method != "POST": return await r.continue_()
        j = json.loads(r.request.post_data or "{}"); pg.jobs.append(j); await r.fulfill(json={"id": f"r{len(pg.jobs)}", "status": "queued", "cost": 1})
    await pg.route("**/v1/me", lambda r: r.fulfill(json={"role": None, "perms": []})); await pg.route("**/v1/billing", lambda r: r.fulfill(json={"credits": 5000, "plan": "studio", "free": False, "ledger": []})); await pg.route("**/v1/jobs", jobs)
    await pg.goto(B + "/"); await pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'")
    await pg.evaluate("([l,v])=>{S.user=S.user||{name:'T',method:'email'};S.langAsked=1;S.lang=l;S.plan='studio';S.credits=5000;return loadMe().then(()=>{persist();renderAll();go(v)})}", [lang, view]); await pg.wait_for_timeout(1400); return c, pg
SIZE = """()=>{const a=document.querySelector('#main .dock98 .cz98').getBoundingClientRect(),g=document.querySelector('#main .dock98 [data-act^="gen-"]').getBoundingClientRect();return[a.height,g.height,a.top-g.top].map(Math.round)}"""
opened = "()=>ST93().open"
async def ch(pg, k): await pg.click(f"#main .dock98 [data-o93={k}]"); await pg.wait_for_timeout(450)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w, h, l in ((1440, 900, "en"), (1054, 761, "ar"), (820, 1100, "en")):
            for v in ("video", "image"):
                c, pg = await page(b, w, h, l, v); t = f"{l} {w} {v}: "
                r = await pg.evaluate("""()=>{const d=document.querySelector('#main .dock98'),R=e=>e.getBoundingClientRect(),vis=[...d.querySelectorAll('.rf130>:not(.cards355):not(.off364),.cards355>*,.opt93 .o93')].filter(e=>e.offsetWidth&&!e.matches('.cx364')),b=R(d.querySelector('.cz98')),row=[...d.querySelectorAll('.rf130>:is(.add98,.t136),.ca364,.cd355')].filter(e=>e.offsetWidth);
                  return{more:!!d.querySelector('[data-act=adv361]'),old:[...d.querySelectorAll('.pk84c')].filter(x=>x.offsetWidth).length,out:vis.filter(e=>R(e).left<b.left-1||R(e).right>b.right+1).length,h:[...new Set(row.map(e=>Math.round(R(e).height)))],cards:[...d.querySelectorAll('.cd355')].filter(x=>x.querySelector('.lv393')).length,cut:row.filter(e=>e.scrollHeight>e.clientHeight+2).length,side:document.documentElement.scrollWidth>innerWidth}}""")
                chk(t + "no 'More options', every tile inside the box at one height, four cards with an example", not r["more"] and not r["old"] and not r["out"] and len(r["h"]) == 1 and r["cards"] == 4 and not r["cut"] and not r["side"], r)
                a = await pg.evaluate(SIZE); await pg.fill("#dprompt" if v == "video" else "#iprompt", "a line\n" * 7); await pg.wait_for_timeout(300); z = await pg.evaluate(SIZE)
                chk(t + "the main button is as tall as the box, also when it grows", abs(a[0] - a[1]) <= 3 and abs(z[0] - z[1]) <= 3 and z[0] > a[0] and abs(z[2]) <= 2, [a, z])
                if SH: await pg.screenshot(path=f"{SH}/{w}-{v}.png")
                chk(t + "no page errors", not pg.errs, pg.errs); await c.close()
        c, pg = await page(b, 1280, 800, "en", "video")
        chk("one credits sign: what's new has its own", await pg.evaluate("()=>!!document.querySelector('.topm .drops336')&&document.querySelector('.topm .drops336 svg').innerHTML!==(()=>{const t=document.createElement('i');t.innerHTML=ic('spark');return t.querySelector('svg').innerHTML})()"))
        # the palette: the window never leaves the screen while palettes change; the example flows; a tap on one closes
        await ch(pg, "pal337"); await pg.wait_for_timeout(700)
        await pg.evaluate("()=>{window.G=[];const f=()=>{const s=document.querySelector('#sec93-pal337.dlg357');G.push(s?+getComputedStyle(s).opacity:0);if(!window.STOP)requestAnimationFrame(f)};f()}")
        for _ in range(3): await pg.click('.pn393[data-d="1"]'); await pg.wait_for_timeout(120)
        mid = await pg.evaluate("()=>document.querySelectorAll('.pv356 .xf393').length"); await pg.wait_for_timeout(600); await pg.keyboard.press("ArrowRight"); await pg.wait_for_timeout(500)
        g = await pg.evaluate("()=>{window.STOP=1;return[Math.min(...G),G.length]}"); chk("the palette window never blinks while palettes change, and they flow into each other", g[0] == 1 and g[1] > 20 and mid >= 1, [g, mid])
        v4 = await pg.evaluate("()=>[C337().pal,CIN82.pal[3][0]]"); chk("‹ ›, and the arrow keys, step through the palettes", v4[0] == v4[1], v4)
        await pg.click('#sec93-pal337 .tile[data-val="' + await pg.evaluate("()=>CIN82.pal[6][0]") + '"]'); await pg.wait_for_timeout(450)
        chk("a tap on a palette picks it and closes", await pg.evaluate(opened) == "" and await pg.evaluate("()=>C337().pal===CIN82.pal[6][0]") and await pg.inner_text("[data-o93=pal337] .o93v") == await pg.evaluate("()=>CIN82.pal[6][1]"))
        # a window with several questions
        await ch(pg, "setup337"); await pg.evaluate("()=>{window.G=[];window.STOP=0;const f=()=>{const s=document.querySelector('#sec93-setup337.dlg357');G.push(s?+getComputedStyle(s).opacity:0);if(!window.STOP)requestAnimationFrame(f)};setTimeout(f,250)}"); await pg.wait_for_timeout(300)
        await pg.evaluate("()=>{const w=document.querySelector('.dw367');w.scrollTo({top:w.scrollTop+76,behavior:'smooth'})}"); await pg.wait_for_timeout(1000)
        await pg.click('#sec93-setup337 .t353:has-text("Style")'); await pg.wait_for_timeout(250); await pg.click("#sec93-setup337 [data-act=px393][data-v=anime]"); await pg.wait_for_timeout(350)
        await pg.click('#sec93-setup337 .t353:has-text("Type of video")'); await pg.wait_for_timeout(300); await pg.evaluate("()=>{const w=document.querySelector('.dw367');w.scrollTo({top:w.scrollTop+38,behavior:'smooth'})}"); await pg.wait_for_timeout(900)
        g = await pg.evaluate("()=>{window.STOP=1;return Math.min(...G)}"); s = await pg.evaluate("()=>[ST93().open,C337().genre,S.draft.style,S.draft.type]")
        chk("Film setup stays open through genre, style and type, without a blink", g == 1 and s[0] == "setup337" and s[1] and s[2] == "anime" and s[3] != "story", [g, s])
        await pg.click(".dn393"); await pg.wait_for_timeout(400); chk("Done closes it, and the card says what was chosen", await pg.evaluate(opened) == "" and "+" in await pg.inner_text("[data-o93=setup337] .o93v"), await pg.inner_text("[data-o93=setup337]"))
        await ch(pg, "rig341"); await pg.click('#sec93-rig341 .t353:has-text("Movement")'); await pg.wait_for_timeout(300)
        for m in ("orbit", "crane"): await pg.click(f'#sec93-rig341 [data-act=mv337][data-v={m}]'); await pg.wait_for_timeout(300)
        await pg.click('#sec93-rig341 .t353:has-text("Framing")'); await pg.wait_for_timeout(300); await pg.evaluate("()=>{const w=document.querySelector('#sec93-rig341 .dw367');w.scrollTo({top:w.scrollTop+76,behavior:'smooth'})}"); await pg.wait_for_timeout(900)
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400); chk("Escape closes the camera with its choices kept", await pg.evaluate("()=>ST93().open===''&&C337().moves.length===2&&!!C337().shot"))
        await ch(pg, "c_light"); await pg.evaluate("()=>{const w=document.querySelector('#sec93-c_light .dw367');w.scrollTo({top:w.scrollTop+76,behavior:'smooth'})}"); await pg.wait_for_timeout(900); await pg.mouse.click(4, 400); await pg.wait_for_timeout(500)
        chk("a tap outside keeps the light and shows it on the card", await pg.evaluate("()=>!!C337().light&&ST93().open===''") and await pg.inner_text("[data-o93=c_light] .o93v") != "Auto")
        # short questions close on the answer
        for k, sel, q, want in (("model", "[data-val=kling30]", "S.draft.model", "kling30"), ("length", '[data-act=len132][data-v="10"]', "+S.draft.dur", 10), ("fmt393", '[data-v="9:16"]', "S.draft.aspect", "9:16"), ("res365", '[data-act=res365]:nth-of-type(2)', "document.querySelector('[data-o93=res365] .o93v').textContent", "1080p"), ("res365", '[data-set="draft.fps"][data-val="60"]', "+S.draft.fps", 60), ("takes", '[data-val="2"]', "+S.draft.variations", 2)):
            await ch(pg, k); await pg.click(f"#sec93-{k} {sel}"); await pg.wait_for_timeout(450); g = await pg.evaluate(f"()=>[{q},ST93().open]"); chk(f"{k}: one tap chooses and closes", g == [want, ""], g)
        await ch(pg, "sound"); on = await pg.evaluate("()=>S.draft.audio"); 
        if not on: await pg.click("[data-act=snd393][data-v=on]"); await pg.wait_for_timeout(300)
        await pg.fill("#sec93-sound [data-bind='draft.vo']", "Welcome home"); await pg.wait_for_timeout(200); chk("with sound: voiceover, a voice to hear, music", await pg.evaluate("()=>['[data-act=hear393]','[data-bind=\"draft.vo\"]','[data-set=\"draft.music354\"]'].every(q=>document.querySelector('#sec93-sound '+q).offsetWidth)"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(350)
        await pg.click("#main .dock98 .sc393"); await pg.wait_for_timeout(300); chk("the script opens from its icon beside the words", await pg.is_visible("#sec93-scr258 textarea")); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await pg.click(".cast355"); await pg.wait_for_timeout(500); await pg.evaluate("()=>document.querySelectorAll('#sec93-more details').forEach(d=>d.open=true)"); chk("Elements opens cast and what to avoid", await pg.is_visible("#sec93-more [data-bind='draft.neg']")); await pg.fill("#sec93-more [data-bind='draft.neg']", "blurry hands"); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
        # what is sent
        async def send(text):
            n = len(pg.jobs); await pg.fill("#dprompt", text); await pg.click('#main [data-act="gen-video"]')
            for _ in range(40):
                await pg.wait_for_timeout(200)
                if len(pg.jobs) > n: break
            await pg.wait_for_timeout(500); return pg.jobs[n] if len(pg.jobs) > n else {}
        j = await send("A lighthouse in a storm"); m = j.get("meta") or {}; W = (j.get("prompt") or "").lower()
        have = await pg.evaluate("()=>{const c=C337(),p=(k,v)=>pick354(k,v)[3].toLowerCase();return{genre:p('genre',c.genre),light:p('light',c.light),shot:p('shot',c.shot),moves:c.moves.map(x=>MVW337[x].toLowerCase()),pal:p('pal',c.pal)}}")
        miss = [k for k, v in have.items() for x in (v if isinstance(v, list) else [v]) if x[:18] not in W]
        chk("the words sent carry genre, light, framing, both moves and the palette", j and not miss, [miss, W[:900], have])
        chk("engine, length, format, quality, frame rate, takes, style, type, sound, voiceover, avoid are sent", j.get("model") == "kling30" and +j.get("dur", 0) == 10 and j.get("aspect") == "9:16" and str(m.get("res")).lower() == "1080p" and m.get("fps") == 60 and len(pg.jobs) == 2 and m.get("style") == "anime" and m.get("type") not in (None, "story") and m.get("audio") is not False and m.get("vo") == "Welcome home" and m.get("neg") == "blurry hands", {k: v for k, v in {**j, **m}.items() if k not in ("prompt", "meta")})
        chk("pressing Generate leaves no option open", await pg.evaluate(opened) == "")
        await ch(pg, "sound"); await pg.click("[data-act=snd393][data-v=off]"); await pg.wait_for_timeout(450); chk("Silent closes and says Off", await pg.evaluate(opened) == "" and "Off" in await pg.inner_text("[data-o93=sound]"))
        j = await send("A quiet lake"); m = j.get("meta") or {}; chk("silent means silent: the line left in the box isn't sent", j and m.get("audio") is False and not m.get("vo"), m)
        chk("no page errors", not pg.errs, pg.errs); await c.close()
        # Create image
        c, pg = await page(b, 1280, 800, "ar", "image")
        for k, sel, q in (("style393", "[data-v=anime]", "()=>S.img.style"), ("fmt393", '[data-v="16:9"]', "()=>S.img.aspect"), ("icount", '[data-val="2"]', "()=>+S.img.count"), ("i_pal", ".tile:nth-child(4)", "()=>img366().pal")):
            await ch(pg, k); await pg.wait_for_timeout(300); await pg.click(f"#sec93-{k} {sel}"); await pg.wait_for_timeout(450); chk(f"image {k}: one tap chooses and closes", await pg.evaluate(opened) == "" and await pg.evaluate(q))
        await ch(pg, "i_cam"); await pg.click("#sec93-i_cam .t353:nth-of-type(2)"); await pg.wait_for_timeout(300); await pg.evaluate("()=>{const w=document.querySelector('#sec93-i_cam .dw367');w.scrollTo({top:w.scrollTop+76,behavior:'smooth'})}"); await pg.wait_for_timeout(900); await pg.click(".dn393"); await pg.wait_for_timeout(400)
        await pg.fill("#iprompt", "منارة في عاصفة"); await pg.click('#main [data-act="gen-images"]'); await pg.wait_for_timeout(2500); j = pg.jobs[0] if pg.jobs else {}; W = (j.get("prompt") or "").lower(); hv = await pg.evaluate("()=>{const c=img366();return[pick354('pal',c.pal)[3],pick354('shot',c.shot)[3]].map(x=>x.toLowerCase().slice(0,18))}")
        chk("image: style, format, palette and framing reach the server, two pictures", len(pg.jobs) == 2 and j.get("aspect") == "16:9" and (j.get("meta") or {}).get("style") == "anime" and all(x in W for x in hv), [len(pg.jobs), j, hv]); chk("image: no page errors", not pg.errs, pg.errs); await c.close()
        # phone
        for v in ("video", "image"):
            c, pg = await page(b, 390, 844, "ar", v); r = await pg.evaluate("()=>{const e=[...document.querySelectorAll('#main .dock98 :is(.rf130>:is(.add98,.t136),.ca364,.cz98m>.add98)')].filter(x=>x.offsetWidth).map(x=>x.offsetHeight);return[...new Set(e)]}")
            await pg.click("[data-act=adv361]"); await pg.wait_for_timeout(350); k = "sound" if v == "video" else "i_pal"; await ch(pg, k); await pg.wait_for_timeout(300)
            await pg.click("[data-act=snd393][data-v=off]" if v == "video" else "#sec93-i_pal .tile:nth-child(3)"); await pg.wait_for_timeout(500)
            chk(f"phone {v}: tiles at one height; the list opens, an answer goes back to it", len(r) == 1 and await pg.evaluate(opened) == "" and await pg.is_visible(".ah366") and not pg.errs, [r, pg.errs]); await c.close()
        await b.close()
try: asyncio.run(main())
finally: srv.kill()
print("v393 all good" if all(R) else f"v393 FAILED {R.count(False)}"); raise SystemExit(0 if all(R) else 1)
