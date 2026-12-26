# v312: a photo slideshow from one sentence — "a slideshow of my photos" puts the library's pictures on the timeline, «كل صورة ثانية ونصف»
# is 1.5 s each, "every photo / كل الصور" reaches all of them, and «انتقال تلاشي» / "crossfade" is the cross dissolve.
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8812; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v312-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for i, (c, sz) in enumerate([("0xff3020", "1600x1067"), ("0x2060ff", "1067x1600"), ("0x20c040", "1600x1067"), ("0xc040b0", "1200x1200")]):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={c}:s={sz}", "-frames:v", "1", f"{M}/p{i}.jpg"], check=True, stdin=subprocess.DEVNULL)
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
    await pg.evaluate("()=>{const b=document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]');b&&b.click()}"); await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return !c.length||c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(1200)
MC = "()=>{const p=" + P + ";const v=p.tracks.filter(t=>t.kind==='video').slice(-1)[0];return v.clips.map(c=>({s:+c.start.toFixed(3),d:+c.dur.toFixed(3),sc:(c.keyframes.scale||[]).length,n:p.assets[c.asset]?.name}))}"
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/p0.jpg", f"{M}/p1.jpg", f"{M}/p2.jpg", f"{M}/p3.jpg", f"{M}/song.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).length>=5", timeout=60000)
    await E("()=>window.__studio.ui.set({panelOpen:false})")
    if lang == "ar": q = "اصنع عرض صور عمودي من صوري: كل صورة ثانية ونصف، تقريب بطيء على كل الصور، انتقال تلاشي بين الصور، أضف الموسيقى، وعنوان «ذكرياتنا» في البداية"
    else: q = "make a vertical slideshow of my photos: each photo one and a half seconds, a slow zoom in on every photo, crossfade between the photos, add the music, and the title “Our memories” at the start"
    cards, missed = await ask(pg, q)
    j = " | ".join(cards)
    chk(f"[{lang} {w}] every part is read — the photos added, 1.5 s each, the dissolve, nothing unread", not missed and len(cards) >= 7 and ("1.5" in j) and ("تلاشي متداخل" in j or "Cross dissolve" in j), {"cards": cards, "missed": missed})
    await apply(pg); await pg.wait_for_timeout(800)
    v = await E(MC)
    chk(f"[{lang} {w}] the four photos are on the timeline, 1.5 s each, one after another", len(v) == 4 and all(abs(c["d"] - 1.5) < 0.01 for c in v) and [c["s"] for c in v] == [0, 1.5, 3, 4.5], v)
    chk(f"[{lang} {w}] the slow zoom is on every photo", all(c["sc"] >= 2 for c in v), v)
    tr = await E("()=>" + P + ".transitions.map(x=>x.kind||x.type||x.id)")
    chk(f"[{lang} {w}] a cross dissolve on each of the 3 cuts", len(tr) == 3 and all("fade" in str(x) for x in tr), tr)
    fm = await E("()=>[" + P + ".width," + P + ".height]")
    chk(f"[{lang} {w}] vertical 9:16", fm[0] * 16 == fm[1] * 9, fm)
    tx = await E("()=>" + P + ".tracks.flatMap(t=>t.kind==='text'?t.clips.map(c=>c.text):[])")
    chk(f"[{lang} {w}] the title is there", any(("ذكرياتنا" in x) or ("Our memories" in x) for x in tx), tx)
    mu = await E("()=>{const p=" + P + ";return p.tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips).map(c=>+(c.start+c.dur).toFixed(2))}")
    chk(f"[{lang} {w}] the music ends with the pictures", mu == [6], mu)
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
