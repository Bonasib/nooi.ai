# v287 — the 3D World's Scene studio (Higgsfield 3D Jutsu's tools on top of nooi's World):
#  · the plan keeps what you changed (edits), what you added, the camera timeline and the scene's look — checked to known lists
#  · pick by a tap, move / turn / resize by numbers (the gizmo is three.js TransformControls), copy, delete, drop to the ground,
#    undo / redo, checkpoints; shapes, lights, a camera, ready models, a .glb from your library; light level and a plain backdrop
#  · the scene chat (English and Arabic) does commands in place — the world is not built again; Ask only answers
#  · a saved world opens as you left it; the camera timeline (presets, keys) plays; exports: MP4 at the size picked, a PNG frame,
#    a .glb without the editor's helpers; Make it real with AI → Seedance 2.0 gets the recorded move with the "make it real" words
#  · the AI 3D models are kept in your library (only .glb files on this site), the Realistic look makes up to 12 things
#  · an Arabic phone: the Director's fourth tab, Studio
# A real nooi server and the stand-in engine of tests/v135.py. Run: python3 tests/v287.py
import asyncio, json, os, re, subprocess, sys, tempfile, time, urllib.request, hashlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT, KPORT = 8892, 8893; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v287-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.makedirs(D + "/eng"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x406080:s=640x360", "-frames:v", "1", D + "/eng/scene.png"], check=True)
json.dump({"users": {"local": {"plan": "studio", "planUntil": 4102444800000, "credits": 90000, "jobs": {}, "ledger": [], "posts": {}, "accounts": {}}}}, open(D + "/data/db.json", "w"))
src = open(ROOT + "/tests/v135.py", encoding="utf-8").read(); MOCK = src.split("MOCK = r'''", 1)[1].split("'''", 1)[0]; open(D + "/mock.py", "w").write(MOCK)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "DASHSCOPE_", "FIREBASE_", "MINIMAX_", "NOOI_", "FREE_PERIOD", "ELEVEN"))}
mk = subprocess.Popen([sys.executable, D + "/mock.py", str(KPORT), D + "/eng"], stdout=subprocess.DEVNULL, stderr=open(D + "/mock.log", "w"))
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, AGENTS_AUTO_LEARN="false", NV_AUTOCHECK="false",
    ENGINE134_POLL_MS="300", KIE_API_KEY="kk", KIE_BASE_URL=f"http://localhost:{KPORT}", MIRROR_MEDIA="true", FREE_PERIOD="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails, out = [], {}
def chk(name, ok, info=None):
    if not ok: fails.append(name + ("" if info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]))
stats = lambda: json.loads(urllib.request.urlopen(f"http://localhost:{KPORT}/stats").read())

