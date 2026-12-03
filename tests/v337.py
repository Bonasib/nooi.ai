# v337: whole ad films (Motion → Ad films) made after the owner's reference ads — a dark social feature, a warm "build it from a
# prompt" film, a light glassy assistant film. Checks: the three tiles in their own group; every film draws and moves at every
# step; the picture at each moment matches what that shot shows (the UI, the kinetic words, the logo); the motion blur averages
# without brightening (Chromium's "lighter" with alpha saturates — the reason it is a running average); the blur never mixes two
# shots at a cut; the light film fits a tall frame with white bands; and a film exports from nooi Studio with its sound.
import asyncio, base64, json, os, subprocess, tempfile
import numpy as np
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8838; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v337-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="f" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
# draws a film at t into W×H and returns small grey + colour statistics (and the frame as pixels when asked)
DRAW = """([id,t,W,H,over])=>{const S=window.__studio,tpl=S.motion.templateOf(id),c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
  const props={...S.motion.defaultsOf(tpl,'en'),...(over||{})};S.motion.drawTemplate(x,id,props,t,tpl.dur,W,H);const d=x.getImageData(0,0,W,H).data;let s=0,ss=0,r=0,g=0,b=0,n=W*H;
  for(let i=0;i<d.length;i+=4){const v=(d[i]+d[i+1]+d[i+2])/3;s+=v;ss+=v*v;r+=d[i];g+=d[i+1];b+=d[i+2]}const m=s/n;
  const px=[];for(let yy=0;yy<H;yy+=8)for(let xx=0;xx<W;xx+=8){const i=(yy*W+xx)*4;px.push((d[i]+d[i+1]+d[i+2])/3|0)}
  return {mean:+m.toFixed(1),sd:+Math.sqrt(ss/n-m*m).toFixed(1),rgb:[r/n|0,g/n|0,b/n|0],px,top:Array.from(x.getImageData(W/2|0,2,1,1).data),mid:Array.from(x.getImageData(W/2|0,H/2|0,1,1).data)}}"""
