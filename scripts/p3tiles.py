#!/usr/bin/env python3
"""v372: the moving tiles of the 3D shots in nooi Studio's gallery — ten frames of each shot, drawn by the shot itself, side by side in
studio/apps/web/public/p3/<id>.webp. Run after changing scene3d/ (then build the studio): python3 scripts/p3tiles.py [id …]"""
import asyncio, base64, io, json, os, subprocess, sys, tempfile, time, urllib.request
from playwright.async_api import async_playwright
from PIL import Image
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8892; B = f"http://localhost:{PORT}"; OUT = R + "/studio/apps/web/public/p3"; os.makedirs(OUT, exist_ok=True)
D = tempfile.mkdtemp(prefix="nooi-p3-"); [os.makedirs(D + x) for x in ("/data", "/media")]
for x in ("public", "node_modules"): os.symlink(f"{R}/{x}", f"{D}/{x}")
json.dump({"users": {"local": {"plan": "studio", "credits": 500, "ledger": [], "jobs": {}}}}, open(D + "/data/db.json", "w"))
srv = subprocess.Popen(["node", R + "/server.js"], cwd=D, env=dict(os.environ, PORT=str(PORT), SECRET_KEY="s" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def http(p, b=None):
    with urllib.request.urlopen(urllib.request.Request(B + p, data=None if b is None else json.dumps(b).encode(), headers={"Content-Type": "application/json"}), timeout=400) as f: return json.loads(f.read())
for _ in range(80):
    try: http("/v1/health"); break
    except Exception: time.sleep(.25)
TK = http("/v1/tokens", {"name": "tiles"})["token"]
def mcp(n, a):
    r = http("/mcp?token=" + TK, {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": n, "arguments": a}})["result"]; return [c["text"] for c in r["content"] if c["type"] == "text"], [c["data"] for c in r["content"] if c["type"] == "image"]
t = lambda n, a: asyncio.to_thread(mcp, n, a)
EX = open(R + "/studio/apps/web/src/motion/templates372.ts").read().split("SCENE_EXAMPLE = `")[1].split("`;")[0]
LEN = {"p3-sketch": 6, "p3-explode": 6, "p3-turn": 6}; IDS = sys.argv[1:] or ["p3-sketch", "p3-wire", "p3-explode", "p3-gem", "p3-move", "p3-turn", "p3-colors", "scene3d"]
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]); pg = await b.new_page(viewport={"width": 1280, "height": 800})
        N = json.loads((await t("nooi_studio_new", {"name": "Tiles", "aspect": "16:9"}))[0][0]); pid = N["project_id"]; await pg.goto(N["open"]); await pg.wait_for_function("window.__studio&&window.__studio.editor.project.name==='Tiles'", timeout=40000)
        for id in IDS:
            n = LEN.get(id, 5); q, _ = await t("nooi_studio_edit", {"project_id": pid, "note": id, "edits": [{**({"do": "scene_3d", "code": EX} if id == "scene3d" else {"do": "graphic", "graphic": id}), "at": 0, "length": n, "as": id}]}); assert "ids" in q[0] or "clip" in q[0], q[0]; ts = [round(n * (i + .5) / 10, 3) for i in range(10)]; im = []
            for k in range(0, 10, 5):
                T, x = await t("nooi_studio_look", {"project_id": pid, "times": ts[k:k + 5]})
                while not x and "request_id" in T[0]: T, x = await t("nooi_studio_look", {"project_id": pid, "request_id": json.loads(T[0])["request_id"]})
                im += x
            W = Image.new("RGB", (3200, 180)); [W.paste(Image.open(io.BytesIO(base64.b64decode(x))).convert("RGB").resize((320, 180), Image.LANCZOS), (i * 320, 0)) for i, x in enumerate(im)]
            W.save(f"{OUT}/{id}.webp", quality=78, method=6); print(id, len(im), os.path.getsize(f"{OUT}/{id}.webp") // 1024, "KB", flush=True); await t("nooi_studio_edit", {"project_id": pid, "note": "clear", "edits": [{"do": "remove", "clip": id}]})
        await b.close()
try: asyncio.run(main())
finally: srv.terminate()
