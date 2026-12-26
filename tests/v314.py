# v314: a tutorial / how-to short from one sentence — "Step 1/2/3" on their clips, a ding on every cut (not a whoosh, not "sound on"),
# a progress bar with a mark at every cut, and a closing card "Follow for more".
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8814; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v314-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for i, c in enumerate(["red", "blue", "green"]):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={c}:s=640x360:r=30:d=2", "-c:v", "libvpx-vp9", "-b:v", "200k", f"{M}/c{i}.webm"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
async def ask(pg, text):
    E = pg.evaluate
    if not await E("()=>!!document.querySelector('.mate textarea')"): await E("()=>document.querySelector('[data-testid=mate-fab]').click()")
    await pg.wait_for_selector('.mate textarea', timeout=10000); await pg.fill('.mate textarea', text); await pg.click('[data-testid="mate-go"]')
    await pg.wait_for_function("!document.querySelector('[data-testid=mate-thinking]')", timeout=30000); await pg.wait_for_timeout(300)
    cards = await E("()=>[...document.querySelectorAll('.mate .mcard span')].map(x=>x.textContent)")
    missed = await E("()=>document.querySelector('[data-testid=mate-missed]')?.textContent||''")
    return cards, missed
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c0.webm", f"{M}/c1.webm", f"{M}/c2.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).length>=3", timeout=60000)
    await E("()=>window.__studio.ui.set({panelOpen:false})")
    cards, missed = await ask(pg, "اجعله عمودي وأضف كل المقاطع إلى الخط الزمني" if lang == "ar" else "vertical, add all the clips to the timeline")
    await E("()=>{const b=document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]');b&&b.click()}"); await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return !c.length||c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(1500)
    await E("()=>window.__studio.player.seek(0.5)")
    if lang == "ar": q = 'شرح بالخطوات: رقّم كل خطوة على مقطعها "الخطوة 1"، "الخطوة 2"، "الخطوة 3"، أسرع كل المقاطع 2x، أضف صوت رنين عند كل قطع، شريط تقدم في الأسفل، واختم بـ "تابعني للمزيد"'
    else: q = 'tutorial format: number each step on its clip "Step 1", "Step 2", "Step 3", speed up every clip 2x, add a ding sound on every cut, progress bar at the bottom, end with "Follow for more"'
    cards, missed = await ask(pg, q)
    j = " | ".join(cards)
    chk(f"[{lang} {w}] read: steps on their clips, 2x, a ding on every cut, a progress bar, a closing card — no 'sound on', no whoosh, nothing unread",
        not missed and len(cards) == 5 and ("رنين" in j or "Ding" in j) and ("تابعني" in j or "Follow for more" in j) and ("شريط تقدّم" in j or "Progress bar" in j)
        and not any(("ووش" in c) or ("Whoosh" in c) or ("صوت المقطع" in c) or ("Unmute" in c) or ("Sound on" in c) for c in cards), {"cards": cards, "missed": missed})
    await E("()=>document.querySelector('[data-testid=mate-all]').click()"); await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return !c.length||c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(3000)
    v = await E("()=>{const p=" + P + ";const t=p.tracks.filter(t=>t.kind==='video').slice(-1)[0];return t.clips.map(c=>({s:+c.start.toFixed(2),d:+c.dur.toFixed(2)}))}")
    end = max(c["s"] + c["d"] for c in v); cuts = sorted(c["s"] for c in v if c["s"] > 0.05)
    chk(f"[{lang} {w}] every clip 2x: three clips of 1 s", len(v) == 3 and abs(end - 3) < 0.06, v)
    tx = await E("()=>{const p=" + P + ";return p.tracks.flatMap(t=>t.kind==='text'?t.clips.map(c=>({n:c.text,s:+c.start.toFixed(2),e:+(c.start+c.dur).toFixed(2),y:c.transform.y,m:c.motion?c.motion.tpl:null,pr:c.motion?c.motion.props:null})):[])}")
    steps = sorted([x for x in tx if not x["m"] and ("1" in x["n"] or "2" in x["n"] or "3" in x["n"])], key=lambda x: x["s"])
    chk(f"[{lang} {w}] each step on its own clip", len(steps) == 3 and [x["s"] for x in steps] == [c["s"] for c in v] and all(abs(x["e"] - (c["s"] + c["d"])) < 0.06 for x, c in zip(steps, v)), steps)
    bar = [x for x in tx if x["m"] == "tm-bar"]
    chk(f"[{lang} {w}] a progress bar the length of the video, at the bottom, a mark at each cut", len(bar) == 1 and bar[0]["s"] == 0 and abs(bar[0]["e"] - end) < 0.06 and bar[0]["pr"]["top"] is False and [round(float(m)) for m in str(bar[0]["pr"]["marks"]).split(",")] == [33, 67], bar)
    endc = [x for x in tx if not x["m"] and ("Follow" in x["n"] or "تابعني" in x["n"])]
    chk(f"[{lang} {w}] the closing card over the last moments", len(endc) == 1 and abs(endc[0]["e"] - end) < 0.06 and endc[0]["s"] >= 2 - 0.01 and abs(endc[0]["y"] - steps[-1]["y"]) > 0.15, {"end": endc, "step3": steps[-1:]})
    au = await E("()=>{const p=" + P + ";return p.tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips).map(c=>({n:p.assets[c.asset]?.name,s:+c.start.toFixed(2)}))}")
    chk(f"[{lang} {w}] a ding on each of the 2 cuts, right on the cut", len(au) == 2 and all("ding" in (a["n"] or "").lower() or "رنين" in (a["n"] or "") for a in au) and sorted(a["s"] for a in au) == [round(c, 2) for c in cuts], {"au": au, "cuts": cuts})
    mu = await E("()=>" + P + ".tracks.flatMap(t=>t.clips).filter(c=>c.muted===false&&false).length")
    ov = await E("()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
    chk(f"[{lang} {w}] nothing sticks out of the page", ov["sw"] <= ov["cw"] + 1, ov)
    chk(f"[{lang} {w}] no page errors", not errs, errs)
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); await run(b, 1440, "en"); await run(b, 390, "ar"); await b.close()
try:
    import time; time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("PASS" if not fails else f"FAIL {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
