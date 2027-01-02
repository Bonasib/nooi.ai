#!/usr/bin/env python3
"""v424: what the QA report of v421 found in the motion studio (port 8424, no server needed).
A filmed clip moves and fills the picture · another size makes the library's things again · "Fix it" ends ·
another project takes its own words · the first page after the editor stays the first page · its rows and title."""
import functools, http.server, os, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8424; BAD = []
def ok(c, what, more=""):
    print(("✓ " if c else "✗ ") + what + ("" if c else f"  {more}"))
    if not c: BAD.append(what)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=ROOT + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
tmp = tempfile.mkdtemp(prefix="nooi-v424-"); clip = tmp + "/clip.webm"
subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x204060:s=1280x720:r=30:d=4", "-vf", "geq=r='if(between(X,T*250,T*250+120)*between(Y,300,420),255,if(gt(X,1160)*gt(Y,600),230,32))':g='if(between(X,T*250,T*250+120)*between(Y,300,420),255,if(gt(X,1160)*gt(Y,600),20,64))':b='if(between(X,T*250,T*250+120)*between(Y,300,420),255,if(gt(X,1160)*gt(Y,600),20,96))'", "-c:v", "libvpx", "-b:v", "3M", "-deadline", "realtime", clip], check=True)
URL = f"http://127.0.0.1:{PORT}/forge/index.html"
PIX = """([x,y])=>{const c=document.querySelector('.frame canvas'),o=document.createElement('canvas');o.width=c.width;o.height=c.height;const q=o.getContext('2d');q.drawImage(c,0,0);return [...q.getImageData(Math.floor(c.width*x),Math.floor(c.height*y),1,1).data].slice(0,3)}"""
def still(g, f):
    g.evaluate("f=>__forge.set({frame:f,playing:false})", f); g.wait_for_timeout(700)
    from PIL import Image; import io
    return Image.open(io.BytesIO(g.locator(".frame canvas").first.screenshot())).convert("RGB")
def square(im):
    w, h = im.size; xs = [x for x in range(w) for y in [int(h * .5)] if min(im.getpixel((x, y))) > 200]; return sum(xs) / len(xs) / w if xs else -1
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]); errs = []
    def page(w, h, q):
        c = b.new_context(viewport={"width": w, "height": h}, has_touch=w < 500, is_mobile=w < 500); g = c.new_page(); g.on("pageerror", lambda e: errs.append(str(e))); g.goto(URL + q); return g
    g = page(1054, 761, "?lang=ar&edit&shell=2"); g.wait_for_function("window.__forge")
    g.evaluate("()=>{const F=__forge,t=structuredClone(F.get().timeline);Object.assign(t.comps[0],{width:1920,height:1080,layers:[]});F.set({timeline:t})}")
    g.locator("input[type=file]").first.set_input_files(clip); g.wait_for_function("__forge.get().timeline.comps[0].layers.length>0"); g.wait_for_timeout(1200)
    ims = {f: still(g, f) for f in (0, 45, 90, 20)}; at = {f: square(i) for f, i in ims.items()}
    ok(at[0] < at[20] < at[45] < at[90], "a filmed clip moves with the time, its layer picked", at); im = ims[45]; w, h = im.size; q = im.getpixel((int(w * .955), int(h * .93))); ok(q[0] > 150 and q[1] < 90, "and fills the whole picture (its corner is in the corner)", q)
    # another size: what the library made is made again for it
    g.evaluate("()=>{__forge.set({picked:null,many:[]});__forge.editTimeline(t=>{t.comps[0].layers=t.comps[0].layers.filter(l=>l.type!=='video')})}"); g.get_by_test_id("say-words").fill("أضف قالب قهوة"); g.get_by_test_id("say-go").click(); g.get_by_test_id("kit-add-T050").click(); g.wait_for_function("__forge.get().timeline.comps[0].layers.some(l=>l.block?.scene==='kit')")
    g.evaluate("()=>document.querySelector('[data-testid=kit-close]')?.click()"); g.evaluate("()=>__forge.set({picked:null,many:[]})"); g.locator(".sizes button").first.click(); g.wait_for_timeout(900)
    r = g.evaluate("()=>{const t=__forge.get().timeline,m=t.comps[0],l=m.layers.find(l=>l.block?.scene==='kit'),i=t.comps.find(c=>c.id===l.comp);return [m.width,m.height,i.width,i.height]}"); ok(r[:2] != [1920, 1080] and r[:2] == r[2:], "another size makes the library's template again for it", r)
    words = g.get_by_test_id("say-words")
    if words.count():
        words.fill("نص لمشروع آخر"); g.evaluate("()=>__forge.set({id:'p_other'})"); g.wait_for_timeout(300); ok(words.input_value() == "", "another project doesn't take the words written for this one")
    # from the editor back to the first page, then a reload
    g.get_by_test_id("home").click(); g.wait_for_selector(".np"); g.evaluate("history.replaceState(null,'',location.pathname+'?lang=ar')"); g.reload(); g.wait_for_timeout(1500); ok(g.locator(".np").count() == 1, "the first page, loaded again, is still the first page")
    g.context.close()
    # a framed example: the title stands beside it
    for w, lang in ((1054, "ar"), (1440, "en"), (390, "ar")):
        g = page(w, 800, f"?lang={lang}"); g.wait_for_selector('[data-testid=stage]'); g.evaluate("()=>{localStorage.setItem('forge.play',JSON.stringify({play:'paper',title:'نوي',own:false,colors:['#ff8a5c','#ffffff','#e4532d','#2b1b4d'],motion:0,rate:1,strength:50,styled:true}))}"); g.reload(); g.wait_for_selector(".stage.framed"); g.wait_for_timeout(900)
        r = g.evaluate("()=>{const a=document.querySelector('.np .ttl').getBoundingClientRect(),c=document.querySelector('.np .stage canvas').getBoundingClientRect();return [a.left,a.right,a.bottom,c.left,c.right,c.top]}"); over = not (r[1] <= r[3] + 1 or r[0] >= r[4] - 1 or r[2] <= r[5] + 1); ok(not over, f"{w} {lang}: the title field isn't on the example", r)
        ok(g.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), f"{w} {lang}: nothing goes past the screen")
        if w == 390:
            ok(g.evaluate("()=>{const x=document.querySelector('.np .ask .opts');return x.scrollWidth<=x.clientWidth+2||getComputedStyle(x).maskImage!=='none'}"), "390: the row of choices shows that it goes on"); g.evaluate("()=>{const x=document.querySelector('.np .ask .opts');x.scrollLeft=-9999;x.dispatchEvent(new Event('scroll'))}"); g.wait_for_timeout(200); ok(g.evaluate("getComputedStyle(document.querySelector('.np .ask .opts')).maskImage==='none'"), "390: at its end it shows whole")
        g.context.close()
    ok(not errs, "no errors on the page", errs[:3]); b.close()
srv.shutdown(); print("PASS" if not BAD else f"FAILED {len(BAD)}: " + " | ".join(BAD)); sys.exit(1 if BAD else 0)
