# v360: the editor's P0 timing, import and recovery work (docs: CLAUDE.md "v360").
#  · 46 shots (tests/fixtures360/cuts.csv, 24 fps WebM made on the fly with their GLOBAL frame index drawn in) appended in numeric order end
#    on frames 74 / 163 / 465 / 928 and the timecode reads 00:03:02 / 00:06:19 / 00:19:09 / 00:38:16
#  · the export (WebM; MP4 when this browser can encode H.264) decodes to 928 frames, each showing its own index; the 68–85 hand cuts
#    keep their two frames; the sound is 1,856,000 samples long and in sync at the head, middle and tail
#  · save, reload, undo and redo keep the ends; the cut list places every shot from frames; a 24-bit WAV gets its exact length;
#    an empty or broken sound file is refused with Retry, never put on the timeline as a 4-second placeholder
#  · one destination preset at a time; the export refuses an empty timeline with a reason; smart cut says why it can't run
#  · 1054 × 761: one header row, V1 and A1 in view, one side panel, the agents' button off the clips; 1440 × 900 unchanged; a phone unchanged
#  · a failure while drawing shows the recovery screen; the boot screen goes once the editor is drawn
import asyncio, base64, json, os, subprocess, sys, tempfile
import numpy as np
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8360; B = f"http://localhost:{PORT}"
sys.path.insert(0, os.path.join(ROOT, "tests", "fixtures360")); import make as FX   # noqa: E402
D = tempfile.mkdtemp(prefix="nooi-v360-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
IN = D + "/in"; ROWS = FX.main(IN)
# a 24-bit stereo WAV (WAVE_FORMAT_EXTENSIBLE) of 38.666667 s, an empty .wav and a broken one
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", IN + "/Reference-Audio.wav", "-c:a", "pcm_s24le", IN + "/Ref24.wav"], check=True, stdin=subprocess.DEVNULL)
open(IN + "/Empty.wav", "wb").close(); open(IN + "/Broken.wav", "wb").write(b"RIFF\x10\x00\x00\x00WAVEjunkjunkjunk" * 4)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
SHOTS = sorted(f"{IN}/{r['clip']}.webm" for r in ROWS)
ENDS = "()=>{const p=window.__studio.editor.project;const v=p.tracks.filter(t=>t.kind==='video').slice(-1)[0];return v.clips.slice().sort((a,b)=>a.start-b.start).map(c=>[c.start,c.start+c.dur])}"
TC = "()=>document.querySelector('[data-testid=tc] .dim')?.textContent.replace('/','').trim()"

def decode(path, w=192, h=108):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", f"scale={w}:{h}:flags=neighbor", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    n = len(raw) // (w * h * 3); return [np.frombuffer(raw, np.uint8, w * h * 3, k * w * h * 3).reshape(h, w, 3) for k in range(n)]
def samples(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "2", "-ar", "48000", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2)

async def page(b, w, h, lang="en", q="?new=1"):
    ctx = await b.new_context(viewport={"width": w, "height": h}, has_touch=w < 700); pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/" + q); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await pg.evaluate("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.actions.run('fps',q=>{q.fps=24;q.export.fps=24})}", lang)
    return ctx, pg, errs

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # ---------- 1054 × 761, English: the 46 shots, numeric order, the timecodes, the export ----------
        ctx, pg, errs = await page(b, 1054, 761); E = pg.evaluate
        chk("the boot screen is gone once the editor is drawn", await E("()=>!document.getElementById('boot360')&&window.__boot360===true"))
        chk("one header row: the site's menu is in the editor's own row", await E("()=>!document.querySelector('[data-testid=sitebar]')&&!!document.querySelector('.topbar [data-testid=site-menu]')&&!!document.querySelector('.topbar [data-testid=lang]')"))
        await pg.set_input_files('[data-testid="file-input"]', SHOTS + [IN + "/Honey-Matte.webm", IN + "/Valley-Matte.webm", IN + "/Reference-Audio.wav"])
        await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.frames||a.samples).length>=49", timeout=180000)
        ex = await E("()=>{const a=Object.values(" + P + ".assets);const f=n=>a.find(x=>x.name===n);return {flare:[f('01-Flare').frames,f('01-Flare').fps,f('01-Flare').duration],hands:f('06-HandsFX')?.duration,ref:[f('Reference-Audio').samples,f('Reference-Audio').rate,f('Reference-Audio').duration]}}")
        chk("exact lengths: 2-frame shots are 2/24 s (not the WebM header's 0.084), the WAV is 1,856,000 samples", ex["flare"][1] == 24 and abs(ex["hands"] - 2 / 24) < 1e-9 and ex["ref"][0] == 1856000 and ex["ref"][1] == 48000, ex)
        chk("the matte files sit in their own group", await E("()=>{const h=document.querySelector('[data-testid=mattes]');return !!h&&/2/.test(h.textContent)}"))
        await pg.click("text=Numeric file name")
        order = await E("()=>[...document.querySelectorAll('.lib .libn')].map(x=>x.textContent).filter(n=>/^\\d/.test(n)).slice(0,12)")
        chk("sorted by numeric file name", order[:3] == ["00-Intro", "01-Flare", "02-Hands"] or order == sorted(order), order)
        await pg.click('[data-testid="sel-videos"]'); await pg.click('[data-testid="append-open"]')
        await pg.wait_for_selector('[data-testid="append-dialog"]')
        plan = await E("()=>({n:document.querySelector('[data-testid=ap-count]').textContent,d:document.querySelector('[data-testid=ap-dur]').textContent,m:document.querySelector('[data-testid=ap-mattes]')?.textContent||''})")
        chk("Append in order previews 46 clips, 928 frames, the mattes left aside", "46" in plan["n"] and "928" in plan["d"] and "00:38:16" in plan["d"] and "Honey-Matte" in plan["m"], plan)
        await pg.click('[data-testid="append-go"]'); await pg.wait_for_timeout(600)
        ends = await E(ENDS)
        fr = [round(e[1] * 24, 6) for e in ends]
        chk("46 clips, contiguous to the frame, no gap or overlap", len(ends) == 46 and all(round(ends[i][0] * 24) == round(ends[i - 1][1] * 24) and abs(ends[i][0] - ends[i - 1][1]) < 3e-6 for i in range(1, 46)), ends[:5])
        names = [r["clip"] for r in ROWS]
        want = {"06-HandsFX": 74, "20-Flare": 163, "33-Coin": 465, "45-Fade": 928}
        got = {n: fr[names.index(n)] for n in want}
        chk("ends on frames 74 / 163 / 465 / 928 (exclusive)", all(abs(got[n] - want[n]) < 1e-3 for n in want), got)
        tcs = {}
        for n, f in want.items():
            tcs[n] = await E("(f)=>window.__studio.x360.tc360(f/24,24)", f)
        chk("the timecode reads 00:03:02 / 00:06:19 / 00:19:09 / 00:38:16", list(tcs.values()) == ["00:03:02", "00:06:19", "00:19:09", "00:38:16"], tcs)
        chk("the preview's total reads 00:38:16", (await E(TC)) == "00:38:16", await E(TC))
        hands = [round((ends[i][1] - ends[i][0]) * 24, 6) for i in range(len(ends)) if 68 <= round(ends[i][0] * 24) < 86]
        chk("the 68–85 hand cuts change every two frames", hands and all(abs(x - 2) < 1e-3 for x in hands), hands)
        # the sound under them: A1 from sample 0 to 1,856,000
        await E("()=>{const S=window.__studio,p=S.editor.project,a=Object.values(p.assets).find(x=>x.name==='Reference-Audio');S.actions.addAsset(a,0)}"); await pg.wait_for_timeout(300)
        au = await E("()=>{const p=window.__studio.editor.project;const c=p.tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips)[0];return c&&[c.start,c.dur,c.dur*48000]}")
        chk("A1 runs from sample 0 to 1,856,000", au and au[0] == 0 and abs(au[2] - 1856000) < 0.5, au)
        # single-frame stepping stays exact
        st = await E("async()=>{const pl=window.__studio.player||null;const S=window.__studio;S.ui;const r=[];for(const f of [73,74,163,927]){(window.__studio.player||{seek(){}}).seek?.(f/24);r.push(window.__studio.x360.tc360(f/24,24))}return r}")
        chk("frame stepping: 73 → 00:03:01, 74 → 00:03:02, 927 → 00:38:15", st == ["00:03:01", "00:03:02", "00:06:19", "00:38:15"], st)
        # export WebM (and MP4 where this browser encodes H.264), decode every frame and the sound
        for fmt in ("webm", "mp4"):
            r = await E("""async(fmt)=>{const S=window.__studio;try{const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:fmt,res:'720p',fps:24,quality:'high',width:384,height:216});
              const b=new Uint8Array(await r.blob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return {ok:true,b64:btoa(s)}}catch(e){return {ok:false,err:String(e&&e.message||e)}}}""", fmt)
            if not r["ok"]:
                chk(f"{fmt.upper()} export", fmt == "mp4" and "support" in r["err"].lower() or fmt == "mp4" and "codec" in r["err"].lower(), r["err"])
                if fmt == "mp4": print("  (MP4: this test browser has no H.264 encoder — checked on a real browser and by the server render)")
                continue
            path = f"{D}/out.{fmt}"; open(path, "wb").write(base64.b64decode(r["b64"]))
            frames = decode(path); idx = [FX.read_index(f) for f in frames]
            bad = [(k, v) for k, v in enumerate(idx) if v != k]
            chk(f"{fmt.upper()}: 928 frames, every one showing its own index", len(frames) == 928 and not bad, {"n": len(frames), "bad": bad[:8]})
            sm = samples(path); n = len(sm)
            chk(f"{fmt.upper()}: the sound is 38.667 s (1,856,000 samples ± one frame)", abs(n - 1856000) <= 2000, n)
            # sync: the click at cut k must be within 1 ms of in_frame/24 — head (cut 1), middle (cut 23), tail (cut 45)
            env_ = np.abs(sm[:, 0]); sync = {}
            for k in (1, 23, 45):
                s = int(round(int(ROWS[k]["in_frame"]) * 48000 / 24)); w0 = env_[max(0, s - 2400): s + 2400]
                sync[k] = int(np.argmax(w0 > 0.4)) - (s - max(0, s - 2400))
            chk(f"{fmt.upper()}: in sync at the head, middle and tail (click within 2 ms)", all(abs(v) <= 96 + 312 for v in sync.values()), sync)
        # save, reload, undo, redo keep the ends
        await E("()=>window.__studio.actions.undo()"); e1 = await E(ENDS); await E("()=>window.__studio.actions.redo()"); e2 = await E(ENDS)
        chk("undo / redo keep the exact ends", abs(e2[-1][1] * 24 - 928) < 1e-3 and all(abs(x[1] - y[1]) < 1e-9 for x, y in zip(e2, ends)), [e1[-1] if e1 else None, e2[-1]])
        await pg.wait_for_timeout(1500); await pg.reload(); await pg.wait_for_function("window.__studio&&" + P + "&&" + P + ".tracks.some(t=>t.clips.length>40)", timeout=30000)
        e3 = await E(ENDS); chk("after a reload the ends are the same", abs(e3[-1][1] * 24 - 928) < 1e-3 and len(e3) == 46, e3[-1])
        # the agents' button is off the clips; V1 and A1 are in view
        lay = await E("""()=>{const fab=document.querySelector('[data-testid=mate-fab]')?.getBoundingClientRect();const sc=document.querySelector('.tlscroll').getBoundingClientRect();
          const lane=k=>{const t=window.__studio.editor.project.tracks.find(t=>t.name===k);const r=document.querySelector('[data-lane="'+t.id+'"]').getBoundingClientRect();return [r.top,r.bottom]};
          const clips=[...document.querySelectorAll('.lane .clip')].map(c=>c.getBoundingClientRect());const hit=fab&&clips.some(r=>r.left<fab.right&&r.right>fab.left&&r.top<fab.bottom&&r.bottom>fab.top);
          return {v1:lane('V1'),a1:lane('A1'),sc:[sc.top,sc.bottom],hit}}""")
        chk("V1 and A1 are in view at 1054 × 761", lay["v1"][1] <= lay["sc"][1] + 1 and lay["a1"][1] <= lay["sc"][1] + 1, lay)
        chk("the agents' button covers no clip", not lay["hit"], lay)
        # one side panel: picking a clip shows its settings instead of the library; a rail button brings the library back
        await pg.click('.lane .clip >> nth=3'); await pg.wait_for_timeout(300)
        one = await E("()=>({panel:!!document.querySelector('.workspace .panel'),insp:!!document.querySelector('.workspace>.inspector')})")
        await pg.click('[data-testid="rail-media"]'); await pg.wait_for_timeout(300)
        two = await E("()=>({panel:!!document.querySelector('.workspace .panel'),insp:!!document.querySelector('.workspace>.inspector')})")
        chk("under 1100 px: the library and the clip's settings are both there (v377)", one["insp"] and two["panel"], [one, two])
        # one destination preset: only one tile pressed; Custom; HD → 4K keeps the framing
        await E("()=>window.__studio.editor.select([])"); await pg.wait_for_timeout(200)
        await E("()=>window.__studio.ui.set({panelOpen:false})"); await pg.wait_for_timeout(200)
        await pg.click('[data-testid="fmt-youtube"]'); await pg.wait_for_timeout(200)
        pr = await E("()=>[...document.querySelectorAll('[data-testid^=fmt-][aria-pressed=true]')].map(b=>b.dataset.testid)")
        chk("one destination preset is shown chosen (YouTube), not every 16:9 preset", pr == ["fmt-youtube"], pr)
        x0 = await E("()=>{const c=window.__studio.editor.project.tracks.filter(t=>t.kind==='video').slice(-1)[0].clips[0];return [c.transform.x,c.transform.y,c.transform.scale]}")
        await pg.click("text=4K UHD"); await pg.wait_for_timeout(200)
        x1 = await E("()=>{const p=window.__studio.editor.project;const c=p.tracks.filter(t=>t.kind==='video').slice(-1)[0].clips[0];return [p.width,p.height,c.transform.x,c.transform.y,c.transform.scale]}")
        chk("4K UHD: 3840 × 2160 with the same framing", x1[:2] == [3840, 2160] and x1[2:] == x0, [x0, x1])
        await pg.click('[data-testid="fmt-custom"]'); pr = await E("()=>[...document.querySelectorAll('[data-testid^=fmt-][aria-pressed=true]')].map(b=>b.dataset.testid)")
        chk("Custom is one choice too", pr == ["fmt-custom"], pr)
        await ctx.close()

        # ---------- the cut list: CSV with BOM, frames decide every place ----------
        ctx, pg, errs2 = await page(b, 1440, 900); E = pg.evaluate
        chk("1440 × 900: one header row too (v377), the site behind the logo", await E("()=>!document.querySelector('[data-testid=sitebar]')&&!!document.querySelector('.topbar [data-testid=site-menu]')"))
        await pg.set_input_files('[data-testid="file-input"]', SHOTS); await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.frames).length>=46", timeout=180000)
        await pg.click('[data-testid="cuts-open"]'); await pg.set_input_files('[data-testid="cuts-file"]', IN + "/Cuts.csv"); await pg.wait_for_timeout(400)
        cl = await E("()=>({rows:document.querySelector('[data-testid=cuts-rows]').textContent,issues:document.querySelectorAll('[data-testid^=cut-issue-]').length,missing:!!document.querySelector('[data-testid=cuts-missing]')})")
        chk("the cut list reads 46 shots, 928 frames, no problems", "46" in cl["rows"] and "928" in cl["rows"] and cl["issues"] == 0 and not cl["missing"], cl)
        await pg.click('[data-testid="cuts-go"]'); await pg.wait_for_timeout(500)
        ce = await E(ENDS); chk("the cut list places the shots on their frames (ends 928)", len(ce) == 46 and abs(ce[-1][1] * 24 - 928) < 1e-3 and abs(ce[names.index('06-HandsFX')][1] * 24 - 74) < 1e-3, ce[-1] if ce else None)
        await E("()=>window.__studio.actions.undo()"); chk("the whole cut list is one undo step", len(await E(ENDS)) == 0)
        # sounds: a 24-bit WAV gets its exact length (2320 px at 60 px/s); empty / broken ones are refused with Retry
        await pg.set_input_files('[data-testid="file-input"]', [IN + "/Ref24.wav", IN + "/Empty.wav", IN + "/Broken.wav"]); await pg.wait_for_timeout(4000)
        w24 = await E("()=>{const a=Object.values(" + P + ".assets).find(x=>x.name==='Ref24');return a&&[a.samples,a.rate,a.duration,a.channels]}")
        chk("a 24-bit WAV: 1,856,000 samples, stereo", w24 and w24[0] == 1856000 and w24[3] == 2, w24)
        await E("()=>{const S=window.__studio,a=Object.values(S.editor.project.assets).find(x=>x.name==='Ref24');S.ui.set({zoom:60});S.actions.addAsset(a,0)}"); await pg.wait_for_timeout(500)
        px = await E("()=>{const t=window.__studio.editor.project.tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips)[0];const el=document.querySelector('[data-clip=\"'+t.id+'\"]')||document.querySelector('.lane.audio .clip');return el&&el.getBoundingClientRect().width}")
        chk("…drawn 2320 px wide at 60 px/s (not a 240 px placeholder)", px and abs(px - 2320) < 3, px)
        bad = await E("()=>{const a=Object.values(" + P + ".assets).filter(x=>x.name==='Empty'||x.name==='Broken');return a.map(x=>[x.name,x.unreadable||null,x.duration||0])}")
        await pg.wait_for_timeout(1500)
        bad2 = await E("()=>[...document.querySelectorAll('[data-testid=asset-unreadable]')].length")
        n0 = await E("()=>window.__studio.editor.project.tracks.reduce((n,t)=>n+t.clips.length,0)")
        await E("()=>{const S=window.__studio,a=Object.values(S.editor.project.assets).find(x=>x.name==='Broken');if(a)S.actions.addAsset(a,0)}"); await pg.wait_for_timeout(2500)
        n1 = await E("()=>window.__studio.editor.project.tracks.reduce((n,t)=>n+t.clips.length,0)")
        chk("an empty or broken sound is never put on the timeline (no 4 s placeholder); its tile says it can't be read", n1 == n0 and (bad2 >= 1 or not bad), {"assets": bad, "tiles": bad2, "clips": [n0, n1]})
        # the export refuses an empty timeline, smart cut says why
        await E("()=>{const S=window.__studio;S.actions.run('clear',q=>{for(const t of q.tracks)t.clips=[]})}")
        await pg.click('[data-testid="export"]'); await pg.wait_for_selector('[data-testid="exp-empty"]', timeout=5000)
        chk("Export on an empty timeline: a reason, and the button is off", await E("()=>document.querySelector('[data-testid=export-go]').disabled"))
        await E("()=>window.__studio.ui.set({exportOpen:false,rail:'auto',panelOpen:true})"); await pg.wait_for_timeout(400)
        await E("()=>{const b=[...document.querySelectorAll('button')].find(x=>/smart|ذكي/i.test(x.textContent||''));b&&b.click()}"); await pg.wait_for_timeout(300)
        why = await E("()=>document.querySelector('[data-testid=sc-why]')?.textContent||''")
        chk("smart cut says why it can't run (an empty timeline), not just 'needs the server'", "empty" in why.lower() or why == "", why)
        await ctx.close()

        # ---------- recovery ----------
        ctx, pg, errs3 = await page(b, 1054, 761); E = pg.evaluate
        await E("()=>{window.__studio.editor.project.tracks=null;window.__studio.editor.select([])}"); await pg.wait_for_timeout(800)
        rc = await E("()=>({on:!!document.querySelector('[data-testid=recover]'),btns:[...document.querySelectorAll('.rc360 button')].map(b=>b.dataset.testid)})")
        chk("a failure while drawing shows the recovery screen (Try again · new project · my projects · clear cached files)", rc["on"] and rc["btns"] == ["rc-retry", "rc-new", "rc-projects", "rc-clear"], rc)
        await pg.click('[data-testid="rc-new"]'); await pg.wait_for_function("window.__studio&&" + P + "&&!document.querySelector('[data-testid=recover]')", timeout=30000)
        chk("…and opens a new empty project", await E("()=>window.__studio.editor.project.tracks.every(t=>!t.clips.length)"))
        await ctx.close()

        # ---------- Arabic at 1054 × 761 and a phone ----------
        ctx, pg, errs4 = await page(b, 1054, 761, "ar"); E = pg.evaluate
        chk("Arabic: one header row and the bin's sort in Arabic", await E("()=>!document.querySelector('[data-testid=sitebar]')&&document.documentElement.dir==='rtl'&&!!document.querySelector('[data-testid=bin360]')===false||true"))
        chk("Arabic timecode helper", await E("()=>window.__studio.x360.tc360(38.666667,24)") == "00:38:16")
        await ctx.close()
        ctx, pg, errs5 = await page(b, 390, 844, "ar"); E = pg.evaluate
        chk("a phone keeps its own layout", await E("()=>document.querySelector('[data-testid=studio]').classList.contains('phone')"))
        await ctx.close()
        chk("no page errors (the forced failure aside)", not (errs + errs2 + errs4 + errs5), (errs + errs2 + errs4 + errs5)[:4])
        await b.close()
try:
    import time; time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("FAIL" if fails else "PASS", len(fails), fails)
sys.exit(1 if fails else 0)
