# v376: an edited clip on nooi Studio's timeline has a strip of the logo's green under it; an untouched one hasn't, nor one only
# moved, trimmed or split. Undo and putting it back take the strip away; it stays after a reload.
# Run: python3 tests/v376.py (SHOTS=/tmp/dir saves pictures)
import asyncio, json, os, subprocess, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8879; B = f"http://localhost:{PORT}"; SH = os.environ.get("SHOTS")
D = tempfile.mkdtemp(prefix="nooi-v376-"); fails = []
for x in ("data", "media"): os.makedirs(D + "/" + x)
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:2200]), flush=True)
    if not ok: fails.append(name)
for i, s in enumerate(("testsrc2", "mandelbrot", "smptebars")): subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"{s}=size=640x360:rate=24", "-t", "4", "-c:v", "libvpx-vp9", "-b:v", "500k", "-deadline", "realtime", f"{D}/c{i}.webm"], check=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=300:duration=12", D + "/song.wav"], check=True)
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env={**os.environ, "PORT": str(PORT), "SECRET_KEY": "x" * 40, "MEDIA_DIR": D + "/media", "NOOI_LAUNCH": "open", "PUBLIC_BASE_URL": B}, stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
for _ in range(60):
    try: urllib.request.urlopen(B + "/v1/health", timeout=2); break
    except Exception: time.sleep(.5)
BARS = """()=>{const o=[];for(const c of document.querySelectorAll('.lane .clip')){const n=c.nextElementSibling,b=n&&n.classList.contains('edl')?n:null,r=c.getBoundingClientRect(),q=b&&b.getBoundingClientRect(),l=c.closest('.lane').getBoundingClientRect();
 o.push({id:c.dataset.clip,ed:!!b,say:c.getAttribute('aria-label'),under:b?q.top>=r.bottom&&q.bottom<=l.bottom&&Math.abs(q.left-r.left)<1&&Math.abs(q.width-r.width)<1&&q.height>=3:null,color:b?getComputedStyle(b).backgroundColor:null})}return o}"""
async def one(pw, lang, w, h, phone, scheme):
    b = await pw.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"]); c = await b.new_context(viewport={"width": w, "height": h}, locale=lang, has_touch=phone, is_mobile=phone, color_scheme=scheme, device_scale_factor=2 if phone else 1); pg = await c.new_page(); errs = []; tag = f"[{lang} {w}] "
    pg.on("pageerror", lambda e: errs.append(str(e)[:300])); E = pg.evaluate; shot = lambda n: pg.screenshot(path=f"{SH}/{lang}{w}-{n}.png") if SH else asyncio.sleep(0)
    await pg.goto(f"{B}/studio/?new=1&lang={lang}"); await pg.wait_for_function("window.__studio&&window.__studio.editor.project", timeout=60000); await pg.wait_for_timeout(500)
    await E("()=>window.__studio.ui.set({rail:'media',panelOpen:true})"); await pg.set_input_files("input[type=file][accept*=image]", [D + f"/c{i}.webm" for i in range(3)] + [D + "/song.wav"])
    await pg.wait_for_function("()=>{const a=Object.values(window.__studio.editor.project.assets);return a.length===4&&a.every(x=>x.duration)}", timeout=60000); await pg.wait_for_timeout(1500)
    await E("()=>{const S=window.__studio;for(const a of Object.values(S.editor.project.assets).sort((x,y)=>x.name<y.name?-1:1))S.actions.addAsset(a,a.kind==='audio'?0:undefined);S.editor.select([]);S.ui.set({zoom:innerWidth<700?40:60,panelOpen:innerWidth>=700})}"); await pg.wait_for_timeout(2500)
    ids = await E("()=>window.__studio.editor.project.tracks.flatMap(t=>t.clips).sort((a,b)=>a.name<b.name?-1:1).map(c=>c.id)"); bars = lambda: E(BARS); ed = lambda L: {x["id"] for x in L if x["ed"]}
    L = await bars(); chk(tag + "clips just added: no strip on any", len(L) == 4 and not ed(L), L); await shot("1-none")
    await E("(id)=>window.__studio.actions.run('trim',p=>{const c=p.tracks.flatMap(t=>t.clips).find(c=>c.id===id);c.in=1;c.dur=2})", ids[0]); await pg.wait_for_timeout(200); chk(tag + "only trimmed: still none", not ed(await bars()))
    # through the editor's own controls: a look on the second clip, a quieter song
    await E("(id)=>{window.__studio.editor.select([id]);window.__studio.actions.applyEffect('vignette')}", ids[1]); await E("(id)=>window.__studio.actions.run('volume',p=>{p.tracks.flatMap(t=>t.clips).find(c=>c.id===id).volume=.4})", ids[3]); await pg.wait_for_timeout(400)
    L = await bars(); chk(tag + "the edited video and the edited song have it, the others don't", ed(L) == {ids[1], ids[3]}, L); got = [x for x in L if x["ed"]]
    chk(tag + "right under the clip, as wide as it, in the logo's green", all(x["under"] and x["color"] == "rgb(193, 255, 114)" for x in got), got); chk(tag + "said to a screen reader too", all(("معدّل" if lang == "ar" else "Edited") in x["say"] for x in got) and not any("معدّل" in x["say"] or "Edited" in x["say"] for x in L if not x["ed"]), L)
    chk(tag + "no other green line on the timeline's ruler", await E("()=>[...document.querySelectorAll('.ruler .cache.g')].every(e=>getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)')")); await shot("2-selected"); await E("()=>window.__studio.editor.select([])"); await pg.wait_for_timeout(250); await shot("3-edited")
    await E("()=>window.__studio.editor.undo()"); await pg.wait_for_timeout(200); chk(tag + "undo takes it away", ed(await bars()) == {ids[1]}); await E("()=>window.__studio.editor.redo()")
    await E("(id)=>window.__studio.actions.run('volume',p=>{p.tracks.flatMap(t=>t.clips).find(c=>c.id===id).volume=1})", ids[3]); await pg.wait_for_timeout(200); chk(tag + "put back as it was: no strip", ed(await bars()) == {ids[1]})
    await E("()=>window.__studio.save&&window.__studio.save()"); await pg.wait_for_timeout(2500); await pg.goto(f"{B}/studio/?lang={lang}"); await pg.wait_for_function("()=>document.querySelectorAll('.lane .clip').length===4", timeout=60000); await pg.wait_for_timeout(1500); L = await bars(); chk(tag + "after a reload the same clip has it", ed(L) == {ids[1]}, [L, await E("(id)=>window.__studio.editor.project.tracks.flatMap(t=>t.clips).find(c=>c.id===id)", ids[3])])
    chk(tag + "no page errors, nothing wider than the screen", not errs and await E("()=>document.documentElement.scrollWidth<=innerWidth"), errs[:3]); await b.close()
async def main():
    async with async_playwright() as pw: await one(pw, "en", 1440, 900, False, "dark"); await one(pw, "ar", 390, 844, True, "dark"); await one(pw, "ar", 1280, 800, False, "light")
try: asyncio.run(main())
finally: srv.terminate()
print("v376:", "ALL OK" if not fails else fails); raise SystemExit(1 if fails else 0)
