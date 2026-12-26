# v372: 3D product shots in nooi Studio — a scene written as code by an agent (MCP `scene_3d`), drawn in the sealed 3D sandbox; pencil ink
# that stays black on paper; the seven ready shots of the gallery (each draws, each moves, each has its moving tile); broken code named to
# the agent; the luxury music mood by words; a font that arrives after the 6 s wait draws its title again. Nothing here spends credits.
import asyncio, base64, io, json, os, subprocess, tempfile, time, urllib.request
from playwright.async_api import async_playwright
from PIL import Image, ImageChops, ImageStat
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8877; B = f"http://localhost:{PORT}"; fails = []; SH = os.environ.get("SHOTS")
def chk(n, ok, info=None):
    print(("✓ " if ok else "✗ ") + n + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]), flush=True)
    if not ok: fails.append(n)
D = tempfile.mkdtemp(prefix="nooi-v372-"); [os.makedirs(D + x) for x in ("/data", "/media")]
for x in ("public", "node_modules"): os.symlink(f"{ROOT}/{x}", f"{D}/{x}")
json.dump({"users": {"local": {"plan": "studio", "credits": 500, "ledger": [], "jobs": {}}}}, open(D + "/data/db.json", "w"))
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "KIE_", "GOOGLE_", "LOCAL_LLM", "GEMMA_", "MINIMAX_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="s" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false"), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def http(p, b=None):
    with urllib.request.urlopen(urllib.request.Request(B + p, data=None if b is None else json.dumps(b).encode(), headers={"Content-Type": "application/json"}), timeout=400) as f: return json.loads(f.read())
for _ in range(80):
    try: http("/v1/health"); break
    except Exception: time.sleep(.25)