# ---- 1. the plan keeps the studio's state, checked ----
NODE = """
import { cleanPlan, localPlan } from "%s/public/world/plan.js";
import { renderWords287 } from "%s/lib/world287.js";
const p = cleanPlan({ ...localPlan("a car in a park"), edits: { t3: { p: [1, 2, 3], r: [0, 1, 0], sc: [2, 2, 2] }, t9: { del: true }, "bad id": { p: [1, 1, 1] }, t4: { p: [1, "x", 3] } },
  added: [{ id: "a1", k: "shape", shape: "sphere", color: "#ff0000", p: [0, 0, 0] }, { id: "a2", k: "light", type: "spot", p: [0, 3, 0], power: 99 }, { id: "a3", k: "thing", type: "car", p: [2, 0, 2] }, { id: "a4", k: "shape", shape: "evil", p: [0, 0, 0] }, { id: "a5", k: "glb", url: "javascript:alert(1)", p: [0, 0, 0] }, { id: "a6", k: "glb", url: "/media/x.glb", p: [0, 0, 0] }, { id: "a7", k: "cam", p: [1, 2, 3], r: [0, 0, 0], fov: 400 }],
  shot: { dur: 999, keys: [{ t: 2, p: [0, 2, 8], q: [0, 0, 0, 1] }, { t: 0, p: [1, 2, 8], q: [0, 0, 0, 1] }, { t: 1, p: [1, 2, 8] }] }, look287: { light: 9, bg: "#123456" } });
console.log(JSON.stringify({ edits: p.edits, added: p.added.map((a) => [a.id, a.k, a.shape || a.type || a.url || "", a.power ?? a.fov ?? ""]), shot: [p.shot.dur, p.shot.keys.map((k) => k.t)], look: p.look287,
  words: renderWords287({ desc: "a red car in a park", part: 2, parts: 3, prev: true }) }));
""" % (ROOT, ROOT)
r = subprocess.run(["node", "--input-type=module", "-e", NODE], capture_output=True, text=True, timeout=60)
try: P = json.loads(r.stdout.strip().splitlines()[-1])
except Exception: P = {}; chk("node plan checks ran", False, (r.stdout[-300:], r.stderr[-400:]))
if P:
    out["plan"] = {k: v for k, v in P.items() if k != "words"}
    chk("edits kept: a move and a delete; bad ids and bad numbers dropped or clamped", P["edits"].get("t3") == {"p": [1, 2, 3], "r": [0, 1, 0], "sc": [2, 2, 2]} and P["edits"].get("t9") == {"del": True} and "bad id" not in P["edits"] and P["edits"].get("t4", {}).get("p") == [1, 0, 3], P["edits"])
    chk("added: shape, light (power capped), ready model, .glb on the site, camera (fov capped); unknown shape and a script URL dropped", P["added"] == [["a1", "shape", "sphere", ""], ["a2", "light", "spot", 20], ["a3", "thing", "car", ""], ["a6", "glb", "/media/x.glb", ""], ["a7", "cam", "", 120]], P["added"])
    chk("the timeline: 60 s at most, keys in time order, a key without a turn dropped", P["shot"] == [60, [0, 2]], P["shot"])
    chk("the look: light 3× at most, the backdrop colour kept", P["look"] == {"light": 3, "bg": "#123456"}, P["look"])
    w = P["words"]; chk("the 'make it real' words keep the layout and the camera move, part by part", "Make @Video1 real" in w and "same camera position, framing and camera movement" in w and "part 2 of 3" in w and "@Image1 is the last frame" in w, w[:300])

src_html = open(ROOT + "/public/index.html", encoding="utf-8").read()
chk("the Realistic look makes up to 12 AI things (was 4)", ".slice(0,12)" in src_html and "(v214) up to four real 3D things — (v287) up to twelve" in src_html)

# ---- 2. the browser ----
SETUP = "()=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang('%s');document.getElementById('modalRoot').innerHTML='';go('world');renderAll()}"
async def build(pg, words):
    await pg.wait_for_function("typeof NW!=='undefined'&&NW.E&&!NW.busy", timeout=40000)
    await pg.evaluate("async(w)=>{const M=await nwMods();await nwBuild(M.localPlan(w))}", words)
    await pg.wait_for_function("NW.W&&NW.W.editor&&!NW.busy", timeout=40000); await pg.wait_for_timeout(2800)

