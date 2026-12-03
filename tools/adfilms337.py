# v337: makes the three nooi ad films in nooi Studio itself (the same steps a person would take): a project in the film's shape,
# the ad film from Motion → Ad films, the music bed (tools/music337.py), the studio's own sound effects at the moments the picture
# asks for (a click on every press, typing while it types, a whoosh on every cut), then the studio's own export with the loudness
# evened for posting (−14 LUFS). The headless browser exports WebM; ffmpeg makes the MP4 (H.264 + AAC) as nooi's server does.
# Usage: python3 tools/adfilms337.py OUT_DIR [friends build meet]
import asyncio, base64, json, os, subprocess, sys, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8837; B = f"http://localhost:{PORT}"
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "ads337"); os.makedirs(OUT, exist_ok=True)
WANT = sys.argv[2:] or ["friends", "build", "meet"]
D = tempfile.mkdtemp(prefix="nooi-ads337-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
subprocess.run(["python3", ROOT + "/tools/music337.py", D], check=True, stdout=subprocess.DEVNULL)

# [film id, shape, sound effects: (id, at seconds, volume)]
TYPE = lambda a, b: [("typing", a + k * 0.55, 0.5) for k in range(max(1, int((b - a) / 0.55)))]
FILMS = {
  "friends": ("film-friends", "16:9", [("pop", 0.38, 0.5), ("click", 1.0, 0.8), ("swoosh", 1.22, 0.45), ("pop", 1.4, 0.4), ("whoosh", 2.25, 0.6), ("swish", 3.42, 0.5),
     *TYPE(3.86, 5.0), ("whoosh", 4.62, 0.45), ("click", 5.45, 0.9), ("success", 5.5, 0.6), ("whoosh", 5.95, 0.65), ("shimmer", 7.2, 0.35), ("swish", 7.9, 0.4), ("swish", 8.62, 0.4), ("riser", 8.9, 0.35), ("chime", 10.02, 0.7)]),
  "build": ("film-build", "16:9", [("swoosh", 0.25, 0.6), ("shimmer", 0.35, 0.4), ("whoosh", 1.34, 0.55), *TYPE(1.5, 3.0), ("whoosh", 2.55, 0.45), ("click", 3.32, 0.9), ("swish", 3.52, 0.55),
     *[("tick", 4.15 + i * 0.28, 0.55) for i in range(5)], ("whoosh", 5.5, 0.65), *[("pop", 5.7 + i * 0.07, 0.3) for i in range(0, 6, 2)], ("swish", 7.7, 0.4), ("pop", 8.02, 0.4), ("whoosh", 8.55, 0.55), ("swish", 10.42, 0.5),
     ("click", 12.25, 0.9), ("success", 12.32, 0.65), ("shimmer", 12.4, 0.4)]),
  "meet": ("film-meet", "9:16", [("swoosh", 0.05, 0.5), ("shimmer", 0.5, 0.3), ("whoosh", 1.5, 0.55), *TYPE(1.75, 2.15), ("click", 2.9, 0.7), ("shimmer", 3.36, 0.45), ("swish", 4.5, 0.35),
     ("pop", 6.05, 0.55), ("whoosh", 6.9, 0.4), ("swish", 7.95, 0.45), ("tick", 8.27, 0.6), ("whoosh", 9.0, 0.5), *[("pop", 9.6 + k * 0.12, 0.3) for k in range(5)], ("swish", 10.4, 0.35),
     ("whoosh", 12.6, 0.45), ("swell", 12.95, 0.4), ("chime", 14.0, 0.55), ("swish", 15.0, 0.4), ("swish", 16.43, 0.4), ("swish", 17.86, 0.4), ("chime", 19.72, 0.7)]),
}
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="f" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
P = "window.__studio.editor.project"
async def make(pg, key):
    tpl, shape, sfx = FILMS[key]; E = pg.evaluate
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(s)=>window.__studio.actions.format(s)", shape)
    await E("(id)=>{const A=window.__studio.actions;A.addMotion(id,0)}", tpl)
    await pg.set_input_files('[data-testid="file-input"]', [D + f"/music-{key}.wav"])
    await pg.wait_for_function("Object.values(" + P + ".assets).some(a=>a.kind==='audio'&&a.duration>5)", timeout=60000)
    await E("""()=>{const S=window.__studio,A=S.actions,p=S.editor.project;const a=Object.values(p.assets).find(a=>a.kind==='audio');const c=A.addAsset(a,0);S.editor.run('music level',q=>{for(const t of q.tracks)for(const x of t.clips)if(x.id===c.id){x.volume=0.95;x.fadeOut=0.8}})}""")
    for sid, at, vol in sfx:
        await E("""async([id,at,vol])=>{vol=/^(whoosh|swoosh|swish|riser|swell|shimmer|wind)$/.test(id)?vol*0.45:vol*0.8;const S=window.__studio,m=await S.sfx(),f=await m.sfxFile(id);const before=new Set(S.editor.project.tracks.flatMap(t=>t.clips).map(c=>c.id));
          await S.actions.addMade(f,{kind:'sound',at});S.editor.run('level',q=>{for(const t of q.tracks)for(const c of t.clips)if(!before.has(c.id)&&c.type==='media')c.volume=vol})}""", [sid, at, vol])
    # nothing runs past the film's own end (a long sound would leave black after the logo)
    await E("(id)=>{const S=window.__studio,p=S.editor.project,end=p.tracks.flatMap(t=>t.clips).find(c=>c.motion&&c.motion.tpl===id);const e=end.start+end.dur;S.editor.run('fit',q=>{for(const t of q.tracks)for(const c of t.clips)if(c.start+c.dur>e)c.dur=Math.max(0.1,e-c.start)})}", tpl)
    n = await E("()=>" + P + ".tracks.flatMap(t=>t.clips).length")
    W, H = (1920, 1080) if shape == "16:9" else (1080, 1920)
    data = await E("""async([W,H])=>{const S=window.__studio;const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:'webm',res:'1080p',fps:30,quality:'high',width:W,height:H,loud:-14});
      const b=new Uint8Array(await r.blob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}""", [W, H])
    webm = OUT + f"/nooi-{key}.webm"; open(webm, "wb").write(base64.b64decode(data))
    mp4 = OUT + f"/nooi-{key}.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", webm, "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", mp4], check=True)
    print(json.dumps({"film": key, "clips": n, "mp4": mp4}))
async def main():
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await (await b.new_context(viewport={"width": 1440, "height": 900})).new_page()
            pg.on("pageerror", lambda e: print("page error:", str(e)[:200]))
            await pg.add_init_script("window.__studio219=true")
            for _ in range(60):
                try: await pg.goto(B + "/v1/health"); break
                except Exception: await asyncio.sleep(0.5)
            for k in WANT: await make(pg, k)
            await b.close()
    finally: srv.terminate()
asyncio.run(main())
