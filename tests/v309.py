# v309: clips that move (a slow zoom) still count as leaving black bars — the notice shows and the agents fill them: a blurred
# background ("خلفية ضبابية" — not the fog effect) or the clip enlarged with its move kept (every scale point raised).
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8809; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v309-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for i, c in enumerate(["0xff3020", "0x2060ff", "0x20c040"]):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={c}:s=640x360:rate=30:duration=8", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "500k", f"{M}/c{i}.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=f=220:d=20", "-c:a", "libopus", f"{M}/song.webm"], check=True, stdin=subprocess.DEVNULL)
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
async def apply(pg):
    await pg.evaluate("()=>{const b=document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]');b&&b.click()}"); await pg.wait_for_timeout(1200)
VID = "()=>{const p=" + P + ";const tr=p.tracks.filter(t=>t.kind==='video').slice(-1)[0];return tr.clips.map(c=>({id:c.id,bg:c.fillBg||'',fx:(c.effects||[]).map(e=>e.id).join(','),ks:(c.keyframes.scale||[]).map(k=>k.v),s:c.transform.scale}))}"
async def build(pg, lang):
    E = pg.evaluate
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c0.webm", f"{M}/c1.webm", f"{M}/c2.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.duration>1).length>=3", timeout=60000)
    await E("()=>window.__studio.ui.set({panelOpen:false})")
    # (v319) the agents now fill a vertical frame by themselves; this test needs the bars, so the format is set by hand first
    await E("()=>window.__studio.actions.format('9:16')")
    await ask(pg, "أضف كل المقاطع، اجعل كل مقطع ثانيتين، اجعل المقاطع تظهر بحركة تقريب بطيئة" if lang == "ar" else "add all the clips, make each clip 2 seconds, a slow zoom in on the clips")
    await apply(pg)
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await build(pg, lang)
    v = await E(VID)
    chk(f"[{lang} {w}] three moving clips (slow zoom) in a tall frame", len(v) == 3 and all(len(c["ks"]) >= 2 for c in v), v)
    bars = await E("()=>window.__studio.actions.barClips(window.__studio.editor.project,null).length")
    chk(f"[{lang} {w}] moving clips that leave black bars are found", bars == 3, bars)
    await E("()=>{window.__studio.player.seek(0.5)}"); await pg.wait_for_timeout(800)
    note = await E("()=>!!document.querySelector('.barsnote,[data-testid=bars-note]')||/black bars|أشرطة سوداء/.test(document.querySelector('.stagebox')?.innerText||'')")
    chk(f"[{lang} {w}] the preview says so while paused", note)
    cards, missed = await ask(pg, "ضع خلفية ضبابية بدل الأشرطة السوداء" if lang == "ar" else "add a blurred background instead of the black bars")
    chk(f"[{lang} {w}] one card: blurred background — not the fog effect", len(cards) == 1 and ("ضبابية" in cards[0] or "Blurred" in cards[0]) and not missed, {"cards": cards, "missed": missed})
    await apply(pg); v = await E(VID)
    chk(f"[{lang} {w}] every clip gets the blurred background, no fog, the zoom kept", all(c["bg"] == "blur" and "fog" not in c["fx"] and len(c["ks"]) >= 2 for c in v), v)
    bars = await E("()=>window.__studio.actions.barClips(window.__studio.editor.project,null).length")
    chk(f"[{lang} {w}] no bars left", bars == 0, bars)
    # fill instead (undo the blur): the move kept, the smallest scale covers the frame
    await E("()=>window.__studio.actions.undo()"); await pg.wait_for_timeout(300)
    await ask(pg, "املأ الإطار" if lang == "ar" else "fill the frame"); await apply(pg); v = await E(VID)
    need = 1920 / 1080 * 640 / 360   # 16:9 clip in 9:16 → ×3.16
    chk(f"[{lang} {w}] fill the frame raises every scale point so the smallest covers, the move kept", all(abs(min(c["ks"]) - need) < 0.02 and max(c["ks"]) > min(c["ks"]) + 0.01 and not c["bg"] for c in v), {"v": v, "need": need})
    bars = await E("()=>window.__studio.actions.barClips(window.__studio.editor.project,null).length")
    chk(f"[{lang} {w}] no bars left after filling", bars == 0, bars)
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