async def main():
    for _ in range(120):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(.25)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        await pg.goto(B + "/"); await pg.evaluate("()=>localStorage.setItem('nooiWorldPrefer','webgl')"); await pg.goto(B + "/")
        await pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
        await pg.evaluate(SETUP % "en"); await pg.wait_for_timeout(800)
        await build(pg, "a car and a bench in a park")
        await pg.click(".nw-bar [data-act=s287-side][data-v=studio]"); await pg.wait_for_timeout(400)
        side = await pg.evaluate("()=>{const s=document.querySelector('.nw287').getBoundingClientRect(),st=document.getElementById('nwstage').getBoundingClientRect(),bar=getComputedStyle(document.querySelector('.nw-bar')).display;return{x:s.left,stageRight:st.right,bar,vis:s.height>200}}")
        chk("computer: Scene studio takes the right column beside the stage (Build world steps aside)", side["vis"] and side["x"] >= side["stageRight"] and side["bar"] == "none", side)
        st = await pg.evaluate("()=>{const s=document.querySelector('.nw287');return{has:!!s,tabs:[...document.querySelectorAll('.tabs287 [role=tab]')].map(b=>b.textContent.trim()),items:NW.W.editor.items().map(i=>[i.id,i.type,i.kind])}}")
        out["studio"] = st
        chk("the Scene studio is under the world with Edit · Add · Timeline · Export", st["has"] and st["tabs"] == ["Edit", "Add", "Timeline", "Export"], st)
        car = next((i for i in st["items"] if i[1] == "car"), None); bench = next((i for i in st["items"] if i[1] == "bench"), None)
        chk("the outline lists the car and the bench", car and bench, st["items"][:12])
        # edit mode on, then a real click on the car picks it
        await pg.click(".nw287 [data-act=s287-edit]"); await pg.wait_for_timeout(500)
        await pg.evaluate("()=>{document.getElementById('main').scrollTop=0;scrollTo(0,0)}")
        xy = await pg.evaluate("""(id)=>{const W=NW.W,ed=W.editor;const T=NW.E.T,g=W.root.children.find(c=>c.userData.rec&&c.userData.rec.id===id)||W.root.children.find(c=>c.userData.id===id);
          const b=new T.Box3().setFromObject(g),v=b.getCenter(new T.Vector3());W.player.focus(v.x,v.y,v.z);W.player.orbit.dist=7;W.player.orbit.el=0.35;return new Promise(ok=>setTimeout(()=>{v.project(W.player.camera);const r=NW.E.canvas.getBoundingClientRect();ok({x:r.left+(v.x+1)/2*r.width,y:r.top+(1-v.y)/2*r.height,on:ed.on})},600))}""", car[0])
        await pg.mouse.click(xy["x"], xy["y"]); await pg.wait_for_timeout(500)
        sel = await pg.evaluate("()=>NW.W.editor.selected")
        chk("edit mode is on and a click on the car picks it", xy["on"] and sel == car[0], [xy, sel, car])
        if sel != car[0]: await pg.evaluate("(id)=>NW.W.editor.select(id)", car[0])
        await pg.wait_for_timeout(300)
        card = await pg.evaluate("()=>{const s=document.querySelector('.sel287');return s?{name:s.querySelector('b').textContent,n:s.querySelectorAll('input[type=number]').length}:null}")
        chk("the picked thing's card shows its name and five numbers", card and card["n"] == 5, card)
        # (v288) the mouse drags the gizmo's middle: the car moves, undo puts it back
        await pg.evaluate("()=>{document.getElementById('main').scrollTop=0;scrollTo(0,0);NW.W.editor.tool('translate')}"); await pg.wait_for_timeout(400)
        m0 = await pg.evaluate("(id)=>NW.W.editor.info(id).p", car[0])
        mg = await pg.evaluate("""(id)=>{const W=NW.W,T=NW.E.T,v=new T.Vector3(...W.editor.info(id).p);v.project(W.player.camera);const r=NW.E.canvas.getBoundingClientRect();return{x:r.left+(v.x+1)/2*r.width,y:r.top+(1-v.y)/2*r.height}}""", car[0])
        await pg.mouse.move(mg["x"], mg["y"]); await pg.wait_for_timeout(120); await pg.mouse.down()
        for k in range(1, 13): await pg.mouse.move(mg["x"] + k * 8, mg["y"]); await pg.wait_for_timeout(25)
        await pg.mouse.up(); await pg.wait_for_timeout(400)
        m1 = await pg.evaluate("(id)=>NW.W.editor.info(id).p", car[0])
        chk("computer (mouse): dragging the gizmo moves the car", abs(m1[0] - m0[0]) + abs(m1[2] - m0[2]) > 0.3, [m0, m1])
        await pg.click(".nw287 [data-act=s287-undo]"); await pg.wait_for_timeout(300)
        m2 = await pg.evaluate("(id)=>NW.W.editor.info(id).p", car[0])
        chk("computer: undo puts the dragged car back", abs(m2[0] - m0[0]) + abs(m2[2] - m0[2]) < 0.05, [m0, m2])
        # numbers move it; undo puts it back, redo moves it again
        x0 = await pg.evaluate("()=>NW.W.editor.info().p[0]")
        await pg.fill(".sel287 input[data-s287n=p][data-i='0']", str(round(x0 + 4, 2))); await pg.press(".sel287 input[data-s287n=p][data-i='0']", "Tab"); await pg.wait_for_timeout(300)
        mv = await pg.evaluate("(id)=>({x:NW.W.editor.info(id).p[0],ed:NW.W.plan.edits[id],saved:!!(S.world.plan.edits&&S.world.plan.edits[id]),undo:H287.undo.length})", car[0])
        chk("typing X moves the car 4 m, kept in the plan and the saved world", abs(mv["x"] - (x0 + 4)) < 0.05 and mv["ed"] and mv["saved"] and mv["undo"] >= 1, mv)
        await pg.click(".nw287 [data-act=s287-undo]"); await pg.wait_for_timeout(300)
        u = await pg.evaluate("(id)=>({x:NW.W.editor.info(id).p[0],ed:!!NW.W.plan.edits[id]})", car[0])
        await pg.keyboard.press("Control+Shift+Z"); await pg.wait_for_timeout(300)
        rdo = await pg.evaluate("(id)=>NW.W.editor.info(id).p[0]", car[0])
        chk("Undo puts the car back, Ctrl+Shift+Z moves it again", abs(u["x"] - x0) < 0.05 and not u["ed"] and abs(rdo - (x0 + 4)) < 0.05, [x0, u, rdo])
        # turn and size by numbers
        await pg.fill(".sel287 input[data-s287n=ry]", "90"); await pg.press(".sel287 input[data-s287n=ry]", "Tab")
        await pg.fill(".sel287 input[data-s287n=sc]", "150"); await pg.press(".sel287 input[data-s287n=sc]", "Tab"); await pg.wait_for_timeout(300)
        ts = await pg.evaluate("()=>{const i=NW.W.editor.info();return{ry:Math.round(i.r[1]*180/Math.PI),sc:Math.round(i.sc[0]*100)}}")
        chk("Turn 90° and Size 150% by numbers", ts["ry"] == 90 and abs(ts["sc"] - 150) <= 2, ts)
        # the gizmo is there, and while it holds the pointer the camera doesn't turn
        gz = await pg.evaluate("()=>{const sc=NW.E.scene;let tc=null;sc.traverse(o=>{if(o.isTransformControlsRoot||o.type==='TransformControlsRoot'||(o.constructor&&/TransformControls/.test(o.constructor.name)))tc=o});return{gizmo:!!tc,mode:NW.W.editor.tool287}}")
        chk("the move/turn/size gizmo is in the scene", gz["gizmo"], gz)
        await pg.click(".nw287 [data-act=s287-tool][data-v=rotate]"); await pg.wait_for_timeout(150)
        chk("the tool switch reaches the gizmo", await pg.evaluate("()=>NW.W.editor.tool287") == "rotate")
        # copy, delete, checkpoint
        n0 = await pg.evaluate("()=>NW.W.editor.items().length")
        await pg.click(".sel287 [data-act=s287-dup]"); await pg.wait_for_timeout(300)
        n1 = await pg.evaluate("()=>({n:NW.W.editor.items().length,sel:NW.W.editor.selected,added:NW.W.plan.added.map(a=>a.k+':'+(a.type||''))})")
        chk("Copy adds a second car (a ready model) and picks it", n1["n"] == n0 + 1 and n1["sel"] and n1["sel"][0] == "a" and "thing:car" in n1["added"], n1)
        await pg.click(".nw287 [data-act=s287-cp]"); await pg.wait_for_timeout(200)
        await pg.click(".sel287 [data-act=s287-del]"); await pg.wait_for_timeout(300)
        n2 = await pg.evaluate("()=>NW.W.editor.items().length")
        chk("Delete takes the copy away", n2 == n0, [n0, n2])
        await pg.click(".cps287 [data-act=s287-cpgo]"); await pg.wait_for_timeout(300)
        n3 = await pg.evaluate("()=>NW.W.editor.items().length")
        chk("the checkpoint brings the copy back", n3 == n0 + 1, [n0, n3])
        # Add tab: shapes, lights, a camera, a ready model, light level, backdrop
        await pg.click(".tabs287 [data-v=add]"); await pg.wait_for_timeout(300)
        await pg.click(".nw287 [data-act=s287-col][data-v='#e04b3c']"); await pg.click(".nw287 [data-act=s287-shape][data-v=sphere]"); await pg.wait_for_timeout(200)
        await pg.click(".tabs287 [data-v=add]"); await pg.click(".nw287 [data-act=s287-light][data-v=spot]"); await pg.wait_for_timeout(200)
        await pg.click(".tabs287 [data-v=add]"); await pg.click(".nw287 [data-act=s287-cam]"); await pg.wait_for_timeout(200)
        await pg.click(".tabs287 [data-v=add]"); await pg.click(".nw287 [data-act=s287-thing][data-v=palm]"); await pg.wait_for_timeout(300)
        ad = await pg.evaluate("""()=>{const W=NW.W,a=W.plan.added;let spot=0,helpers=0;W.root.traverse(o=>{if(o.isSpotLight)spot++;if(o.userData.helper&&o.visible)helpers++});
          return{k:a.map(x=>x.k+':'+(x.shape||x.type||'')+(x.color?':'+x.color:'')),spot,helpers,ready:document.querySelectorAll('.nw287 .ready287 .t287').length}}""")
        chk("a red sphere, a spot light (a real light), a camera and a palm are in; helpers show while editing", any(x.startswith("shape:sphere:#e04b3c") for x in ad["k"]) and "light:spot:#fff1d6" in ad["k"] and any(x.startswith("cam") for x in ad["k"]) and any(x.startswith("thing:palm") for x in ad["k"]) and ad["spot"] >= 1 and ad["helpers"] >= 2 and ad["ready"] >= 60, ad)
        await pg.click(".tabs287 [data-v=add]"); await pg.wait_for_timeout(200)
        await pg.evaluate("()=>{const r=document.querySelector('[data-s287look=light]');r.value='1.6';r.dispatchEvent(new Event('input',{bubbles:true}))}")
        sun0 = await pg.evaluate("()=>NW.W.sky.sun.intensity")
        await pg.click(".nw287 [data-act=s287-bg][data-v='#0b0c0e']"); await pg.wait_for_timeout(300)
        lk = await pg.evaluate("()=>({look:NW.W.plan.look287,bg:NW.E.scene.background&&NW.E.scene.background.getHexString(),dome:NW.W.sky.dome.visible})")
        chk("light level and a plain backdrop", lk["look"]["light"] == 1.6 and lk["bg"] == "0b0c0e" and not lk["dome"] and sun0 > 0, lk)
        await pg.click(".nw287 [data-act=s287-bg][data-v='']"); await pg.wait_for_timeout(200)
        # the scene chat: English and Arabic, done in place (no new world)
        await pg.click(".tabs287 [data-v=edit]"); await pg.wait_for_timeout(200)
        wid = await pg.evaluate("()=>{window.__w287=NW.W;return NW.W.plan.seed}")
        bx0 = await pg.evaluate("(id)=>NW.W.editor.info(id).p",  bench[0])
        async def say(t):
            await pg.fill("#s287q", t); await pg.press("#s287q", "Enter"); await pg.wait_for_timeout(900)
            return await pg.evaluate("()=>NW.say287")
        s1 = await say("move the bench up 2 m")
        bx1 = await pg.evaluate("(id)=>NW.W.editor.info(id).p", bench[0])
        chk("chat: 'move the bench up 2 m' lifts the bench 2 m", abs(bx1[1] - bx0[1] - 2) < 0.05, [bx0, bx1, s1])
        s2 = await say("add a blue cube")
        s3 = await say("make it night")
        nt = await pg.evaluate("()=>({cube:NW.W.plan.added.some(a=>a.shape==='box'&&a.color==='#3a7bd5'),time:NW.W.plan.time})")
        chk("chat: 'add a blue cube' and 'make it night'", nt["cube"] and nt["time"] >= 20, [nt, s2, s3])
        s4 = await say("احذف المقعد")
        gone = await pg.evaluate("(id)=>!NW.W.editor.items().some(i=>i.id===id)", bench[0])
        chk("chat in Arabic: 'احذف المقعد' removes the bench", gone, s4)
        s5 = await say("fly to the moon please")
        chk("chat says plainly what it couldn't do", "couldn't do" in (s5 or ""), s5)
        same = await pg.evaluate("()=>NW.W===window.__w287")
        chk("nothing was built again", same)
        await pg.click(".seg287 [data-act=s287-ask][data-v='1']"); await pg.wait_for_timeout(200)
        s6 = await say("how many things are here?")
        chk("Ask only answers", "things in this scene" in (s6 or "") and await pg.evaluate("()=>NW.W===window.__w287"), s6)
        await pg.click(".seg287 [data-act=s287-ask][data-v='0']")
        # the world's own prompt box does a short command in place too
        await pg.evaluate("()=>{S.world.prompt='add a red cone';const t=document.getElementById('nwprompt');if(t)t.value='add a red cone';return nwGo()}"); await pg.wait_for_timeout(800)
        chk("the world's prompt box: 'add a red cone' is done in place", await pg.evaluate("()=>NW.W===window.__w287&&NW.W.plan.added.some(a=>a.shape==='cone')"))
        # the timeline: a ready move, play, keys
        await pg.click(".tabs287 [data-v=time]"); await pg.wait_for_timeout(200)
        await pg.click(".nw287 [data-act=s287-pre][data-v=orbit]"); await pg.wait_for_timeout(300)
        await pg.evaluate("()=>{const r=document.querySelector('[data-s287dur]');r.value='3';r.dispatchEvent(new Event('input',{bubbles:true}))}"); await pg.wait_for_timeout(500)
        sh = await pg.evaluate("()=>({n:NW.W.plan.shot.keys.length,dur:NW.W.plan.shot.dur,last:NW.W.plan.shot.keys.at(-1).t,saved:!!S.world.plan.shot})")
        chk("Orbit makes 9 keys; the length moves them with it", sh["n"] == 9 and sh["dur"] == 3 and abs(sh["last"] - 3) < 0.01 and sh["saved"], sh)
        cams = await pg.evaluate("()=>{const ed=NW.W.editor,c=NW.W.player.camera;ed.drive(0);const a=c.position.clone();ed.drive(1.5);const b=c.position.clone();return{d:a.distanceTo(b),mode:NW.W.player.mode}}")
        chk("the timeline moves the camera", cams["d"] > 1 and cams["mode"] == "cine", cams)
        await pg.click(".nw287 [data-act=s287-play]"); await pg.wait_for_timeout(3600)
        chk("Play runs to the end and stops", await pg.evaluate("()=>!TL287.play&&TL287.t>=2.9"))
        # export: MP4 at 720p (16:9 → 1280×720), a PNG frame, a .glb without helpers
        await pg.click(".tabs287 [data-v=out]"); await pg.click(".nw287 [data-act=s287-size][data-v='720']"); await pg.wait_for_timeout(200)
        async with pg.expect_download(timeout=90000) as dl: await pg.click(".nw287 [data-act=s287-mp4]")
        d = await dl.value; path = D + "/scene.mp4"; await d.save_as(path)
        pr = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,width,height:format=duration", "-of", "json", path], capture_output=True, text=True)
        try: pj = json.loads(pr.stdout); v = pj["streams"][0]; dur = float(pj["format"]["duration"])
        except Exception: v, dur = {}, 0
        out["mp4"] = [v, dur, d.suggested_filename]
        chk("Video · MP4: 1280×720 H.264, about the timeline's 3 s", v.get("codec_name") == "h264" and v.get("width") == 1280 and v.get("height") == 720 and 2.2 < dur < 4.5 and d.suggested_filename.endswith(".mp4"), out["mp4"])
        async with pg.expect_download(timeout=30000) as dl2: await pg.click(".nw287 [data-act=s287-png]")
        d2 = await dl2.value; chk("Frame · PNG", d2.suggested_filename.endswith(".png"))
        gl = await pg.evaluate("""async()=>{const b=await NW.W.exportGLB();let vis=0;NW.W.root.traverse(o=>{if(o.userData.helper&&o.visible)vis++});const t=new TextDecoder().decode(new Uint8Array(await b.arrayBuffer()).slice(20,20+Math.min(400000,b.size-20)));return{size:b.size,helperNames:/nooi_helpers287/.test(t),vis}}""")
        chk("3D scene · .glb leaves the editor's helpers out", gl["size"] > 5000 and not gl["helperNames"], gl)
        # Make it real with AI: the move recorded, priced, sent to Seedance 2.0 with the "make it real" words
        await pg.click(".nw287 [data-act=s287-real]")
        await pg.wait_for_function("OUT287.q||(!OUT287.busy&&document.querySelector('.nw287 [data-act=s287-real]'))", timeout=120000); await pg.wait_for_timeout(300)
        q = await pg.evaluate("()=>OUT287.q")
        chk("Record & price: the AI is ready and the price is shown", q and q.get("ready") and q.get("total", -1) >= 0 and q.get("secs", 0) >= 4 and not q.get("short"), q)
        if q and q.get("ready") and not q.get("short"):
            await pg.click(".nw287 [data-act=s287-realgo]"); await pg.wait_for_timeout(1500)
            jid = await pg.evaluate("()=>{const j=S.jobs.filter(x=>x.meta&&x.meta.render287).at(-1);return j&&(j.remote||j.id)}")
            t0 = time.time(); reqs = []
            while time.time() - t0 < 120:
                reqs = [x for x in stats()["reqs"] if x["body"].get("input", {}).get("reference_video_urls")]
                if reqs: break
                time.sleep(1)
            pr0 = (reqs[0]["body"]["input"].get("prompt") if reqs else "") or ""
            chk("Seedance 2.0 got the recorded move as @Video1 with the 'make it real' words and the scene", reqs and reqs[0]["body"].get("model", "").startswith("bytedance/seedance-2") and "Make @Video1 real" in pr0 and "car" in pr0.lower(), [jid, pr0[:300]])
        # the saved world opens as you left it
        await pg.evaluate("async()=>{await nwBuild(S.world.plan)}"); await pg.wait_for_function("NW.W&&NW.W.editor&&!NW.busy", timeout=40000); await pg.wait_for_timeout(1200)
        rb = await pg.evaluate("(id)=>{const ed=NW.W.editor,i=ed.info(id);return{car:i&&i.p,added:NW.W.plan.added.length,bench:ed.items().some(x=>x.type==='bench'),shot:NW.W.plan.shot&&NW.W.plan.shot.keys.length,night:NW.W.plan.time>=20}}", car[0])
        chk("built again from the saved plan: the moved car, what was added, the bench still gone, the timeline, the night", rb["car"] and abs(rb["car"][0] - (x0 + 4)) < 0.05 and rb["added"] >= 5 and not rb["bench"] and rb["shot"] == 9 and rb["night"], rb)
        # the library: a .glb on this site is kept; anything else is refused
        lib = await pg.evaluate("""async()=>{const b=await NW.W.exportGLB();const up=await API.upload(new File([b],'thing.glb',{type:'model/gltf-binary'}),'thing.glb');
          const ok=await API.req('/v1/world/library',{json:{key:'a red car',name:'Red car',url:up.url}});let bad=null;try{await API.req('/v1/world/library',{json:{key:'x',name:'x',url:'https://evil.example/x.glb'}})}catch(e){bad=e.status||String(e)}
          const l=await lib287(true);return{ok:!!ok.ok,bad,n:l.length,url:up.url}}""")
        chk("the library keeps a .glb on this site and refuses anything else", lib["ok"] and lib["n"] == 1 and lib["bad"] in (400, "400") or (lib["ok"] and lib["n"] == 1 and lib["bad"]), lib)
        await pg.click(".tabs287 [data-v=add]"); await pg.wait_for_timeout(500)
        await pg.click(".nw287 [data-act=s287-lib]"); await pg.wait_for_timeout(1500)
        g = await pg.evaluate("()=>{const a=NW.W.plan.added.filter(x=>x.k==='glb');return{n:a.length,name:a.at(-1)&&a.at(-1).name}}")
        chk("a model from your library goes into the scene", g["n"] >= 1 and g["name"] == "Red car", g)
        chk("no page errors (desktop)", not errs, errs)
        # ---- an Arabic phone: the Director's fourth tab ----
        ph = await b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); pp = await ph.new_page(); perr = []
        pp.on("pageerror", lambda e: perr.append(str(e)[:300]))
        await pp.goto(B + "/"); await pp.evaluate("()=>localStorage.setItem('nooiWorldPrefer','webgl')"); await pp.goto(B + "/")
        await pp.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
        await pp.evaluate(SETUP % "ar"); await pp.wait_for_timeout(800)
        await build(pp, "سيارة في حديقة")
        await pp.click("[data-act=nw215-tab][data-v=studio]"); await pp.wait_for_timeout(400)
        ar = await pp.evaluate("()=>{const s=document.querySelector('.nw287'),r=s&&s.getBoundingClientRect();return{vis:!!r&&r.height>100&&getComputedStyle(s).display!=='none',tabs:[...document.querySelectorAll('.tabs287 [role=tab]')].map(b=>b.textContent.trim()),bar:getComputedStyle(document.querySelector('.nw-bar')).display,over:document.documentElement.scrollWidth-innerWidth,tab:[...document.querySelectorAll('[data-act=nw215-tab]')].map(b=>b.textContent.trim())}}")
        chk("Arabic phone: the fourth tab 'استوديو' shows the studio in Arabic, the scene panel steps aside, nothing sideways", ar["vis"] and ar["tabs"] == ["تعديل", "إضافة", "الخط الزمني", "تصدير"] and ar["bar"] == "none" and ar["over"] <= 1 and "استوديو" in ar["tab"], ar)
        await pp.click(".nw287 [data-act=s287-edit]"); await pp.wait_for_timeout(300)
        await pp.fill("#s287q", "أضف مكعباً أحمر"); await pp.press("#s287q", "Enter"); await pp.wait_for_timeout(900)
        chk("Arabic chat on the phone: 'أضف مكعباً أحمر' adds a red cube", await pp.evaluate("()=>NW.W.plan.added.some(a=>a.shape==='box'&&a.color==='#e04b3c')"), await pp.evaluate("()=>NW.say287"))
        # (v288) real touches on the phone: a tap on the car picks it, a finger on the gizmo's middle drags it
        cdp = await ph.new_cdp_session(pp)
        async def touch(kind, x, y):
            await cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [] if kind == "touchEnd" else [{"x": x, "y": y, "id": 1}]})
        pcar = await pp.evaluate("()=>(NW.W.editor.items().find(i=>i.type==='car')||{}).id")
        await pp.evaluate("()=>{const s=document.getElementById('nwstage');s.scrollIntoView({block:'start'});}"); await pp.wait_for_timeout(300)
        pxy = await pp.evaluate("""(id)=>{const W=NW.W,T=NW.E.T,g=W.root.children.find(c=>c.userData.rec&&c.userData.rec.id===id)||W.root.children.find(c=>c.userData.id===id);
          const b=new T.Box3().setFromObject(g),v=b.getCenter(new T.Vector3());W.player.focus(v.x,v.y,v.z);W.player.orbit.dist=7;W.player.orbit.el=0.35;
          return new Promise(ok=>setTimeout(()=>{v.project(W.player.camera);const r=NW.E.canvas.getBoundingClientRect();ok({x:r.left+(v.x+1)/2*r.width,y:r.top+(1-v.y)/2*r.height,on:W.editor.on})},700))}""", pcar)
        await touch("touchStart", pxy["x"], pxy["y"]); await pp.wait_for_timeout(60); await touch("touchEnd", 0, 0); await pp.wait_for_timeout(500)
        psel = await pp.evaluate("()=>NW.W.editor.selected")
        stay = await pp.evaluate("()=>NW.E.canvas.getBoundingClientRect().top")
        chk("phone: picking a thing keeps the stage on the screen (the page doesn't jump to the chat box)", stay > -50, stay)
        chk("phone (touch): a tap on the car picks it", pxy["on"] and psel == pcar, [pxy, psel, pcar])
        if psel != pcar: await pp.evaluate("(id)=>NW.W.editor.select(id)", pcar)
        await pp.evaluate("()=>NW.W.editor.tool('translate')"); await pp.wait_for_timeout(500)
        p0 = await pp.evaluate("(id)=>NW.W.editor.info(id).p", pcar)
        gxy = await pp.evaluate("""(id)=>{const W=NW.W,T=NW.E.T,v=new T.Vector3(...W.editor.info(id).p);v.project(W.player.camera);const r=NW.E.canvas.getBoundingClientRect();return{x:r.left+(v.x+1)/2*r.width,y:r.top+(1-v.y)/2*r.height}}""", pcar)
        await touch("touchStart", gxy["x"], gxy["y"])
        gz = await pp.evaluate("()=>{const t=NW.W.editor.gizmo;return t?{axis:t.axis,drag:t.dragging}:null}")
        chk("phone (touch): the finger takes hold of the gizmo", gz and gz["drag"], gz)
        for k in range(1, 13): await touch("touchMove", gxy["x"] + k * 7, gxy["y"]); await pp.wait_for_timeout(30)
        await touch("touchEnd", 0, 0); await pp.wait_for_timeout(500)
        p1 = await pp.evaluate("(id)=>NW.W.editor.info(id).p", pcar)
        moved = abs(p1[0] - p0[0]) + abs(p1[2] - p0[2])
        chk("phone (touch): a finger on the gizmo moves the car, the view doesn't turn", moved > 0.3, [p0, p1])
        await pp.click(".nw287 [data-act=s287-undo]"); await pp.wait_for_timeout(300)
        p2 = await pp.evaluate("(id)=>NW.W.editor.info(id).p", pcar)
        chk("phone (touch): undo puts it back", abs(p2[0] - p0[0]) + abs(p2[2] - p0[2]) < 0.05, [p0, p2])
        if os.environ.get("SHOTS"):
            await pg.screenshot(path=os.environ["SHOTS"] + "/desk.png", full_page=False); await pp.screenshot(path=os.environ["SHOTS"] + "/phone.png")
        chk("no page errors (phone)", not perr, perr)
        await b.close()
try:
    asyncio.run(main())
except Exception as e:
    fails.append('crashed: ' + str(e)[:400])
finally:
    srv.terminate(); mk.terminate()
print(json.dumps(out, ensure_ascii=False, default=str)[:2500])
print("FAILS:", fails) if fails else print("v287 OK")
sys.exit(1 if fails else 0)