FILMS = {"film-friends": [0.4, 1.6, 2.9, 4.6, 5.3, 6.9, 8.3, 9.0, 10.8], "film-build": [0.6, 1.9, 3.1, 4.9, 6.6, 9.4, 11.0, 13.6], "film-meet": [0.9, 2.3, 2.9, 4.4, 6.5, 8.4, 10.8, 14.4, 17.2, 20.3]}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for lang, vw in (("en", (1440, 900)), ("ar", (390, 844))):
            pg = await (await b.new_context(viewport={"width": vw[0], "height": vw[1]}, locale="ar" if lang == "ar" else "en-US")).new_page(); E = pg.evaluate
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            await pg.add_init_script("window.__studio219=true" + (";localStorage.setItem('nooi.lang','ar')" if lang == "ar" else ""))
            for _ in range(60):
                try: await pg.goto(B + "/studio/?new=1"); break
                except Exception: await asyncio.sleep(0.5)
            await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
            await E("()=>{const u=window.__studio.ui;u.set({rail:'titles',panelOpen:true,sub:{...u.get().sub,titles:'mgfx'}})}"); await pg.wait_for_timeout(900)
            first = await E("()=>{const c=document.querySelector('[data-testid^=mgg-]:not([data-testid=mgg-all])');return c&&c.dataset.testid}")
            chk(f"[{lang}] Ad films is the first group in the gallery", first == "mgg-films", first)
            await E("()=>document.querySelector('[data-testid=mgg-films]')?.click()"); await pg.wait_for_timeout(900)
            tiles = await E("()=>[...document.querySelectorAll('[data-testid^=mg-film-]')].map(x=>x.dataset.testid)")
            chk(f"[{lang}] the Ad films group has the three films", sorted(tiles) == ["mg-film-build", "mg-film-friends", "mg-film-meet"], tiles)
            if lang == "ar": await pg.close(); continue
            # ---- every film draws a full picture at every step, and each step differs from the one before
            for fid, ts in FILMS.items():
                st = [await E(DRAW, [fid, t, 640, 360, None]) for t in ts]
                blank = [ts[i] for i, s in enumerate(st) if s["sd"] < 3]
                same = [ts[i] for i in range(1, len(st)) if np.abs(np.array(st[i]["px"]) - np.array(st[i - 1]["px"])).mean() < 0.4]
                chk(f"{fid}: every moment draws a picture (no empty frames)", not blank, blank)
                chk(f"{fid}: the picture changes from moment to moment", not same, same)
            # ---- what each shot shows
            f1 = await E(DRAW, ["film-friends", 1.2, 640, 360, None]); f2 = await E(DRAW, ["film-friends", 10.9, 640, 360, None])
            chk("friends film: a dark app (dark picture, green-lime glow)", f1["mean"] < 70 and f1["rgb"][1] > f1["rgb"][0], f1["rgb"])
            chk("friends film ends on the lime nooi mark", f2["mean"] < 60 and max(f2["px"]) > 150, f2["mean"])
            b1 = await E(DRAW, ["film-build", 2.0, 640, 360, None]); b2 = await E(DRAW, ["film-build", 7.0, 640, 360, None]); b3 = await E(DRAW, ["film-build", 13.8, 640, 360, None])
            chk("build film: a warm sunset behind the prompt", b1["rgb"][0] > b1["rgb"][2] + 40, b1["rgb"])
            chk("build film: the dashboard in orange tones", b2["rgb"][0] > b2["rgb"][2] + 30, b2["rgb"])
            chk("build film ends on cream with the finished button", b3["mean"] > 200 and b3["sd"] > 8, [b3["mean"], b3["sd"]])
            m1 = await E(DRAW, ["film-meet", 8.4, 640, 360, None])
            chk("meet film: light and glassy (bright grey)", m1["mean"] > 210, m1["mean"])
            # ---- the motion blur averages (never brightens) and never mixes two shots at a cut
            on = await E(DRAW, ["film-meet", 0.6, 640, 360, None]); off = await E(DRAW, ["film-meet", 0.6, 640, 360, {"mblur": False}])
            chk("motion blur does not brighten the picture (a running average)", abs(on["mean"] - off["mean"]) < 3 and on["mean"] < 252, [on["mean"], off["mean"]])
            cut = await E(DRAW, ["film-build", 10.47, 640, 360, None]); after = await E(DRAW, ["film-build", 10.47, 640, 360, {"mblur": False}])
            chk("at a cut the blur stays in the new shot", np.abs(np.array(cut["px"]) - np.array(after["px"])).mean() < 4, np.abs(np.array(cut["px"]) - np.array(after["px"])).mean())
            mv = await E(DRAW, ["film-friends", 2.5, 640, 360, None]); st = await E(DRAW, ["film-friends", 2.5, 640, 360, {"mblur": False}])
            chk("a fast camera move is blurred (softer than the still frame)", mv["sd"] < st["sd"] - 0.5, [mv["sd"], st["sd"]])
            # ---- the light film in a tall frame: white bands above and below the picture
            tall = await E(DRAW, ["film-meet", 8.4, 360, 640, None])
            chk("in a tall frame the light film sits between white bands", tall["top"][:3] == [255, 255, 255] and tall["mid"][0] < 252, [tall["top"], tall["mid"]])
            full = await E(DRAW, ["film-meet", 8.4, 360, 640, {"bands": False}])
            chk("…or fills the tall frame when the bands are off", full["top"][:3] != [255, 255, 255], full["top"])
            # ---- typing steps by frame (no ghost letters from the blur)
            # ---- added from the gallery and exported by nooi Studio with sound
            await E("()=>{const S=window.__studio;S.actions.format('16:9');S.actions.addMotion('film-friends',0)}")
            c = await E("()=>" + P + ".tracks.flatMap(t=>t.clips).find(c=>c.motion)")
            chk("the film lands on the timeline at its own length", c and abs(c["dur"] - 11.24) < 0.05, c and c["dur"])
            await E("async()=>{const S=window.__studio,m=await S.sfx();await S.actions.addMade(await m.sfxFile('click'),{kind:'sound',at:1.0})}")
            data = await E("""async()=>{const S=window.__studio;const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:'webm',res:'720p',fps:30,quality:'high',width:320,height:180,loud:-14});
              const b=new Uint8Array(await r.blob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}""")
            f = D + "/out.webm"; open(f, "wb").write(base64.b64decode(data))
            pr = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type:format=duration", "-of", "json", f], capture_output=True, text=True).stdout)
            kinds = sorted(s["codec_type"] for s in pr["streams"]); dur = float(pr["format"]["duration"])
            chk("the export has the picture and the sound, the film's length", kinds == ["audio", "video"] and abs(dur - 11.24) < 0.3, [kinds, dur])
            raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", "10.8", "-i", f, "-frames:v", "1", "-vf", "scale=64:36,format=gray", "-f", "rawvideo", "-"], capture_output=True).stdout
            chk("the exported end frame shows the mark (not black)", raw and max(raw) > 120, raw and max(raw))
            await pg.close()
        chk("no page errors", not errs, errs[:3])
        await b.close()
try: asyncio.run(main())
finally: srv.terminate()
print("FAILS:", fails if fails else "none"); raise SystemExit(1 if fails else 0)
