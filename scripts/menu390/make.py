#!/usr/bin/env python3
"""v390: draws the see-through layers of the menu films (lib/menu390.js) → lib/menu390/<view>.webm. Run from the repo: python3 scripts/menu390/make.py [view …]"""
import asyncio, base64, json, os, subprocess, sys, tempfile, http.server, threading, functools
from playwright.async_api import async_playwright
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
F = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", f"import {{FILMS390 as f}} from '{R}/lib/menu390.js';console.log(JSON.stringify(Object.fromEntries(Object.entries(f).map(([k,v])=>[k,v.clips.map(c=>c[3])]))))"]))
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(s, p): p = p.split("?")[0]; return R + ("/scripts/menu390/draw.html" if p == "/" else "/public" + p)
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); await pg.goto(f"http://127.0.0.1:{srv.server_port}/")
        await pg.evaluate("async()=>{await Promise.all(['60px \"Nooi Display\"','800 20px Geist','800 20px \"IBM Plex Sans Arabic\"'].map(f=>document.fonts.load(f,'WAIT…انتظر! Hello أهلاً')));await document.fonts.ready}")
        for v in sys.argv[1:] or F:
            with tempfile.TemporaryDirectory() as d:
                for f in range(96): open(f"{d}/{f:03}.png", "wb").write(base64.b64decode((await pg.evaluate("a=>draw(...a)", [v, F[v], f])).split(",")[1]))
                o = f"{R}/lib/menu390/{v}.webm"; subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", "24", "-i", d + "/%03d.png", "-vf", "scale=360:270:flags=area", "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-auto-alt-ref", "0", "-b:v", "0", "-crf", "30", o], check=True); print(v, os.path.getsize(o) // 1024, "KB")
        await b.close()
asyncio.run(main())
