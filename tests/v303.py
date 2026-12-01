# v303: a split screen from the agents' box or the layouts — the clips on the timeline (not the library's newest files), one above
# the other in a tall frame, the originals moved (nothing plays twice underneath), only the first cell's sound, the clip's own trim
# kept, and no "black bars" notice for the halves of a split.
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8803; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v303-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for i, c in enumerate(["0xff3020", "0x2060ff", "0x20c040"]):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={c}:s=640x360:rate=30:duration=8", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "500k", f"{M}/w{i}.webm"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
PX = "(xy)=>{const c=document.querySelector('[data-testid=preview]');const g=document.createElement('canvas');g.width=c.width;g.height=c.height;const x=g.getContext('2d');x.drawImage(c,0,0);return [...x.getImageData(Math.floor(c.width*xy[0]),Math.floor(c.height*xy[1]),1,1).data].slice(0,3)}"
CL = "()=>{const p=" + P + ";return p.tracks.flatMap(t=>t.clips.filter(c=>c.type==='media').map(c=>({n:p.assets[c.asset].name,s:+c.start.toFixed(2),d:+c.dur.toFixed(2),in:+c.in.toFixed(2),x:c.transform.x,y:c.transform.y,m:c.muted,tr:t.id})))}"
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/w0.webm", f"{M}/w1.webm", f"{M}/w2.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.duration>1&&a.w).length>=3", timeout=60000)
    # the timeline has the red and the blue clip, trimmed to 3 s from 2 s in (the green file stays in the library, and is the newest)
    await E("""()=>{const S=window.__studio,A=S.actions,p=S.editor.project;const v1=p.tracks.filter(t=>t.kind==='video').slice(-1)[0].id;
      const as=Object.values(p.assets).sort((x,y)=>x.name<y.name?-1:1);A.addAsset(as[0],0,v1);A.addAsset(as[1],3,v1);
      A.run('trim',q=>{for(const c of q.tracks.find(t=>t.id===v1).clips){c.in=2;c.dur=3}});A.addText('title','TOP');A.run('white',q=>{for(const t of q.tracks)for(const c of t.clips)if(c.type==='text'){c.start=0;c.dur=6;c.style.color='#ffffff';c.style.size=0.2}});S.editor.select([]);S.ui.set({panelOpen:false})}""")
    await E("()=>window.__studio.actions.format('tiktok')")
    # the agents' box: "make it vertical, split screen"
    await E("()=>document.querySelector('[data-testid=mate-fab]').click()"); await pg.wait_for_selector('.mate textarea', timeout=10000)
    await pg.fill('.mate textarea', "شاشة مقسومة" if lang == "ar" else "split screen")
    await pg.click('[data-testid="mate-go"]'); await pg.wait_for_timeout(600)
    if await E("()=>!!document.querySelector('[data-testid=mate-all]')"): await pg.click('[data-testid="mate-all"]')
    else: await E("()=>{const b=[...document.querySelectorAll('.mate button')].find(x=>/Apply|طبّق/.test(x.textContent));b&&b.click()}")
    await pg.wait_for_timeout(1200)
    cl = await E(CL)
    names = sorted(c["n"] for c in cl)
    chk(f"[{lang} {w}] the split uses the timeline's two clips (not the library's newest green file), and nothing stays underneath", names == ["w0", "w1"], cl)
    tr = {c["n"]: c for c in cl}
    chk(f"[{lang} {w}] a tall frame: one above the other (top red, bottom blue)", len(cl) == 2 and tr["w0"]["x"] == 0 and tr["w0"]["y"] < 0 and tr["w1"]["y"] > 0 and tr["w0"]["tr"] != tr["w1"]["tr"], cl)
    chk(f"[{lang} {w}] each cell keeps its clip's trim (from 2 s, 3 s long) and starts where the clips were", all(c["in"] == 2 and c["d"] == 3 and c["s"] == 0 for c in cl), cl)
    chk(f"[{lang} {w}] only the first cell plays its sound", tr["w0"]["m"] is False and tr["w1"]["m"] is True, cl)
    await E("()=>{window.__studio.editor.select([]);window.__studio.player.seek(1)}"); await pg.wait_for_timeout(1200)
    top = await E(PX, [0.5, 0.2]); bot = await E(PX, [0.5, 0.8]); lt = await E(PX, [0.05, 0.25])
    chk(f"[{lang} {w}] the picture: red fills the top half to its edges, blue the bottom", top[0] > 180 and top[2] < 90 and bot[2] > 180 and bot[0] < 90 and lt[0] > 180, {"top": top, "bot": bot, "edge": lt})
    tz = await E("()=>{const p=window.__studio.editor.project;const i=p.tracks.findIndex(t=>t.clips.some(c=>c.type==='text'));const v=p.tracks.map((t,k)=>t.clips.some(c=>c.type==='media')?k:-1).filter(k=>k>=0);return {txt:i,vids:v}}")
    chk(f"[{lang} {w}] (v304) the title stays above the split's cells", tz["txt"] >= 0 and all(v > tz["txt"] for v in tz["vids"]), tz)
    wt = await E("()=>{const c=document.querySelector('[data-testid=preview]');const g=document.createElement('canvas');g.width=c.width;g.height=c.height;const x=g.getContext('2d');x.drawImage(c,0,0);let n=0;for(let yy=0.42;yy<0.58;yy+=0.02)for(let xx=0.1;xx<0.9;xx+=0.01){const d=x.getImageData(Math.floor(c.width*xx),Math.floor(c.height*yy),1,1).data;if(d[0]>220&&d[1]>220&&d[2]>220)n++}return n}")
    chk(f"[{lang} {w}] (v304) the title is seen over the split (white letters in the middle)", wt > 15, wt)
    chk(f"[{lang} {w}] no 'black bars' notice for the halves of a split", not await E("()=>!!document.querySelector('[data-testid=bars]')"))
    # a wide frame keeps them side by side
    await E("()=>window.__studio.editor.undo()"); await E("()=>window.__studio.actions.format('youtube')")
    await E("()=>window.__studio.actions.splitScreen(2,1)"); cl2 = await E(CL)
    chk(f"[{lang} {w}] the layouts' 2 side by side still works in 16:9", len(cl2) == 2 and sorted(c["x"] for c in cl2) == [-0.25, 0.25], cl2)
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
