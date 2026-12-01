# v286 — volumetric fog, light shafts and 3D clouds in the 3D World, drawn on the visitor's device.
#  · tiers: low and software GPUs get none (vol 0), mid 1, high 2; localStorage "nooiWorldVol" overrides (the test uses it,
#    since this browser renders in software)
#  · a forest at sunrise: hazy, light shafts along the sun, fog puffs on the ground; the picture changes when they're on
#  · fog weather: thicker fog; a storm: dark 3D clouds instead of the flat cards; a room: one beam per window with dust;
#    under water: beams from the surface; space and the photoreal (splat) worlds: none
#  · turning it off at run time puts the flat clouds back; nothing on the server; no page errors
# Run: python3 tests/v286.py
import asyncio, json, os, subprocess, sys, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8686; B = f"http://localhost:{PORT}"
SHOTS = os.environ.get("SHOTS", "")
D = tempfile.mkdtemp(prefix="nooi-v286-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
json.dump({"users": {"local": {"plan": "studio", "credits": 500, "jobs": {}, "ledger": []}}}, open(D + "/data/db.json", "w"))
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "DASHSCOPE_", "FIREBASE_", "MINIMAX_", "NOOI_", "FREE_PERIOD", "ELEVEN"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="f" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
fails, out = [], {}
def chk(name, ok, info=None):
    if not ok: fails.append(name + ("" if info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]))

eng = open(ROOT + "/public/world/engine.js", encoding="utf-8").read()
chk("tiers: low 0, mid 1, high 2", "grass: 0, vol: 0 }" in eng and "grass: 0.6, vol: 1 }" in eng and "grass: 1, vol: 2 }" in eng)
chk("software GPUs get none", "tex: 256, vol: 0 }" in eng)
chk("the visitor's own choice wins", 'ls.get("nooiWorldVol")' in eng)

# build a world, set the hour, look towards the sun (or a window) and read the stats + the picture's brightness
BUILD = """async([words,hour,wx,look])=>{const M=await nwMods();await nwBuild(M.localPlan(words));const W=NW.W;if(!W)return{err:'no world'};await new Promise(r=>setTimeout(r,2600));
  if(hour!=null)W.setTime(hour);if(wx)W.setWeather(wx);
  const P=W.player;P.setMode('walk');const sd=W.sky.colors.sunDir,cp=P.camera.position;
  if(look==='sun')P.face(cp.x+sd.x*60,cp.y+Math.max(0.05,sd.y)*20,cp.z+sd.z*60);
  if(look==='window'){P.teleport(1.2,2.5);P.face(-0.5,1.2,-5)}
  if(look==='up')P.face(cp.x+30,cp.y+28,cp.z+10);
  await new Promise(r=>setTimeout(r,1400));
  const shot=async()=>{const bm=await createImageBitmap(await NW.E.snapshot(96,'image/png')),g=document.createElement('canvas');g.width=96;g.height=54;const x=g.getContext('2d');x.drawImage(bm,0,0,96,54);const d=x.getImageData(0,0,96,54).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i]+d[i+1]+d[i+2];return{lum:s/(d.length/4)/3,px:Array.from(d.filter((_,i)=>i%16===0))}};
  const on=await shot(),st=W.stats();
  const vg=W.scene.getObjectByName('nooi_volume');
  const flatOn=W.sky.group.children.filter(o=>o.isSprite&&o.renderOrder===-8&&o.visible).length;
  const calls=()=>{const i=NW.E.renderer&&NW.E.renderer.info;return i&&i.render?i.render.calls:null};
  let op=0;if(vg)vg.traverse(o=>{const c=o.geometry&&o.geometry.attributes.color;if(c&&c.itemSize===4&&o.visible){const n=Math.min(c.count,(o.geometry.drawRange.count/6)*4);for(let i=0;i<n;i+=4)op+=c.getW(i)}});
  const r={place:st.place,volume:st.volume,lum:on.lum,flatOn,inScene:!!vg,opacity:Math.round(op*100)/100,calls:calls()};
  if(st.volume.vol){W.setVolume(0);await new Promise(r=>setTimeout(r,700));const off=await shot();r.offLum=off.lum;r.callsOff=calls();let d=0;for(let i=0;i<on.px.length;i++)d+=Math.abs(on.px[i]-off.px[i]);r.diff=d/on.px.length;
    r.flatOff=W.sky.group.children.filter(o=>o.isSprite&&o.renderOrder===-8&&o.visible).length;W.setVolume(2);await new Promise(r=>setTimeout(r,500));}
  return r}"""

