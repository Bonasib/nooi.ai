# v330: nooi Studio's Export → "Save to my account" puts the exported video in your library (a video job) and gives a link
# that opens on any device. Before, it only uploaded the file: nothing in the library, no link.
import asyncio, json, os, subprocess, tempfile, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8836; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v330-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "DASHSCOPE_", "MINIMAX_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true;localStorage.setItem('nooi.studio.lang','" + lang + "')")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&window.__studio.editor.project", timeout=30000)
    await pg.wait_for_function("window.__studio.api.me&&window.__studio.api.me.signedIn", timeout=20000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.actions.addText('title','nooi');S.actions.run('len',q=>{q.name='Test '+l;for(const t of q.tracks)for(const c of t.clips)c.dur=1.5});S.ui.set({exportOpen:true})}", lang)
    await pg.wait_for_selector('[data-testid="export-go"]', timeout=15000)
    await pg.get_by_role("button", name="WEBM", exact=True).click(); await pg.get_by_role("button", name="720p", exact=True).click()
    await pg.click('[data-testid="export-go"]')
    await pg.wait_for_selector('[data-testid="exp-keep"]', timeout=90000)
    await pg.click('[data-testid="exp-keep"]')
    await pg.wait_for_selector('[data-testid="exp-kept"]', timeout=30000)
    href = await pg.get_attribute('[data-testid="exp-kept"]', "href")
    ok = False
    try: ok = urllib.request.urlopen(href, timeout=10).status == 200
    except Exception as e: ok = str(e)
    chk(f"[{lang} {w}] the saved video's link opens", ok is True, [href, ok])
    jobs = await E("()=>window.__studio.api.req('/v1/jobs').then(r=>r.jobs||r)")
    mine = [j for j in jobs if j.get("kind") == "video" and (j.get("url") or j.get("resultUrl") or "").split("/")[-1] == href.split("/")[-1]]
    chk(f"[{lang} {w}] it is in the library as a video, named after the project", len(mine) == 1 and mine[0].get("title") == "Test " + lang, [mine[:1], len(jobs)])
    lbl = await pg.text_content('[data-testid="exp-kept"]')
    chk(f"[{lang} {w}] the link is labelled in the page's language", ("افتح" in lbl) if lang == "ar" else ("Open" in lbl), lbl)
    chk(f"[{lang} {w}] no page errors", not errs, errs)
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for _ in range(60):
            try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
            except Exception: await asyncio.sleep(0.5)
        await run(b, 1440, "en"); await run(b, 390, "ar"); await b.close()
try: asyncio.run(main())
finally: srv.terminate()
print("FAILS:", fails); raise SystemExit(1 if fails else 0)
