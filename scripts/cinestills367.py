"""v367: a still of every shot from the film set (public/cast/<id>/p-<view>.webp), drawn by the same renderer the page uses. Run after cinecast367.py.
  python3 scripts/cinestills367.py [id …]"""
import base64, functools, glob, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
PUB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public")
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
sv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=PUB)); threading.Thread(target=sv.serve_forever, daemon=True).start()
O = ["smile", "neutral", "threeq", "surprise", "closed", "ah", "front", "left", "back", "right", "photo"]; ids = sys.argv[1:] or [os.path.basename(d[:-1]) for d in sorted(glob.glob(PUB + "/cast/*/"))]
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]); p = b.new_page(); p.goto(f"http://127.0.0.1:{sv.server_port}/robots.txt")
    for i in ids:
        ks = [k for k in O if os.path.exists(f"{PUB}/cast/{i}/c-{k}.webp")]
        r = p.evaluate("""async([i,ks])=>{const M=await import('/cine367/cine.js');if(!window.C){const c=document.createElement('canvas');c.width=360;c.height=480;window.C=new M.Cine(c)}const o={};let n=0;
          for(const k of ks){const body=['front','left','back','right'].includes(k),e=await C.load({c:`/cast/${i}/c-${k}.webp`,n:`/cast/${i}/n-${k}.webp`});C.draw({a:{e,body,i:k==='photo'?0:n++,k:.42},t:22,seed:M.seedOf(i),set:M.setOf(i),still:1});o[k]=C.cv.toDataURL('image/webp',.86)}return o}""", [i, ks])
        for k, u in r.items(): open(f"{PUB}/cast/{i}/p-{k}.webp", "wb").write(base64.b64decode(u.split(",")[1]))
        print(i, len(r), flush=True)
    b.close()