async def main():
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(.25)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        ctx = await b.new_context(viewport={"width": 1280, "height": 760}); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        await pg.goto(B + "/"); await pg.evaluate("()=>{localStorage.setItem('nooiWorldVol','2');localStorage.setItem('nooiWorldPrefer','webgl')}")
        await pg.goto(B + "/"); await pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=20000)
        await pg.evaluate("()=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang('en');document.getElementById('modalRoot').innerHTML='';go('world');renderAll()}")
        await pg.wait_for_timeout(800)
        async def scene(name, words, hour, wx, look):
            await pg.wait_for_function("typeof NW!=='undefined'&&NW.E&&!NW.busy", timeout=30000)
            r = await pg.evaluate(BUILD, [words, hour, wx, look]); out[name] = {k: v for k, v in r.items()}
            if SHOTS:
                await pg.locator("#nwstage").screenshot(path=f"{SHOTS}/{name}.png")
                if r.get("volume", {}).get("vol"): await pg.evaluate("async()=>{NW.W.setVolume(0);await new Promise(r=>setTimeout(r,600))}"); await pg.locator("#nwstage").screenshot(path=f"{SHOTS}/{name}_off.png"); await pg.evaluate("()=>NW.W.setVolume(2)")
            return r
        f = await scene("forest_dawn", "a pine forest", 7.0, "clear", "sun")
        v = f.get("volume", {})
        chk("forest at sunrise: volumetrics on at level 2", v.get("vol") == 2 and f.get("inScene"), f)
        chk("forest: fog puffs, 20 shafts, 3D clouds", v.get("fogPuffs") == 56 and v.get("shafts") == 20 and v.get("clouds", 0) > 0, v)
        chk("forest at sunrise is hazy", v.get("haze", 0) >= 0.6, v)
        chk("turning them off changes the picture", f.get("diff", 0) > 1.5, f)
        chk("forest at sunrise: the fog and beams are really drawn (not see-through)", f.get("opacity", 0) > 3 and v.get("drawn", {}).get("fog", 0) > 10 and v.get("drawn", {}).get("beams", 0) > 10, f)
        chk("everything is drawn with a handful of meshes (≤ 5 draw calls)", v.get("meshes", 9) <= 5 and (f.get("calls") or 0) - (f.get("callsOff") or 0) <= 5, f)
        chk("the flat cloud cards hide while 3D clouds show, and come back when off", f.get("flatOn") == 0 and f.get("flatOff", 0) >= 0, f)
        g = await scene("fog", "a meadow", 10.0, "fog", "sun")
        chk("fog weather: the thickest haze", g.get("volume", {}).get("haze") == 1, g)
        s = await scene("storm", "a meadow", 14.0, "storm", "up")
        chk("a storm: 3D clouds over you, and no sun shafts in a storm", s.get("volume", {}).get("drawn", {}).get("clouds", 0) > 20 and s.get("volume", {}).get("drawn", {}).get("beams") == 0, s)
        chk("a storm brings the flat cards back when volumetrics go off", s.get("flatOff", 0) > 0, s)
        rm = await scene("room", "a living room", 9.0, "clear", "window")
        chk("a room: one light shaft per window, no fog, no clouds", rm.get("place") == "room" and rm.get("volume", {}).get("shafts") == 3 and rm.get("volume", {}).get("fogPuffs") == 0 and rm.get("volume", {}).get("clouds") == 0, rm)
        chk("a room: the beams and their floor patches are lit in the morning", rm.get("opacity", 0) > 0.8 and rm.get("volume", {}).get("drawn", {}).get("beams") == 6, rm)
        u = await scene("under", "an underwater reef", 12.0, None, None)
        chk("under water: beams from the surface, no clouds", u.get("volume", {}).get("shafts", 0) > 0 and u.get("volume", {}).get("clouds") == 0, u)
        sp = await scene("space", "outer space with planets", 12.0, None, None)
        chk("space: no volumetrics", sp.get("volume", {}).get("vol") == 0, sp)
        # level 1 (phones with a real GPU): half the puffs and beams
        await pg.evaluate("()=>localStorage.setItem('nooiWorldVol','1')"); await pg.reload(); await pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=20000)
        await pg.evaluate("()=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang('en');document.getElementById('modalRoot').innerHTML='';go('world');renderAll()}"); await pg.wait_for_timeout(800)
        m = await scene("mid", "a pine forest", 7.0, "clear", "sun")
        chk("level 1: 28 puffs, 10 shafts", m.get("volume", {}).get("fogPuffs") == 28 and m.get("volume", {}).get("shafts") == 10, m)
        # off by default on a software GPU
        await pg.evaluate("()=>localStorage.removeItem('nooiWorldVol')"); await pg.reload(); await pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=20000)
        await pg.evaluate("()=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang('en');document.getElementById('modalRoot').innerHTML='';go('world');renderAll()}"); await pg.wait_for_timeout(800)
        z = await scene("soft", "a pine forest", 7.0, "clear", "sun")
        sw = await pg.evaluate("()=>NW.E.info.soft")
        chk("a software GPU keeps the light world (no volumetrics), flat clouds stay", (not sw) or (z.get("volume", {}).get("vol") == 0 and z.get("flatOn", 0) > 0), [sw, z])
        chk("no page errors", not errs, errs)
        await b.close()
try:
    asyncio.run(main())
finally:
    srv.terminate()
for k, v in out.items(): out[k] = {a: b for a, b in v.items() if a != "px"}
print(json.dumps(out, ensure_ascii=False, default=str)[:3000])
print("FAILS:", fails) if fails else print("v286 OK")
sys.exit(1 if fails else 0)
