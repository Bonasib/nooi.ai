# v331: a cinematic edit from one sentence — "real sounds, a drone shot from the sky, zoom shots, orbit shots with transitions, make it
# cinematic": each shot gets its own camera move (drone from the sky first, a pull-back reveal last, zooms and orbits between), the
# cuts get cinematic transitions, the picture the film bars + vignette + teal & orange, and each shot a sound for its move (the AI
# engine's when it can, else nooi's own: wind under the drone, a whoosh into each orbit, a swell into the push-in, a hit on the reveal).
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8838; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v331-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for i, c in enumerate(["0xff3020", "0x2060ff", "0x20c040", "0xe0c020", "0x9040d0"]):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"testsrc2=s=640x360:rate=30:duration=3", "-vf", f"drawbox=c={c}@0.5:t=fill", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "500k", f"{M}/c{i}.webm"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_", "MINIMAX_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
CL = "()=>{const p=" + P + ";return p.tracks.flatMap(t=>t.clips.map(c=>({k:t.kind,ty:c.type,n:c.type==='media'?p.assets[c.asset].name:c.text,s:+c.start.toFixed(2),d:+c.dur.toFixed(2),fx:(c.effects||[]).map(e=>e.type),kf:c.keyframes||{},col:c.color||null,id:c.id})))}"
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300])); pg.on("console", lambda m: print("  console:", m.text[:300]) if m.type in ("warning","error") else None)
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c{i}.webm" for i in range(5)])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.duration>1).length>=5", timeout=60000)
    await E("()=>window.__studio.ui.set({panelOpen:false})")
    q = ("أضف كل المقاطع، اجعل الاصوات حقيقية مع لقطة درون من السماء ولقطات زوم ولقطات دائرية مع تنقلات، اصنع حاجة سنمائية" if lang == "ar"
         else "add all the clips, make the sounds real with a drone shot from the sky, zoom shots and orbit shots with transitions, make it cinematic")
    if not await E("()=>!!document.querySelector('.mate textarea')"): await E("()=>document.querySelector('[data-testid=mate-fab]').click()")
    await pg.wait_for_selector('.mate textarea', timeout=10000); await pg.fill('.mate textarea', q); await pg.click('[data-testid="mate-go"]')
    await pg.wait_for_function("!document.querySelector('[data-testid=mate-thinking]')", timeout=30000); await pg.wait_for_timeout(300)
    cards = await E("()=>[...document.querySelectorAll('.mate .mcard span')].map(x=>x.textContent)")
    missed = await E("()=>document.querySelector('[data-testid=mate-missed]')?.textContent||''")
    chk(f"[{lang} {w}] the sentence is read: clips, the cinematic moves, real sounds — nothing unread", len(cards) >= 3 and not missed.strip() and any(("درون" in c) or ("drone" in c) for c in cards) and any(("حقيقية" in c) or ("Real sounds" in c) for c in cards), {"cards": cards, "missed": missed})
    await pg.click('[data-testid="mate-all"]'); await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return c.length&&c.every(x=>x.classList.contains('done'))})()", timeout=120000); await pg.wait_for_timeout(600)
    cl = await E(CL); vid = sorted([c for c in cl if c["k"] == "video" and c["ty"] == "media"], key=lambda c: c["s"])
    sc = lambda c: [k["v"] for k in c["kf"].get("scale", [])]
    chk(f"[{lang} {w}] five shots on the timeline", len(vid) == 5, vid)
    first, last = vid[0], vid[-1]
    chk(f"[{lang} {w}] the first shot comes down from the sky (big and turned → settles)", len(sc(first)) >= 2 and sc(first)[0] > sc(first)[-1] * 1.3 and "rotation" in first["kf"], first["kf"])
    chk(f"[{lang} {w}] the last shot pulls back to reveal", len(sc(last)) >= 2 and sc(last)[0] > sc(last)[-1] * 1.4, last["kf"])
    mids = vid[1:-1]
    chk(f"[{lang} {w}] the middle shots orbit (slide + turn) and zoom (grow)", any("x" in c["kf"] and "rotation" in c["kf"] for c in mids) and any(len(sc(c)) >= 2 and sc(c)[-1] > sc(c)[0] * 1.2 for c in mids), [c["kf"] for c in mids])
    chk(f"[{lang} {w}] cinema bars, a vignette and a film colour on every shot", all("letterbox" in c["fx"] and "vignette" in c["fx"] and c["col"] and c["col"].get("temperature", 0) > 0 for c in vid), [(c["fx"], c["col"]) for c in vid])
    trs = await E("()=>{const p=" + P + ";return (p.transitions||[]).map(t=>t.type)}")
    chk(f"[{lang} {w}] cinematic transitions on the four cuts, not all the same", len(trs) == 4 and len(set(trs)) >= 3, trs)
    snd = sorted([c for c in cl if c["k"] == "audio"], key=lambda c: c["s"])
    names = [c["n"] for c in snd]
    chk(f"[{lang} {w}] a sound for each shot's move (no AI engine here → nooi's own: wind, whooshes, swell, a hit)", len(snd) == 5 and any("wind" in n for n in names) and any(("braam" in n) or ("impact" in n) for n in names), names)
    wind = [c for c in snd if "wind" in c["n"]][0]
    chk(f"[{lang} {w}] the wind bed lies under the drone shot", abs(wind["s"] - first["s"]) < 0.05 and wind["d"] >= first["d"] - 0.1, (wind, first))
    # the picture really moves: the first frame of the drone shot is turned and bigger than its last
    ov = await E("()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
    chk(f"[{lang} {w}] nothing sticks out of the page", ov["sw"] <= ov["cw"] + 1, ov)
    chk(f"[{lang} {w}] no page errors", not errs, errs)
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); await run(b, 1440, "en") if os.environ.get("ONLY","en")=="en" else None; await run(b, 390, "ar") if os.environ.get("ONLY","ar")=="ar" or not os.environ.get("ONLY") else None; await b.close()
try:
    import time; time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("PASS" if not fails else f"FAIL {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
