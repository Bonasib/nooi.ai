#!/usr/bin/env python3
"""v389: scenes from one take (each part in another place, in line with the voice), a scene that follows an earlier one in the same place,
the six ready layouts, the AI tools in three groups, and the agents' sentences for them. Ports 8896 (site) / 8897 (stand-ins).
Run: python3 tests/v389.py (SHOTS=/tmp/dir saves pictures; ONLY=server,en,ar)"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# the same site, stand-in engine, take (14 s of a person, pauses at 3.4, 7.0 and 10.6 s) and helpers as v378
exec(compile(open(ROOT + "/tests/v378.py").read().split("\ndef server():")[0].replace("8882, 8883", "8896, 8897").replace("nooi-v378-", "nooi-v389-"), "v378-setup", "exec"))
P = "window.__studio.editor.project"
SIDE = "()=>{const bad=[];for(const e of document.querySelectorAll('.libbody *,.panel *,.sheet *,.modal *')){const r=e.getBoundingClientRect(),c=getComputedStyle(e);if(r.width&&(r.left<-1||r.right>innerWidth+1)&&c.position!=='fixed'&&!e.closest('.subtabs,.tabs377,.rail'))bad.push(e.className+' '+Math.round(r.left)+'–'+Math.round(r.right))}return bad.slice(0,6)}"
MAIN = "()=>{const p=" + P + ",m=p.tracks.filter(t=>t.kind==='video').at(-1);return m.clips.map(c=>[+c.start.toFixed(2),+c.dur.toFixed(2),+c.in.toFixed(2),c.asset,!!c.orig359])}"
def server():
    u = up(D + "/talk.webm", TOK)
    def job(a, b, sc, **k): return call("/v1/jobs", {"kind": "video", "prompt": "", "title": "x", "meta": {"edit135": {"src": u, "from": a, "to": b, "eng": "real", "scene": sc, **k}, "ag378": {"p": "P1", "asset": "A1", "from": a, "to": b, "world": sc.get("world"), "angle": ""}}}, TOK)
    s1, j1 = job(0, 4, {"world": "snow", "outfit": "coat"}); s2, j2 = job(4, 8, {"world": "snow"}, like=j1.get("id")); chk("two scenes in one place are taken", s1 == 200 and s2 == 200, [s1, j1, s2, j2])
    d1, d2 = wait(j1["id"], TOK), wait(j2["id"], TOK); chk("both are made", d1["status"] == d2["status"] == "done", [d1, d2]); st = stats(); tasks = st.get("tasks") or st.get("jobs") or st
    txt = json.dumps(st, ensure_ascii=False); chk("the engine is told the place, the clothes, and to keep the performance", "snow" in txt.lower() and "coat" in txt.lower() and re.search(r"same (?:person|people|performance|face)", txt) is not None, txt[-1500:])
    q1, q2 = call("/v1/edit135/quote", {"src": u, "from": 4, "to": 8, "eng": "real"}, TOK)[1], call("/v1/edit135/quote", {"src": u, "from": 4, "to": 8, "eng": "real", "pics": 1}, TOK)[1]; chk("a picture's engine is priced before", q1["total"] > 0 and q2["total"] > 0, [q1, q2])
    s, r = job(0, 4, {"world": "../nope"}); chk("an unknown place without words is refused", s == 400, [s, r])
    r = call("/v1/skills378")[1]["skills"]; chk("the two new skills are listed, with Arabic", {"one-take-film", "before-after"} <= {x.get("name") or x.get("id") for x in r} and all(x.get("title_ar") for x in r), r)
async def studio(b, lang, w, h):
    ph = w < 700; ctx = await b.new_context(viewport={"width": w, "height": h}, has_touch=ph, is_mobile=ph); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:300])); E = pg.evaluate; tag = f"{lang} {w}"
    async def shot(n):
        if SH: os.makedirs(SH, exist_ok=True); await pg.screenshot(path=f"{SH}/{lang}{w}-{n}.png")
    async def fresh(pics=0):
        await pg.goto(f"{B}/studio/?new=1&lang={lang}"); await pg.wait_for_function("window.__studio&&" + P, timeout=60000); await E("()=>window.__studio.ui.set({rail:'media',panelOpen:true})"); fs = [D + "/talk.webm"] + [ROOT + "/public/ex357/" + x for x in sorted(os.listdir(ROOT + "/public/ex357"))[:pics]]
        await pg.set_input_files('[data-testid="file-input"]', fs); await pg.wait_for_function(f"(n)=>Object.values({P}.assets).length===n&&Object.values({P}.assets).some(a=>a.duration>13)", arg=len(fs), timeout=60000)
        await E(f"()=>window.__studio.actions.addAsset(Object.values({P}.assets).find(a=>a.kind==='video'))"); await pg.wait_for_timeout(400)
    open_ = lambda rail, sub: E("([r,s])=>window.__studio.ui.set(u=>({rail:r,sub:{...u.sub,[r]:s},panelOpen:true}))", [rail, sub])
    await fresh(); await open_("stock", "scenes380"); 
    try: await pg.wait_for_selector('[data-testid="sc-row-1"]')
    except Exception: await shot('stuck'); print(errs, await E('()=>document.body.innerText.slice(0,1500)')); raise
    await pg.wait_for_timeout(1800); await shot("scenes")
    chk(f"{tag}: one panel only, and it fits", await pg.locator(".sc380").count() == 1 and await pg.locator('[data-testid^="gen-"]').count() == 0 and not await E(SIDE), await E(SIDE))
    raw = await E("()=>{const o=document.querySelector('.sc380').innerText+document.querySelector('.stk380').parentElement.innerText;return (o.match(/(?:sc380|stk380|sub|ag378)\\.[\\w]+/g)||[])}"); chk(f"{tag}: every line has its words", not raw, raw)
    await pg.wait_for_function("()=>{const x=document.querySelector('[data-testid=sc-go]');return x&&!x.disabled}", timeout=40000); lab = await pg.inner_text('[data-testid="sc-go"]'); n = await E("()=>document.querySelectorAll('[data-testid^=sc-row-]').length"); await shot("scenes-price")
    await pg.click('[data-testid="sc-row-1"]') if not await pg.locator('[data-testid="sc-w-snow"]').count() else None; await pg.click('[data-testid="sc-w-snow"]'); await pg.wait_for_function("()=>{const x=document.querySelector('[data-testid=sc-go]');return x&&!x.disabled}", timeout=40000); await pg.locator('[data-testid="sc-edit"]').scroll_into_view_if_needed(); await shot("scene-edit")
    g = await E("()=>{const r=document.querySelector('[data-testid=sc-go]').getBoundingClientRect();return r.top>0&&r.bottom<=innerHeight}"); chk(f"{tag}: the button stays in sight", g)
    await pg.click('[data-testid="sc-go"]'); await pg.wait_for_function("(" + MAIN + ")().filter(x=>x[4]).length>=2&&!document.querySelector('[data-testid=sc-run]')", timeout=200000); c = await E(MAIN)
    chk(f"{tag}: every scene is in its own seconds, the voice in line", all(abs(x[0] - x[2]) < .06 for x in c) and abs(sum(x[1] for x in c) - 14) < .15, [lab, n, c]); await pg.wait_for_timeout(700); await shot("scenes-done")
    # the reel from those scenes
    pid = await E(f"()=>{P}.id"); await pg.click('[data-testid="sc-reel"]'); await pg.wait_for_function(f"(i)=>{P}.id!==i", arg=pid, timeout=90000); await pg.wait_for_timeout(1500); r = await E(f"()=>{{const p={P};return [p.width,p.height,p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='media').length,p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='media'&&!c.muted&&(c.volume??1)>0).length]}}"); chk(f"{tag}: the reel is a tall project with both videos", r[1] > r[0] and r[2] >= 4, r)
    await E("()=>window.__studio.player?.seek?.(9)"); await pg.wait_for_timeout(1500); await shot("reel")
    # the layouts
    LAY = os.environ.get("LAY", "talk,laptop,words,wall,outfit").split(",")
    for id_, kind in (("talk", None), ("laptop", "dv-laptop"), ("words", None), ("wall", "fs-wall"), ("outfit", "fs-outfit")):
        if id_ not in LAY: continue
        await fresh(3 if id_ == "talk" else 0); await open_("templates", "templates"); await pg.wait_for_selector('[data-testid="lay-reel"]');
        if id_ == "talk": await pg.wait_for_timeout(500); await shot("layouts"); chk(f"{tag}: six layouts, the panel fits", await pg.locator(".lay380 button").count() == 6 and not await E(SIDE), await E(SIDE))
        before = await E(f"()=>JSON.stringify({P}.tracks).length"); await pg.click(f'[data-testid="lay-{id_}"]'); ok = True
        try: await pg.wait_for_function(f"(b)=>JSON.stringify({P}.tracks).length!==b&&!document.querySelector('.lay380 button:disabled')", arg=before, timeout=240000)
        except Exception: ok = False
        inf = await E(f"()=>{P}.tracks.map(t=>t.kind+':'+t.clips.map(c=>(c.motion?.id||c.motion?.tpl||c.type)+'@'+c.start.toFixed(1)+'+'+c.dur.toFixed(1)).join(','))"); chk(f"{tag}: layout «{id_}»", ok and (not kind or kind in json.dumps(await E(f"()=>{P}.tracks"))), [inf, await E("()=>document.querySelector('.toasts')?.innerText")])
        await E("(t)=>window.__studio.player?.seek?.(t)", {"wall": 14 + 1.4, "outfit": 14 + 2.6}.get(id_, 5)); await pg.wait_for_timeout(3600); await shot("lay-" + id_); chk(f"{tag}: «{id_}» isn't taken for black bars", not await E("()=>/black bars|أشرطة سوداء/.test(document.querySelector('.player,.stage')?.parentElement.innerText||'')"))
        await E("()=>window.__studio.actions.undo()"); chk(f"{tag}: one undo takes «{id_}» back", await E(f"()=>{P}.tracks.flatMap(t=>t.clips).length") == 1, await E(f"()=>{P}.tracks.flatMap(t=>t.clips).length"))
    # words to the agents: read, not run
    Q = [("turn this into a cinematic film with different places", "scenes"), ("make a before and after reel", "reel"), ("put the video on a laptop", "laptop"), ('show the video inside the word "SAUDI"', "words"), ("make a wall of poses", "wall"), ("change the outfit every beat like an outfit of the day video", "outfit"), ("the speaker with b-roll", "talk")] if lang == "en" else \
        [("حوّل المقطع إلى مشاهد سينمائية في أماكن مختلفة", "scenes"), ("اصنع ريل قبل وبعد", "reel"), ("اعرض الفيديو على شاشة لابتوب", "laptop"), ("ضع الفيديو داخل كلمة «الرياض»", "words"), ("اصنع جدار وضعيات", "wall"), ("ملابس مع كل نبضة", "outfit"), ("المتحدث مع صور", "talk")]
    names = json.load(open(f"{ROOT}/studio/apps/web/src/locales/{lang}.json"))
    if await E("()=>!!window.__studio.mate?.understandAll"):
        for q, k in Q: r = await E("(q)=>window.__studio.mate.understandAll(q).cards.map(c=>c.title)", q); chk(f"{tag}: “{q}”", r == [names["mate"]["scenes380"] if k == "scenes" else names["lay380"][k]], r)
    else: chk(f"{tag}: the agents can be read", False)
    chk(f"{tag}: no page errors", not errs, errs); await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"])
        if "en" in ONLY: await studio(b, "en", 1440, 900)
        if "ar" in ONLY: await studio(b, "ar", 390, 844)
        await b.close()
try:
    if "server" in ONLY: server()
    if {"en", "ar"} & set(ONLY): asyncio.run(main())
except Exception as e:
    import traceback; traceback.print_exc(); fails.append(str(e)[:200])
finally:
    srv.terminate(); mock.terminate()
print("v389:", "all passed" if not fails else "FAILED — " + " | ".join(fails)); raise SystemExit(1 if fails else 0)
