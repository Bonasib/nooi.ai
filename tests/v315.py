# v315: a product ad from one sentence — a sale badge "50% OFF" on the first clip with an impact sound on it,
# a price tag "$29" on each product, flash cuts, the music, "Shop now" at the end.
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8815; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v315-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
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
    if lang == "ar": q = 'إعلان منتج: اجعله عمودي، أضف كل المقاطع إلى الخط الزمني، انتقال ومضة بين المقاطع، شارة تخفيض "خصم 50%" على المقطع الأول مع صوت ارتطام، بطاقة سعر "29 ريال" على كل منتج، أضف الموسيقى، واختم بـ "تسوق الآن"'
    else: q = 'product ad: vertical, add all the clips to the timeline, flash transition between the clips, a sale badge "50% OFF" on the first clip with an impact sound, price tag "$29" on each product, add the music, call to action "Shop now" at the end'
    cards, missed = await ask(pg, q)
    j = " | ".join(cards)
    chk(f"[{lang} {w}] read: badge, price tags, flash, music, the closing card — nothing unread, no impact at the playhead",
        not missed and len(cards) == 7 and ("شارة تخفيض" in j or "Sale badge" in j) and ("بطاقة سعر" in j or "Price tag" in j) and not any(("عند رأس التشغيل" in c) or ("at the playhead" in c) for c in cards), {"cards": cards, "missed": missed})
    await E("()=>document.querySelector('[data-testid=mate-all]').click()"); await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return !c.length||c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(4000)
    v = await E("()=>{const p=" + P + ";const t=p.tracks.filter(t=>t.kind==='video').slice(-1)[0];return t.clips.map(c=>({s:+c.start.toFixed(2),d:+c.dur.toFixed(2)}))}")
    end = max(c["s"] + c["d"] for c in v)
    fm = await E("()=>[" + P + ".width," + P + ".height]")
    chk(f"[{lang} {w}] vertical, three clips", len(v) == 3 and fm[0] * 16 == fm[1] * 9, {"v": v, "fm": fm})
    tx = await E("()=>{const p=" + P + ";return p.tracks.flatMap(t=>t.kind==='text'?t.clips.map(c=>({n:c.text,s:+c.start.toFixed(2),e:+(c.start+c.dur).toFixed(2),m:c.motion?c.motion.tpl:null,pr:c.motion?c.motion.props:null})):[])}")
    sale = [x for x in tx if x["m"] == "bd-sale"]; price = sorted([x for x in tx if x["m"] == "bd-price"], key=lambda x: x["s"])
    chk(f"[{lang} {w}] the sale badge on the first clip only, 50% big", len(sale) == 1 and sale[0]["s"] == v[0]["s"] and abs(sale[0]["e"] - (v[0]["s"] + v[0]["d"])) < 0.06 and sale[0]["pr"]["big"] == "50%" and sale[0]["pr"]["small"] in ("OFF", "خصم"), sale)
    chk(f"[{lang} {w}] a price tag on each product, lasting its clip", len(price) == 3 and [x["s"] for x in price] == [c["s"] for c in v] and all(x["pr"]["price"] in ("$29", "29 ريال") for x in price) and abs(float(price[0]["pr"].get("ty", 22)) - float(sale[0]["pr"].get("ty", 30))) >= 25, price)
    endc = [x for x in tx if not x["m"] and ("Shop" in x["n"] or "تسوق" in x["n"])]
    chk(f"[{lang} {w}] Shop now at the end", len(endc) == 1 and abs(endc[0]["e"] - end) < 0.06, endc)
    au = await E("()=>{const p=" + P + ";return p.tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips).map(c=>({n:p.assets[c.asset]?.name,s:+c.start.toFixed(2),e:+(c.start+c.dur).toFixed(2)}))}")
    imp = [a for a in au if "impact" in (a["n"] or "").lower() or "ارتطام" in (a["n"] or "")]
    mus = [a for a in au if (a["n"] or "") == "song"]
    chk(f"[{lang} {w}] the impact sound lands with the badge; the music ends with the pictures", len(imp) == 1 and abs(imp[0]["s"] - (v[0]["s"] + 0.1)) < 0.06 and len(mus) == 1 and abs(mus[0]["e"] - end) < 0.06, au)
    tr = await E("()=>" + P + ".transitions.map(x=>x.kind||x.type||x.id)")
    chk(f"[{lang} {w}] a flash on both cuts", len(tr) == 2 and all("flash" in str(x) for x in tr), tr)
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
