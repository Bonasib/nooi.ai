"""v404: a rebuilt film taken apart by its materials (skin, hair, cloth found by themselves; a thing touched and followed), and a video's sounds
found, named and replaced by ours. Everything on the device. Port 8404. Run: python3 tests/v404.py"""
import functools, http.server, os, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright
PORT = int(os.environ.get("PORT", "8404")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript", ".wasm": "application/wasm"}
    def translate_path(self, p):
        q = p.split("?")[0]
        return R + "/node_modules/onnxruntime-web/dist/" + q[12:] if q.startswith("/vendor/ort/") else super().translate_path(p)
    def log_message(self, *a): pass
V = tempfile.mkdtemp() + "/ref.webm"; S = R + "/public/sfx368/"
# a person, a shining ball that crosses the picture, glass breaking and a shutter
subprocess.run(["ffmpeg", "-v", "error", "-y", "-loop", "1", "-t", "2", "-i", R + "/public/cast/lucia/face.jpg", "-f", "lavfi", "-t", "2", "-i", "color=c=0x2a50c8:s=70x70:r=24,format=rgba,geq=r='90+120*exp(-((X-24)^2+(Y-22)^2)/160)':g='120+110*exp(-((X-24)^2+(Y-22)^2)/160)':b='190+65*exp(-((X-24)^2+(Y-22)^2)/160)':a='255*lt((X-35)^2+(Y-35)^2,1100)'", "-i", S + "glass-break.mp3", "-i", S + "camera.mp3", "-filter_complex", "[0]scale=360:360,fps=24[a];[a][1]overlay=x=20+t*50:y=275[v];[2]adelay=500:all=1[p];[3]adelay=1500:all=1[q];[p][q]amix=inputs=2:normalize=0:duration=longest,atrim=0:2[s]", "-map", "[v]", "-map", "[s]", "-t", "2", "-c:v", "libvpx-vp9", "-b:v", "1500k", "-c:a", "libopus", V], check=True)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
T = "__forge.get().timeline"; LS = T + ".comps[0].layers"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, size in (("en", (1360, 860)), ("ar", (390, 844))):
        if os.environ.get("ONLY") and os.environ["ONLY"] != lang: continue
        g = b.new_context(viewport={"width": size[0], "height": size[1]}).new_page(); errs = []; g.on("pageerror", lambda e: errs.append(str(e))); out = []; g.on("request", lambda r: out.append(r.url) if "127.0.0.1" not in r.url and not r.url.startswith(("blob:", "data:")) else None); g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?edit&lang={lang}"); g.wait_for_function("window.__forge")
        shot = lambda n: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v404-{lang}-{n}.png")
        g.get_by_test_id("add-rebuild").click(); g.get_by_test_id("rb-input").set_input_files(V); g.wait_for_function(f"{T}.assets.length===1", timeout=20000); g.get_by_test_id("rb-fine" if lang == "en" else "rb-sketch").click(); g.get_by_test_id("rb-as-made").click(); c = g.get_by_test_id("teach-pic"); g.wait_for_function("document.querySelector('[data-testid=teach-pic]')?.width>300", timeout=20000)
        g.get_by_test_id("mat-metal").click(); c.scroll_into_view_if_needed(); r = c.bounding_box(); c.click(position={"x": r["width"] * 55 / 360, "y": r["height"] * 310 / 360}); g.wait_for_function("document.querySelectorAll('[data-testid=taught] li').length===1", timeout=90000); ok(True, lang + ": the ball is outlined by one touch"); shot("teach"); w = g.evaluate("document.documentElement.scrollWidth-innerWidth"); ok(w <= 0, lang + ": the dialog fits", w)
        g.get_by_test_id("rb-go").click(); g.get_by_test_id("rb-score").wait_for(timeout=240000); shot("report"); L = g.evaluate(LS + ".filter(l=>l.type==='painting').map(l=>({name:l.name,parts:l.parts}))"); P = [l["parts"][0] for l in L]; ok({"backdrop", "skin", "hair", "metal"} <= set(P), lang + ": layers of skin, hair and metal", P); share = {x.split("\n")[0]: x for x in g.locator("[data-testid=rb-layers] li").all_inner_texts()}; print("       ", share)
        cover = [q for l in L for q in l["parts"]]; ok(sorted(cover) == sorted(set(cover)) and len(cover) == 14, lang + ": together they are the whole picture", cover)
        # each layer alone: the skin is on the face, the metal goes with the ball to the end of the shot
        g.get_by_test_id("rb-light").click(); ok(g.evaluate(LS + ".find(l=>l.parts?.[0]==='metal').relief") > .3 and g.evaluate(LS + ".find(l=>l.parts?.[0]==='metal').effects.some(e=>e.type==='shine')"), lang + ": metal gets its light"); g.evaluate("__forge.undo()"); g.get_by_test_id("rb-close").click()
        lum = """async(part,f)=>{const S=__forge,c=S.get().timeline.comps[0];S.editTimeline(t=>{for(const l of t.comps[0].layers)l.enabled=l.parts?.[0]===part});S.set({frame:f,picked:null});await new Promise(r=>setTimeout(r,1800));const v=document.querySelector('[data-testid=canvas]'),o=new OffscreenCanvas(v.width,v.height),x=o.getContext('2d');x.drawImage(v,0,0);const k=Math.min(v.width,v.height),X=(v.width-k)/2,Y=(v.height-k)/2,d=x.getImageData(X,Y,k,k).data;let n=0,sx=0,sy=0;const z=x.getImageData(X+1,Y+1,1,1).data;for(let y=0;y<k;y+=2)for(let u=0;u<k;u+=2){const i=((y|0)*(k|0)+u)*4;if(Math.abs(d[i]-z[0])+Math.abs(d[i+1]-z[1])+Math.abs(d[i+2]-z[2])>40){n++;sx+=u/k;sy+=y/k}}return [n/(k*k/4),sx/n,sy/n]}"""
        if True:
            j = lambda part, f: g.evaluate("([p,f])=>(" + lum + ")(p,f)", [part, f]); fps = g.evaluate(T + ".comps[0].fps"); m0, m1, s = j("metal", 4), j("metal", int(fps * 1.8)), j("skin", 4); shot("skin"); j("hair", 4); shot("hair"); j("metal", int(fps * 1.8)); shot("metal"); ok(m0[0] < .12 and .75 < m0[2] < .95, lang + ": the metal layer is the ball only", m0); ok(m1[1] - m0[1] > .08, lang + ": and it is followed to the end", (m0, m1)); ok(.05 < s[0] < .6 and .25 < s[1] < .75, lang + ": the skin layer is the face", s); g.evaluate("__forge.editTimeline(t=>{for(const l of t.comps[0].layers)l.enabled=true})")
        # its sounds
        g.get_by_test_id("add-sound").click(); g.get_by_test_id("tab-heard").click(); g.get_by_test_id("heard-go").click(); g.get_by_test_id("heard-list").wait_for(timeout=60000); shot("heard"); t = g.locator("[data-testid=heard-one]").all_inner_texts(); v = g.evaluate("[...document.querySelectorAll('[data-testid=heard-one]')].map(l=>[l.querySelector('small').textContent,l.querySelector('select').value,l.querySelector('input').checked])"); print("       ", v); at = {q[1]: float(q[0].strip("s")) for q in v}; ok(abs(at.get("glass-break", 9) - .5) < .09, lang + ": the glass is found where it breaks", v); ok(any(abs(float(q[0].strip("s")) - 1.55) < .25 for q in v), lang + ": and the shutter", v); w = g.evaluate("document.documentElement.scrollWidth-innerWidth"); ok(w <= 0, lang + ": the list fits", w)
        g.get_by_test_id("heard-lay").click(); g.get_by_test_id("heard-done").wait_for(timeout=20000); A = g.evaluate(T + ".audio"); mine = [a for a in A if a["id"].startswith("heard-")]; orig = [a for a in A if not a["id"].startswith("heard-")]; ok(any(a["asset"] == "sfx_glass-break" for a in mine) and orig and orig[0]["gainDb"] == -14, lang + ": ours are laid, the video's own is quieter", A)
        ok(not errs, lang + ": no page errors", errs[:2]); ok(not out, lang + ": nothing left the device", out[:2])
    b.close()
print("FAILED: " + ", ".join(bad) if bad else "all ok"); sys.exit(bool(bad))
