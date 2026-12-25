# v313: a meme / POV short from one sentence — top and bottom texts for the whole video, white with a black outline, a laugh at the end,
# and "freeze the last clip" freezes the last clip (not the one under the playhead).
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8813; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v313-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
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
    await E("()=>{const b=document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]');b&&b.click()}"); await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return c.length&&c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(500)
    await E("()=>window.__studio.player.seek(0.5)")
    if lang == "ar": q = "ميم: نص فوق «لما تخلص المشروع أخيراً» ونص تحت «ثم يطلب العميل تعديلاً واحداً»، نص أبيض بحدود سوداء، أضف صوت ضحكة في النهاية، وثبّت المقطع الأخير"
    else: q = 'meme format: top text "POV: you finally finished the project" and bottom text "then the client says one more change", white text with black outline, add a laugh sound at the end, freeze the last clip'
    cards, missed = await ask(pg, q)
    j = " | ".join(cards)
    chk(f"[{lang} {w}] read: top text, bottom text, a laugh at the end, freeze the last clip — no stray «with black outline» title, nothing unread",
        not missed and len(cards) in (4, 5) and ("ضحكة" in j or "Laugh" in j) and ("المقطع الأخير" in j or "last clip" in j) and not any(c.lower().startswith(("add title", "أضف العنوان")) for c in cards), {"cards": cards, "missed": missed})
    await E("()=>document.querySelector('[data-testid=mate-all]').click()"); await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return c.length&&c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(500)
    v = await E("()=>{const p=" + P + ";const t=p.tracks.filter(t=>t.kind==='video').slice(-1)[0];return t.clips.map(c=>({s:+c.start.toFixed(2),d:+c.dur.toFixed(2),n:p.assets[c.asset]?.name,fr:!!c.freeze||c.speed===0||c.dur>0&&c.type==='media'&&!!c.still}))}")
    end = max(c["s"] + c["d"] for c in v)
    chk(f"[{lang} {w}] the last clip is frozen (the video is 2 s longer, the still is from c2, not c0)", abs(end - 8) < 0.06 and any(c["n"] and "c2" in c["n"] and c["d"] > 1.9 and c["s"] > 3.9 for c in v[3:]) and len(v) >= 4, v)
    tx = await E("()=>{const p=" + P + ";return p.tracks.flatMap(t=>t.kind==='text'?t.clips.map(c=>({n:c.text,s:+c.start.toFixed(2),e:+(c.start+c.dur).toFixed(2),y:c.transform.y,st:c.style.stroke,col:c.style.color})):[])}")
    top = [x for x in tx if x["y"] < -0.3]; bot = [x for x in tx if x["y"] > 0.3]
    chk(f"[{lang} {w}] one text on top and one at the bottom, for the whole video", len(tx) == 2 and len(top) == 1 and len(bot) == 1 and all(x["s"] == 0 and abs(x["e"] - end) < 0.06 for x in tx), tx)
    chk(f"[{lang} {w}] white letters with a black outline", all(x["st"] and x["st"]["color"] == "#000000" and x["st"]["width"] > 0 and x["col"].lower() in ("#ffffff", "#fff") for x in tx), tx)
    au = await E("()=>{const p=" + P + ";return p.tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips).map(c=>({n:p.assets[c.asset]?.name,s:+c.start.toFixed(2),e:+(c.start+c.dur).toFixed(2)}))}")
    chk(f"[{lang} {w}] the laugh ends with the video", len(au) == 1 and abs(au[0]["e"] - end) < 0.06, au)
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
