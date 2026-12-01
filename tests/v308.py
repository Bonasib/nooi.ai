# v308: a "top 3" listicle from one sentence — a list of quoted titles stays one step and puts one title on each clip, a countdown
# puts 3 · 2 · 1 at the top of the clips, and "عنواناً: «…»" is read as the quoted words (it came out as «اً: «…»).
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8808; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v308-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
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
TX = "()=>{const p=" + P + ";return p.tracks.flatMap((t,ti)=>t.kind==='text'?t.clips.map(c=>({ti,n:c.text,s:+c.start.toFixed(2),d:+c.dur.toFixed(2),y:c.transform.y})):[])}"
async def apply(pg):
    await pg.evaluate("()=>{const b=document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]');b&&b.click()}"); await pg.wait_for_timeout(1200)
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c0.webm", f"{M}/c1.webm", f"{M}/c2.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.duration>1).length>=3", timeout=60000)
    await E("()=>window.__studio.ui.set({panelOpen:false})")
    cards, missed = await ask(pg, "أضف كل المقاطع، اجعل كل مقطع ثانيتين" if lang == "ar" else "add all the clips, make each clip 2 seconds")
    await apply(pg)
    if lang == "ar": q = "اكتب على كل مقطع عنواناً: «المكان الأول»، «المكان الثاني»، «المكان الثالث» ثم أضف عداً تنازلياً 3 2 1"
    else: q = "write a title on each clip: “First place”, “Second place” and “Third place”, then add a countdown 3 2 1"
    cards, missed = await ask(pg, q)
    first = "المكان الأول" if lang == "ar" else "First place"
    chk(f"[{lang} {w}] the list of quoted titles is one step and the countdown another — nothing unread", len(cards) == 2 and first in cards[0] and not missed and "اً:" not in cards[0], {"cards": cards, "missed": missed})
    await apply(pg)
    tx = await E(TX); titles = sorted([c for c in tx if not c["n"].isdigit()], key=lambda c: c["s"]); nums = sorted([c for c in tx if c["n"].isdigit()], key=lambda c: c["s"])
    chk(f"[{lang} {w}] one title per clip, each lasting its clip", [c["n"] for c in titles] == ([first, "المكان الثاني", "المكان الثالث"] if lang == "ar" else [first, "Second place", "Third place"]) and [c["s"] for c in titles] == [0, 2, 4] and all(c["d"] == 2 for c in titles), titles)
    chk(f"[{lang} {w}] the countdown 3 · 2 · 1 at the top of the clips, on its own track", [c["n"] for c in nums] == ["3", "2", "1"] and [c["s"] for c in nums] == [0, 2, 4] and all(c["y"] < -0.1 for c in nums) and len({c["ti"] for c in nums} & {c["ti"] for c in titles}) == 0, nums)
    # "عنواناً: «…»" alone → the quoted words; one quote "on each clip" → the same text on all three
    cards, _ = await ask(pg, "أضف عنواناً: «عرض خاص»" if lang == "ar" else "add a title: “Special offer”")
    want = "عرض خاص" if lang == "ar" else "Special offer"
    chk(f"[{lang} {w}] a single quoted title reads as its words", len(cards) == 1 and want in cards[0] and "اً" not in cards[0].replace("أضف العنوان", ""), cards)
    cards, _ = await ask(pg, "اكتب «خصم ٥٠٪» على كل المقاطع" if lang == "ar" else "write “50% off” on every clip")
    await apply(pg)
    same = [c for c in await E(TX) if ("50" in c["n"] or "٥٠" in c["n"])]
    chk(f"[{lang} {w}] one quoted text on every clip goes on all three", len(same) == 3 and sorted(c["s"] for c in same) == [0, 2, 4], same)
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