TK = http("/v1/tokens", {"name": "Claude"})["token"]
def mcp(n, a):
    r = http("/mcp?token=" + TK, {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": n, "arguments": a}})["result"]; T = [c["text"] for c in r["content"] if c["type"] == "text"]
    return bool(r.get("isError")), T, [Image.open(io.BytesIO(base64.b64decode(c["data"]))).convert("RGB") for c in r["content"] if c["type"] == "image"]
t = lambda n, a: asyncio.to_thread(mcp, n, a)
async def wait(n, a, pid):
    e, T, im = await t(n, {"project_id": pid, **a})
    while not e and not im and "request_id" in T[0] and '"did"' not in T[0]: e, T, im = await t(n, {"project_id": pid, "request_id": json.loads(T[0])["request_id"]})
    return e, T, im
diff = lambda a, b: sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3
SKETCH = 'const o = K.mesh(K.box(1.6, 1.6, 1.6, 0.1), K.matte("#888")); o.rotation.set(0.5, 0.7, 0); K.add(o); return (m) => { K.cam([0, 0, 6], [0, 0, 0], 50); return { look: "sketch", paper: "#f4f1eb", bg: "#f4f1eb", ink: "#15171a", bloom: 0.6 }; };'
GEM = 'K.env("studio"); const g = K.gem("round", 1, "#ffffff"); K.add(g); return (m) => { g.rotation.y = m.t; K.cam([0, 1.6, 4], [0, 0, 0], 50); return { bg: "#050608", bloom: 0.4 }; };'
async def main():
    async with async_playwright() as pw:
        g = (await t("nooi_studio_guide", {"topic": "scene_3d"}))[1][0]; chk("the agent's guide has a chapter on 3D scenes", len(g) > 1500 and "K.gem" in g, len(g))
        chk("every ready shot has its moving tile (ten frames)", all(os.path.exists(f"{ROOT}/public/studio/p3/{x}.webp") and (lambda z: z[0] / z[1] > 12)(Image.open(f"{ROOT}/public/studio/p3/{x}.webp").size) for x in ("p3-sketch", "p3-wire", "p3-explode", "p3-gem", "p3-move", "p3-turn", "p3-colors", "scene3d")))
        N = json.loads((await t("nooi_studio_new", {"name": "Shots", "aspect": "16:9"}))[1][0]); pid = N["project_id"]
        b = await pw.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]); pg = await b.new_page(viewport={"width": 1440, "height": 900}); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        # a font that takes 8 s: past the 6 s the title waits for
        async def css(r): await asyncio.sleep(8); await r.fulfill(status=200, content_type="text/css", body=f"@font-face{{font-family:'Cinzel';font-weight:400 900;src:url({B}/media/late.ttf)}}")
        fnt = next((p for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf") if os.path.exists(p)), None)
        if fnt: open(D + "/media/late.ttf", "wb").write(open(fnt, "rb").read()); await pg.route("**/css2?family=Cinzel*", css)
        await pg.goto(N["open"] + "&lang=en"); await pg.wait_for_function("window.__studio&&window.__studio.editor.project.name==='Shots'", timeout=40000)
        e, T, _ = await t("nooi_studio_edit", {"project_id": pid, "note": "3D", "edits": [{"do": "scene_3d", "at": 0, "length": 3, "code": SKETCH, "as": "a"}, {"do": "scene_3d", "at": 3, "length": 3, "code": GEM, "as": "b"}]}); chk("two 3D scenes added in one step", not e, T[0][:300])
        e, T, im = await wait("nooi_studio_look", {"times": [1, 3.5, 5.5]}, pid); chk("the agent sees them", len(im) == 3, T)
        if len(im) == 3:
            px = list(im[0].get_flattened_data()); dark = [p for p in px if sum(p) < 200]; paper = im[0].getpixel((8, 8)); chk("pencil on paper: the paper as asked, the ink black — not brown", abs(paper[0] - 0xf4) < 9 and len(dark) > 150 and sum(max(p) - min(p) for p in dark) / len(dark) < 22, [paper, len(dark)])
            chk("a cut stone sparkles and turns", max(im[1].convert("L").get_flattened_data()) > 235 and diff(im[1], im[2]) > .6, [diff(im[1], im[2])])
            if SH: [x.save(f"{SH}/s{i}.png") for i, x in enumerate(im)]
        e, T, _ = await t("nooi_studio_edit", {"project_id": pid, "note": "broken", "edits": [{"do": "scene_3d", "at": 6, "length": 1, "code": "K.nothing();", "as": "c"}]}); e, T, im = await wait("nooi_studio_look", {"times": [6.5]}, pid); chk("broken 3D code: the agent is told what failed", "nothing" in " ".join(T), T)
        # the ready shots
        await t("nooi_studio_edit", {"project_id": pid, "note": "shots", "edits": [{"do": "graphic", "graphic": x, "at": 10 + i * 4, "length": 4, "as": x} for i, x in enumerate(("p3-sketch", "p3-wire", "p3-explode", "p3-gem", "p3-move", "p3-turn"))]})
        for i in range(0, 6, 3):
            e, T, im = await wait("nooi_studio_look", {"times": [x for k in range(i, i + 3) for x in (10 + k * 4 + .6, 10 + k * 4 + 3.4)]}, pid)
            chk(f"ready shots {i + 1}–{i + 3}: each draws and moves", len(im) == 6 and all(diff(im[j], im[j + 1]) > 1 and ImageStat.Stat(im[j + 1].convert('L')).stddev[0] > 6 for j in (0, 2, 4)), [T[-1][:200], [diff(im[j], im[j + 1]) for j in (0, 2, 4)] if len(im) == 6 else 0])
            if SH: [x.save(f"{SH}/p{i}{j}.png") for j, x in enumerate(im)]
        # the luxury mood, by words
        e, T, _ = await wait("nooi_studio_say", {"say": "make luxury music for the video"}, pid); a = await pg.evaluate("()=>{const p=window.__studio.editor.project;return p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='media'&&p.assets[c.asset].kind==='audio').map(c=>[c.start,c.dur])}"); chk("“make luxury music” composes it and lays it under the whole video", len(a) == 1 and a[0][0] == 0 and a[0][1] > 30, [T, a])
        if fnt:
            await t("nooi_studio_edit", {"project_id": pid, "note": "title", "edits": [{"do": "text", "text": "NOOI", "at": 40, "length": 4, "style": {"font": "Cinzel", "size": .3}}]}); await pg.wait_for_function("window.__studio.editor.project.tracks.some(t=>t.clips.some(c=>c.text==='NOOI'))", timeout=20000); await pg.evaluate("()=>{window.__late=0;addEventListener('nooi-font',()=>window.__late++);(window.__studio.player.current||window.__studio.player).seek(41)}"); await pg.wait_for_timeout(12000); chk("a font that arrives after the wait draws its title again", await pg.evaluate("window.__late") >= 2)
        chk("no page errors", not errs, errs); await b.close()
try: asyncio.run(main())
except Exception as e: import traceback; traceback.print_exc(); fails.append(str(e))
finally: srv.terminate()
print("\nv372:", "all good" if not fails else f"{len(fails)} failed: " + " | ".join(fails)); raise SystemExit(1 if fails else 0)
