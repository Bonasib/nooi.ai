# v305: the agents' box builds a short from one sentence — "vertical, add all the clips, each clip 2 seconds, add the music, title …"
# — the library's clips go on the timeline in order, each lasts the asked seconds one after another, the library's music goes under
# the video from 0 and ends with the pictures (fading out), and a step the agents can't read is said, never dropped in silence.
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8805; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v305-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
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
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c0.webm", f"{M}/c1.webm", f"{M}/c2.webm", f"{M}/song.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.duration>1).length>=4", timeout=60000)
    await E("()=>window.__studio.ui.set({panelOpen:false})")
    if lang == "ar": q = "اجعل الفيديو عمودي لتيك توك، أضف كل المقاطع إلى الخط الزمني، اجعل كل مقطع ثانيتين، أضف الموسيقى، اجعل المقاطع تظهر بحركة تقريب بطيئة، أضف صوت ووش عند كل قطع، اجعله يرقص كالروبوت، ثم أضف عنوان «أفضل 3 أماكن»"
    else: q = "make it vertical for tiktok, add all the clips to the timeline, make each clip 2 seconds, add the music, a slow zoom in on the clips, add a whoosh on every cut, make it dance like a robot, then add a title “Top 3 places”"
    cards, missed = await ask(pg, q)
    chk(f"[{lang} {w}] one sentence → seven steps in order (format, clips, each 2 s, music, slow zoom, whoosh, title) — no speed or transition read from 'slow zoom'", len(cards) == 7 and ("9:16" in cards[0]) and ("2" in cards[2]) and not any(("0.5" in c) or ("×" in c) for c in cards), cards)
    chk(f"[{lang} {w}] the step it couldn't read is said, not dropped", ("روبوت" if lang == "ar" else "robot") in missed, missed)
    await pg.click('[data-testid="mate-all"]'); await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return c.length&&c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(500)
    cl = await E(CL); p = await E("()=>({w:" + P + ".width,h:" + P + ".height})")
    vid = sorted([c for c in cl if c["k"] == "video" and c["ty"] == "media"], key=lambda c: c["s"])
    chk(f"[{lang} {w}] vertical", p["h"] > p["w"], p)
    chk(f"[{lang} {w}] the three clips in the order they were added, 2 s each, one after another", [c["n"] for c in vid] == ["c0", "c1", "c2"] and [c["s"] for c in vid] == [0, 2, 4] and all(c["d"] == 2 for c in vid), vid)
    mus = [c for c in cl if c["k"] == "audio" and c["s"] == 0]
    chk(f"[{lang} {w}] the library's music under the video from 0, ending with the pictures and fading out", len(mus) == 1 and mus[0]["s"] == 0 and mus[0]["d"] == 6 and mus[0]["fo"] > 0, mus)
    chk(f"[{lang} {w}] (v307) the slow zoom on every clip, not on the music, and the card says so", all("scale" in c["kf"] for c in vid) and not any(c["kf"] for c in cl if c["k"] == "audio") and any(("every clip" in c) or ("كل المقاطع" in c) for c in cards), {"vid": vid, "aud": [c for c in cl if c["k"] == "audio"], "cards": cards})
    wh = sorted([c for c in cl if c["k"] == "audio" and c["s"] > 0], key=lambda c: c["s"])
    chk(f"[{lang} {w}] (v306) a whoosh just before each of the two cuts", len(wh) == 2 and 1.5 <= wh[0]["s"] < 2 and 3.5 <= wh[1]["s"] < 4, [c for c in cl if c["k"] == "audio"])
    tx = [c for c in cl if c["ty"] == "text"]
    chk(f"[{lang} {w}] the title", len(tx) == 1 and ("3" in tx[0]["n"]), tx)
    # one undo step per card, and "add all the clips" again adds nothing new
    cards2, _ = await ask(pg, "add all the clips" if lang == "en" else "أضف كل المقاطع")
    await E("()=>[...document.querySelectorAll('.mate button')].find(x=>/Apply|طبّق/.test(x.textContent))?.click()"); await pg.wait_for_timeout(800)
    chk(f"[{lang} {w}] the clips already on the timeline aren't added twice", len([c for c in await E(CL) if c["k"] == "video"]) == 3)
    cards3, missed3 = await ask(pg, "every clip 1.5 s" if lang == "en" else "اجعل اللقطات ٣ ثوان")
    await E("()=>[...document.querySelectorAll('.mate button')].find(x=>/Apply|طبّق/.test(x.textContent))?.click()"); await pg.wait_for_timeout(800)
    vid = sorted([c for c in await E(CL) if c["k"] == "video"], key=lambda c: c["s"]); want = 1.5 if lang == "en" else 3
    chk(f"[{lang} {w}] other wordings of the length ({want} s)", [c["d"] for c in vid] == [want] * 3 and vid[2]["s"] == want * 2 and not missed3, {"vid": vid, "cards": cards3, "missed": missed3})
    # with the music picked and the playhead on the second clip, "warm look" warms that clip, not the music
    await E("()=>{const S=window.__studio,p=S.editor.project;const m=p.tracks.find(t=>t.kind==='audio'&&t.clips.length&&t.clips[0].start===0).clips[0];S.editor.select([m.id]);const c1=p.tracks.flatMap(t=>t.clips).find(c=>c.type==='media'&&p.assets[c.asset].name==='c1');S.player.seek(c1.start+c1.dur/2)}")
    await ask(pg, "warm look" if lang == "en" else "لون دافئ")
    await E("()=>[...document.querySelectorAll('.mate button')].find(x=>/Apply|طبّق/.test(x.textContent))?.click()"); await pg.wait_for_timeout(800)
    cl2 = await E(CL); wm = [c["n"] for c in cl2 if c["warm"]]
    chk(f"[{lang} {w}] (v307) a look with the music picked goes on the picture under the playhead", wm == ["c1"], cl2)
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
