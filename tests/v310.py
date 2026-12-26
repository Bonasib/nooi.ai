# v310: a "top 3" listicle from one sentence — a list of quoted titles stays one step and puts one title on each clip, a countdown
# puts 3 · 2 · 1 at the top of the clips, and "عنواناً: «…»" is read as the quoted words (it came out as «اً: «…»).
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8810; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v310-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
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
    await pg.evaluate("()=>{const b=document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]');b&&b.click()}"); await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return !c.length||c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(1200)
MC = "()=>{const p=" + P + ";const v=p.tracks.filter(t=>t.kind==='video').slice(-1)[0];return v.clips.map(c=>({s:+c.start.toFixed(3),d:+c.dur.toFixed(3),sp:c.speed,x:(c.keyframes.x||[]).length,sc:(c.keyframes.scale||[]).length}))}"
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c0.webm", f"{M}/c1.webm", f"{M}/c2.webm", f"{M}/song.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.duration>1).length>=4", timeout=60000)
    await E("()=>window.__studio.ui.set({panelOpen:false})")
    await ask(pg, "أضف كل المقاطع، اجعل كل مقطع ثانيتين، أضف الموسيقى" if lang == "ar" else "add all the clips, make each clip 2 seconds, add the music"); await apply(pg)
    if lang == "ar": q = "اجعله فيديو فيلوسيتي: منحنى سرعة على كل المقاطع، ثم ضربة تقريب على كل إيقاع، ثم زد الباص في الموسيقى"
    else: q = "make it a velocity edit: speed ramp on every clip, flash transitions between the clips, camera shake on every beat, and a bass boost on the music"
    cards, missed = await ask(pg, q)
    j = " | ".join(cards)
    want = 3 if lang == "ar" else 4
    chk(f"[{lang} {w}] the sentence reads as a ramp, beat moves and the bass — no flat speed, no music panel, nothing unread",
        len(cards) == want and ("منحنى سرعة" in j or "Speed ramp" in j) and "2×" not in j and not missed and ("الباص" in j or "Bass boost" in j) and ("كل إيقاع" in j or "every beat" in j), {"cards": cards, "missed": missed})
    before = await E(MC); await apply(pg); after = await E(MC)
    sp = sorted({c["sp"] for c in after})
    chk(f"[{lang} {w}] every clip is ramped: cut into parts at changing speeds", len(after) > 3 * 8 and min(sp) < 0.5 and max(sp) > 1.5, {"before": len(before), "after": len(after), "speeds": sp[:4] + sp[-3:]})
    key = "sc" if lang == "ar" else "x"
    moved = sum(1 for c in after if c[key] >= 3)
    chk(f"[{lang} {w}] a {'zoom punch' if lang == 'ar' else 'shake'} lands on the beats inside the pictures", moved >= 3, after[:6])
    bt = await E("()=>" + P + ".beats.length")
    chk(f"[{lang} {w}] the beats were found in the music and put on the ruler", bt >= 8, bt)
    if lang == "ar":
        pk = await E("()=>{const p=" + P + ";const v=p.tracks.filter(t=>t.kind==='video').slice(-1)[0];const c=v.clips.find(c=>(c.keyframes.scale||[]).length>=3);const k=c.keyframes.scale;const b=p.beats.find(b=>b>=c.start+0.03&&b<=c.start+c.dur-0.12);const loc=b-c.start;const at=k.find(x=>Math.abs(x.t-loc)<0.002);const top=k.find(x=>Math.abs(x.t-loc-0.06)<0.002);return at&&top?top.v/at.v:null}")
        chk(f"[{lang} {w}] the punch jumps 12 % bigger right on the beat", pk is not None and abs(pk - 1.12) < 0.01, pk)
    eq = await E("()=>{const p=" + P + ";return p.tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips).filter(c=>p.assets[c.asset]?.kind==='audio').map(c=>c.afx&&c.afx.eq[0])}")
    chk(f"[{lang} {w}] the music's bass is raised 6 dB", eq and all(x == 6 for x in eq), eq)
    if lang == "en":
        tr = await E("()=>" + P + ".transitions.map(x=>x.kind||x.type||x.id)")
        chk(f"[{lang} {w}] flash transitions between the clips", len(tr) >= 2, tr)
    # cut to the beat is its own command (and "قص" here isn't a split at the playhead)
    cards, missed = await ask(pg, "قص المقاطع على الإيقاع" if lang == "ar" else "cut the clips to the beat")
    chk(f"[{lang} {w}] 'cut the clips to the beat' is one step — not a split", len(cards) == 1 and ("الإيقاع" in cards[0] or "beat" in cards[0]) and not missed, cards)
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
