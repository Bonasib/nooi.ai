# v316: a "day in my life" vlog from one sentence — small time stamps at the top of each clip, a film look on every clip,
# a camera shutter on every cut (Arabic «صوت كاميرا» too), the music, a subscribe button at the end; a handle by name.
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8816; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v316-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for i, c in enumerate(["red", "blue", "green"]):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={c}:s=640x360:r=30:d=2", "-c:v", "libvpx-vp9", "-b:v", "200k", f"{M}/c{i}.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "aevalsrc=exp(-28*mod(t\\,0.5))*sin(2*PI*70*t):d=12:s=48000", "-c:a", "libopus", f"{M}/song.webm"], check=True, stdin=subprocess.DEVNULL)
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
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c0.webm", f"{M}/c1.webm", f"{M}/c2.webm", f"{M}/song.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).length>=4", timeout=60000)
    await E("()=>window.__studio.ui.set({panelOpen:false})")
    if lang == "ar": q = 'روتيني اليومي: عمودي، أضف كل المقاطع، وقت على كل مقطع "7:00 صباحاً"، "1:00 ظهراً"، "9:00 مساءً"، لون سينمائي على كل المقاطع، صوت كاميرا عند كل قطع، أضف الموسيقى، وزر اشتراك في النهاية'
    else: q = 'day in my life vlog: vertical, add all the clips, a time stamp on each clip "7:00 AM", "1:00 PM", "9:00 PM", a film look on every clip, a camera shutter sound on every cut, add the music, subscribe button at the end'
    cards, missed = await ask(pg, q)
    j = " | ".join(cards)
    chk(f"[{lang} {w}] read: tags, look, shutter, music, subscribe — nothing unread, no whoosh", not missed and len(cards) == 7 and ("Subscribe" in j or "الاشتراك" in j) and ("shutter" in j.lower() or "غالق" in j) and "ووش" not in j and "whoosh" not in j.lower(), {"cards": cards, "missed": missed})
    await E("()=>document.querySelector('[data-testid=mate-all]').click()"); await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return !c.length||c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(4000)
    v = await E("()=>{const p=" + P + ";const t=p.tracks.filter(t=>t.kind==='video').slice(-1)[0];return t.clips.map(c=>({s:+c.start.toFixed(2),d:+c.dur.toFixed(2),look:!!(c.color&&(c.color.saturation!==undefined)&&JSON.stringify(c.color)!==JSON.stringify(window.__studio.core?.color0?.()||{}))}))}")
    end = max(c["s"] + c["d"] for c in v)
    fm = await E("()=>[" + P + ".width," + P + ".height]")
    chk(f"[{lang} {w}] vertical, three clips", len(v) == 3 and fm[0] * 16 == fm[1] * 9, {"v": v, "fm": fm})
    col = await E("()=>{const p=" + P + ";const t=p.tracks.filter(t=>t.kind==='video').slice(-1)[0];return t.clips.map(c=>c.color||null)}")
    chk(f"[{lang} {w}] the film look on every clip", len(col) == 3 and all(c and c == col[0] for c in col) and any(v_ not in (0, 1, None) for v_ in col[0].values() if isinstance(v_, (int, float))), col)
    tx = await E("()=>{const p=" + P + ";return p.tracks.flatMap(t=>t.kind==='text'?t.clips.map(c=>({n:c.text,s:+c.start.toFixed(2),e:+(c.start+c.dur).toFixed(2),y:c.transform.y,z:c.style&&c.style.size,m:c.motion?c.motion.tpl:null})):[])}")
    tags = sorted([x for x in tx if not x["m"]], key=lambda x: x["s"])
    chk(f"[{lang} {w}] a small time stamp at the top of each clip", len(tags) == 3 and [x["s"] for x in tags] == [c["s"] for c in v] and all(x["y"] < -0.3 and x["z"] <= 0.06 for x in tags) and ("7:00" in tags[0]["n"]), tags)
    sub = [x for x in tx if x["m"] == "so-subscribe"]
    chk(f"[{lang} {w}] the subscribe button ends with the video", len(sub) == 1 and abs(sub[0]["e"] - end) < 0.06 and sub[0]["s"] >= 0, sub)
    au = await E("()=>{const p=" + P + ";return p.tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips).map(c=>({n:p.assets[c.asset]?.name,s:+c.start.toFixed(2),e:+(c.start+c.dur).toFixed(2)}))}")
    sh = sorted([a for a in au if "shutter" in (a["n"] or "").lower() or "غالق" in (a["n"] or "")], key=lambda a: a["s"])
    mus = [a for a in au if (a["n"] or "") == "song"]
    cuts = [c["s"] for c in v[1:]]
    chk(f"[{lang} {w}] a camera shutter on each cut; the music ends with the pictures", len(sh) == 2 and all(abs(a["s"] - c) < 0.06 for a, c in zip(sh, cuts)) and len(mus) == 1 and abs(mus[0]["e"] - end) < 0.06, au)
    # a handle by name at the start, and «اكتب ... على كل مقطع» stays big titles
    await E("()=>window.__studio.editor.select([])")
    cards2, missed2 = await ask(pg, 'my handle "@nooi.ai" at the start' if lang == "en" else 'اسم الحساب "@nooi.ai" في البداية')
    await E("()=>(document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]')).click()"); await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return !c.length||c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(1500)
    hd = await E("()=>{const p=" + P + ";return p.tracks.flatMap(t=>t.clips).filter(c=>c.motion&&c.motion.tpl==='so-handle').map(c=>({s:c.start,h:c.motion.props.handle}))}")
    chk(f"[{lang} {w}] a handle by name, at the start, with its words", not missed2 and len(hd) == 1 and hd[0]["s"] == 0 and hd[0]["h"] == "@nooi.ai", {"cards": cards2, "missed": missed2, "hd": hd})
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
