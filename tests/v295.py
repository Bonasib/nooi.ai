# v295: slow motion that moves every frame (frame blending in the device export) and the loudness evened for posting.
# A 30 fps clip whose bar moves every frame is slowed to 0.25×: before, the export showed each source frame 4 times (75 % of
# frames repeated); now neighbouring frames are mixed so nearly every exported frame differs. A quiet tone (−30 dBFS) is exported
# with "Even the loudness" → about −14 LUFS with the peak under −1 dB; switched off it stays quiet.
import asyncio, base64, json, os, subprocess, tempfile
import numpy as np
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8795; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v295-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
FF = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True, timeout=180, stdin=subprocess.DEVNULL)
M = D + "/in"; os.makedirs(M)
# a white bar that moves 8 px every frame over black (each source frame different), with a quiet 440 Hz tone at about −30 dBFS
FF("-f", "lavfi", "-i", "color=c=black:size=320x180:rate=30:duration=2", "-f", "lavfi", "-i", "color=c=white:size=20x100:rate=30:duration=2",
   "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=2",
   "-filter_complex", "[0:v][1:v]overlay=x='mod(t*240,300)':y=40:eval=frame[v];[2:a]volume=-21dB[a]", "-map", "[v]", "-map", "[a]",
   "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "1M", "-c:a", "libopus", M + "/bar.webm")
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="f" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
EXP = """async([loud, smooth])=>{const S=window.__studio;S.editor.run('s',p=>{for(const t of p.tracks)for(const c of t.clips)if(c.type==='media'){if(smooth!==null)c.smooth=smooth}});
  const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:'webm',res:'720p',fps:30,quality:'high',width:320,height:180,loud});
  const b=new Uint8Array(await r.blob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}"""

def frames(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", "scale=80:45,format=gray", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.uint8).reshape(-1, 45, 80).astype(np.int16); return a
def loud(path):
    r = subprocess.run(["ffmpeg", "-v", "info", "-i", path, "-af", "ebur128=peak=sample", "-f", "null", "-"], capture_output=True, text=True).stderr
    I = [float(l.split("I:")[1].split("LUFS")[0]) for l in r.splitlines() if " I:" in l and "LUFS" in l]
    pk = [float(l.split("Peak:")[1].split("dBFS")[0]) for l in r.splitlines() if "Peak:" in l]
    return (I[-1] if I else None), (pk[-1] if pk else None)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await (await b.new_context(viewport={"width": 1440, "height": 900})).new_page(); errs = []; E = pg.evaluate
        pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        await pg.add_init_script("window.__studio219=true")
        await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
        await pg.set_input_files('[data-testid="file-input"]', [M + "/bar.webm"])
        await pg.wait_for_function("Object.values(" + P + ").length>=0 && Object.values(" + P + ".assets).some(a=>a.kind==='video'&&a.duration>1)", timeout=60000)
        await E("()=>{const S=window.__studio,A=S.actions,p=S.editor.project;A.format('16:9');const a=Object.values(p.assets).find(a=>a.kind==='video');const c=A.addAsset(a,0);S.editor.select([c.id]);A.speed(0.25)}")
        sp = await E("()=>" + P + ".tracks.flatMap(t=>t.clips).find(c=>c.type==='media')")
        chk("the clip is slowed to 0.25× (8 s)", abs(sp["speed"] - 0.25) < 1e-6 and abs(sp["dur"] - 8) < 0.05, {"speed": sp["speed"], "dur": sp["dur"]})
        await E("()=>window.__studio.ui.set({inspector:'speed'})"); await pg.wait_for_timeout(300)
        chk("the Speed tab offers smooth slow motion, on by default", await E("()=>!!document.querySelector('[data-testid=smooth]')&&document.querySelector('[data-testid=smooth]').checked"))
        async def export(loud_, smooth):
            data = await E(EXP, [loud_, smooth]); f = D + f"/out-{loud_}-{smooth}.webm"; open(f, "wb").write(base64.b64decode(data)); return f
        def repeats(f):
            fr = frames(f)[:120]; d = np.abs(np.diff(fr, axis=0)).mean(axis=(1, 2)); return float((d < 0.3).mean()), len(fr)
        plain = await export(None, False); smooth = await export(-14, True)
        rp, n1 = repeats(plain); rs, n2 = repeats(smooth)
        chk("plain slow motion repeats most frames (each source frame shown 4×)", rp > 0.6, {"repeated": rp, "frames": n1})
        chk("smooth slow motion: nearly every exported frame moves", rs < 0.1, {"repeated": rs, "frames": n2})
        Ip, pp = loud(plain); Is, ps = loud(smooth)
        chk("without evening the loudness the quiet tone stays quiet", Ip is not None and Ip < -24, {"I": Ip})
        chk("with it the export is about −14 LUFS", Is is not None and abs(Is + 14) < 1.5, {"I": Is, "peak": ps})
        chk("and the peak stays under −1 dB", ps is not None and ps <= -0.9, {"peak": ps})
        await E("()=>window.__studio.ui.set({exportOpen:true})"); await pg.wait_for_selector('[data-testid="exp-loud"]')
        chk("the export dialog offers 'Even the loudness', on, with the platform's target", await E("()=>{const l=document.querySelector('[data-testid=exp-loud]');return !!l&&l.querySelector('input').checked&&/-14/.test(l.textContent)}"))
        # a 16:9 clip reframed to fill a 9:16 frame (bigger than the frame on purpose) gets no "outside the picture" note; one moved off does
        await E("()=>window.__studio.ui.set({exportOpen:false})")
        await E("()=>{const S=window.__studio;S.actions.format('9:16');S.editor.run('f',p=>{const c=p.tracks.flatMap(t=>t.clips).find(c=>c.type==='media');c.transform={...c.transform,scale:3.16,x:0.4,y:0}});S.editor.select([]);S.player.seek(1)}"); await pg.wait_for_timeout(500)
        chk("a clip reframed to fill 9:16 isn't called 'outside the picture'", await E("()=>document.querySelectorAll('[data-testid=offframe]').length") == 0)
        await E("()=>{const S=window.__studio;S.editor.run('m',p=>{const c=p.tracks.flatMap(t=>t.clips).find(c=>c.type==='media');c.transform={...c.transform,scale:1,x:1.3,y:0}});S.player.seek(1.01)}"); await pg.wait_for_timeout(500)
        chk("a clip moved off the frame still is", await E("()=>document.querySelectorAll('[data-testid=offframe]').length") == 1)
        chk("no page errors", not errs, errs)
        await b.close()
try:
    import time; time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("PASS" if not fails else f"FAIL {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
