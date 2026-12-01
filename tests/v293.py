# v293 — found while making a beat-synced reel in nooi Studio itself (dogfooding):
#  · the Blur effect barely showed: its radius was 10 source pixels, so a 1080p/4K clip on a phone preview looked untouched.
#    Now amount 1 = sigma 2.2 % of the picture's shorter side (the same as the server's gblur) — a clear background blur
#  · format("tiktok") (an agent passing a platform) wrote NaN into the project's height: a platform takes its aspect,
#    anything else is refused
#  · the Export dialog lit up "YouTube 16:9" on a 9:16 edit: the chosen platform now matches the project's shape
#  · the export's bit rate follows the platform preset, so the size shown before exporting is true (91 MB vs "~24 MB" before)
# Run: python3 tests/v293.py
import asyncio, json, os, re, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8793; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v293-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
FF = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True, timeout=120, stdin=subprocess.DEVNULL)
FF("-f", "lavfi", "-i", "testsrc2=size=1080x1920:rate=30:duration=3", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "2M", D + "/media/t.webm")
json.dump({"users": {"local": {"plan": "studio", "credits": 500, "ledger": [], "jobs": {
    "jb1": {"id": "jb1", "owner": "local", "kind": "video", "status": "done", "url": "/media/t.webm", "title": "T", "created": 1, "cost": 0, "payload": {"prompt": "T", "model": "seedance", "dur": 3}}}}}}, open(D + "/data/db.json", "w"))
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="f" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
# sharpness of the preview: mean |laplacian| of the green channel
LAP = "()=>{const c=document.querySelector('[data-testid=preview]'),g=c.getContext('webgl2'),W=c.width,H=c.height,d=new Uint8Array(W*H*4);g.readPixels(0,0,W,H,g.RGBA,g.UNSIGNED_BYTE,d);let s=0,n=0;for(let y=2;y<H-2;y+=2)for(let x=2;x<W-2;x+=2){const i=(y*W+x)*4+1;s+=Math.abs(4*d[i]-d[i-4]-d[i+4]-d[i-4*W]-d[i+4*W]);n++}return s/n}"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await (await b.new_context(viewport={"width": 1440, "height": 900})).new_page(); errs = []; E = pg.evaluate
        pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        await pg.goto(B + "/studio/?job=jb1"); await pg.wait_for_function(P + "&&" + P + ".tracks.some(t=>t.clips.length)", timeout=30000)
        await pg.wait_for_function("()=>Object.values(" + P + ".assets).some(a=>a.duration>2)", timeout=30000)
        # 1 · format: a platform id takes its aspect; a wrong value changes nothing
        r = await E("()=>{const S=window.__studio;S.actions.format('tiktok');const a=[" + P + ".width," + P + ".height];S.actions.format('nonsense');return {a,b:[" + P + ".width," + P + ".height]}}")
        chk("format('tiktok') = 1080×1920", r["a"] == [1080, 1920], r); chk("a wrong format is refused (no NaN)", r["b"] == [1080, 1920], r)
        # 2 · blur at 1 really blurs
        cid = await E("()=>" + P + ".tracks.flatMap(t=>t.clips).find(c=>c.type==='media').id")
        async def sharp(amt):
            await E("([id,a])=>{const S=window.__studio;S.editor.run('b',p=>{const c=p.tracks.flatMap(t=>t.clips).find(c=>c.id===id);c.effects=a==null?[]:[{id:'eb',type:'blur',enabled:true,params:{amount:a}}]});S.player.seek(1.0)}", [cid, amt])
            await pg.wait_for_timeout(900); await E("()=>window.__studio.player.redraw()"); await pg.wait_for_timeout(300); return await E(LAP)
        s0, s3, s1 = await sharp(None), await sharp(0.3), await sharp(1.0)
        chk("blur 1 cuts the picture's detail by more than half", s1 < s0 * 0.45, {"none": s0, ".3": s3, "1": s1})
        chk("blur grows with its amount", s0 > s3 > s1, {"none": s0, ".3": s3, "1": s1})
        await sharp(None)
        # 3 · the Export dialog picks a 9:16 platform for a 9:16 edit
        await E("()=>window.__studio.ui.set({exportOpen:true})"); await pg.wait_for_selector('[data-testid="export-go"]')
        lit = await E("()=>[...document.querySelectorAll('.expgrid button[aria-pressed=true], .expgrid .on')].map(e=>e.textContent.trim()).join('|')")
        chk("a 9:16 platform is the chosen one (not YouTube 16:9)", "9:16" in lit and "16:9" not in lit.replace("9:16", ""), lit)
        # 4 · the size shown matches the file
        await pg.click('text=WEBM'); await pg.click('.expgrid button:has-text("720p")'); await pg.wait_for_timeout(200)
        hint = await E("()=>[...document.querySelectorAll('.hint')].map(e=>e.textContent).find(t=>/MB/.test(t))||''")
        est = float(re.search(r"~(\d+)\s*MB", hint).group(1)) if re.search(r"~(\d+)\s*MB", hint) else None
        await pg.click('[data-testid="export-go"]'); await pg.wait_for_selector('[data-testid="download"]', timeout=400000)
        size = await E("()=>{const t=document.querySelector('.expdone')?.textContent||'';const m=t.match(/([\\d.]+) MB/);return m?+m[1]:null}")
        chk("the exported file is close to the size shown (≤ 2×)", est is not None and size is not None and size <= max(1, est) * 2, {"est": est, "size": size, "hint": hint})
        chk("no page errors", not errs, errs)
        await b.close()
try:
    import time; time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("PASS" if not fails else f"FAIL {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
