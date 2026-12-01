# v311: a speed ramp keeps the other tracks with their pictures — a title made for a clip lasts all its ramped parts, the music
# runs to the new end, a whoosh stays on its moment — and "bass boost" touches the music, not the whooshes.
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8811; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v311-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for i, c in enumerate(["0xff3020", "0x2060ff", "0x20c040"]):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={c}:s=640x360:rate=30:duration=8", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "500k", f"{M}/c{i}.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "aevalsrc=exp(-28*mod(t\\,0.5))*sin(2*PI*70*t):d=20:s=48000", "-c:a", "libopus", f"{M}/song.webm"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
CL = "()=>{const p=" + P + ";return p.tracks.flatMap(t=>t.clips.map(c=>({k:t.kind,ty:c.type,n:c.type==='media'?p.assets[c.asset].name:c.text,s:+c.start.toFixed(2),d:+c.dur.toFixed(2),fo:c.fadeOut||0,kf:Object.keys(c.keyframes||{}).join('/'),warm:!!(c.color&&c.color.temperature>0)})))}"
async def ask(pg, text):
    E = pg.evaluate
    if not await E("()=>!!document.querySelector('.mate textarea')"): await E("()=>document.querySelector('[data-testid=mate-fab]').click()")
    await pg.wait_for_selector('.mate textarea', timeout=10000); await pg.fill('.mate textarea', text); await pg.click('[data-testid="mate-go"]')
    await pg.wait_for_function("!document.querySelector('[data-testid=mate-thinking]')", timeout=30000); await pg.wait_for_timeout(300)
    cards = await E("()=>[...document.querySelectorAll('.mate .mcard span')].map(x=>x.textContent)")
    missed = await E("()=>document.querySelector('[data-testid=mate-missed]')?.textContent||''")
    return cards, missed
TX = "()=>{const p=" + P + ";return p.tracks.flatMap((t,ti)=>t.kind==='text'?t.clips.map(c=>({ti,n:c.text,s:+c.start.toFixed(2),d:+c.dur.toFixed(2),y:c.transform.y})):[])}"
async def apply(pg):
    await pg.evaluate("()=>{const b=document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]');b&&b.click()}"); await pg.wait_for_timeout(1200)
LAY = "()=>{const p=" + P + ";const v=p.tracks.filter(t=>t.kind==='video').slice(-1)[0];const tx=p.tracks.flatMap(t=>t.kind==='text'?t.clips:[]);const au=p.tracks.flatMap(t=>t.kind==='audio'?t.clips.map(c=>({n:p.assets[c.asset].name,s:c.start,e:c.start+c.dur,eq:c.afx?c.afx.eq[0]:0})):[]);return {v:v.clips.map(c=>({id:c.id,s:c.start,e:c.start+c.dur,a:c.asset})),tx:tx.map(c=>({n:c.text,s:c.start,e:c.start+c.dur})),au}}"
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c0.webm", f"{M}/c1.webm", f"{M}/c2.webm", f"{M}/song.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.duration>1).length>=4", timeout=60000)
    await E("()=>window.__studio.ui.set({panelOpen:false})")
    for q in (["أضف كل المقاطع، اجعل كل مقطع ثانيتين، أضف الموسيقى", "اكتب على كل مقطع عنواناً: «الأول»، «الثاني»، «الثالث»", "أضف صوت ووش عند كل قطع"] if lang == "ar" else
              ["add all the clips, make each clip 2 seconds, add the music", "write a title on each clip: “One”, “Two” and “Three”", "add a whoosh on every cut"]):
        await ask(pg, q); await apply(pg)
    L0 = await E(LAY)
    cards, missed = await ask(pg, "منحنى سرعة على كل المقاطع ثم زد الباص" if lang == "ar" else "speed ramp on every clip, then a bass boost"); await apply(pg); await pg.wait_for_timeout(500)
    L = await E(LAY)
    # the clips' spans after the ramp, by their source file
    spans = []
    for a in [c["a"] for c in L0["v"]]:
        ps = [c for c in L["v"] if c["a"] == a]; spans.append((min(c["s"] for c in ps), max(c["e"] for c in ps)))
    tx = sorted(L["tx"], key=lambda c: c["s"])
    chk(f"[{lang} {w}] the ramp made the video longer", spans[-1][1] > L0["v"][-1]["e"] + 1, {"before": L0["v"][-1]["e"], "after": spans[-1][1]})
    chk(f"[{lang} {w}] each title still lasts exactly its clip (all its ramped parts)", len(tx) == 3 and all(abs(tx[i]["s"] - spans[i][0]) < 0.01 and abs(tx[i]["e"] - spans[i][1]) < 0.01 for i in range(3)), {"tx": tx, "spans": spans})
    mu = [a for a in L["au"] if a["e"] - a["s"] >= 3]
    chk(f"[{lang} {w}] the music runs to the new end of the video", len(mu) == 1 and abs(mu[0]["e"] - spans[-1][1]) < 0.05, {"mu": mu, "end": spans[-1][1]})
    wh = sorted([a for a in L["au"] if a["e"] - a["s"] < 3], key=lambda a: a["s"])
    cuts = [s for s, _ in spans[1:]]
    chk(f"[{lang} {w}] each whoosh stays on its moment — just before its cut", len(wh) == 2 and all(spans[i][0] < wh[i]["s"] < cuts[i] for i in range(2)), {"wh": wh, "cuts": cuts})
    chk(f"[{lang} {w}] the bass is raised on the music only, not the whooshes", mu and mu[0]["eq"] == 6 and all(a["eq"] == 0 for a in wh), L["au"])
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
