# v332: what rebuilding the owner's seven reference ads in nooi Studio showed was missing — a picture placed small (a card, a
# photo in a collage) gets rounded corners and a soft shadow under it; *words between stars* drawn in an accent colour (one
# title, two colours: "See what your friends are *making*"); a title placed by its start / end edge (a label beside a picture,
# whatever its length, mirrored in Arabic); the AI prompt motion graphic gets a picker next to its "+" ("Agent 1 ▾").
import asyncio, json, os, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8832; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v332-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for n, c in [("white", "white"), ("red", "0xff2020")]:
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={c}:s=800x600:rate=1:duration=1", "-frames:v", "1", f"{M}/{n}.png"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_", "MINIMAX_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
# the preview's pixel at frame fractions (x, y from the top-left)
PX = "([x,y])=>{const c=document.querySelector('[data-testid=preview]');const g=document.createElement('canvas');g.width=c.width;g.height=c.height;const q=g.getContext('2d');q.drawImage(c,0,0);return [...q.getImageData(Math.min(c.width-1,Math.floor(c.width*x)),Math.min(c.height-1,Math.floor(c.height*y)),1,1).data].slice(0,3)}"
# a row of the preview at height y: [x fraction, r, g, b] for every 1/200 of the width
ROW = "(y)=>{const c=document.querySelector('[data-testid=preview]');const g=document.createElement('canvas');g.width=c.width;g.height=c.height;const q=g.getContext('2d');q.drawImage(c,0,0);const d=q.getImageData(0,Math.floor(c.height*y),c.width,1).data,o=[];for(let i=0;i<200;i++){const x=Math.floor(c.width*i/200);o.push([i/200,d[x*4],d[x*4+1],d[x*4+2]])}return o}"
async def frame(pg, t=0.5):
    await pg.evaluate("(t)=>window.__studio.player.seek(t)", t); await pg.wait_for_timeout(900)
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/white.png", f"{M}/red.png"])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.w).length>=2", timeout=60000)
    # a white page, a small red picture on it with rounded corners and a shadow
    await E("""()=>{const S=window.__studio,A=S.actions,p=S.editor.project,as=Object.values(p.assets);const W=as.find(a=>a.name==='white'),R=as.find(a=>a.name==='red');
      const vs=p.tracks.filter(t=>t.kind==='video');A.addAsset(W,0,vs[vs.length-1].id);A.addAsset(R,0,vs[0].id);
      A.run('setup',(q)=>{const tr=q.tracks.filter(t=>t.kind==='video');const r=tr[0].clips[0];r.transform.scale=0.4;r.effects=[{id:'e1',type:'roundPic',enabled:true,params:{amount:0.5}},{id:'e2',type:'dropShadow',enabled:true,params:{amount:1}}];});
      S.editor.select([]);S.ui.set({panelOpen:false})}""")
    await frame(pg)
    box = await E("()=>{const S=window.__studio,p=S.editor.project,r=p.tracks.filter(t=>t.kind==='video')[0].clips[0];const a=p.assets[r.asset];const k=Math.min(p.width/a.w,p.height/a.h)*r.transform.scale;return {w:a.w*k/p.width,h:a.h*k/p.height}}")
    l, t_, r_, b_ = 0.5 - box["w"] / 2, 0.5 - box["h"] / 2, 0.5 + box["w"] / 2, 0.5 + box["h"] / 2
    corner = await E(PX, [l + 0.004, t_ + 0.006]); mid = await E(PX, [0.5, 0.5]); edge = await E(PX, [0.5, t_ + 0.01])
    chk(f"[{lang} {w}] rounded picture: the corner is cut away (the page shows), the middle and the edge's middle are the picture", min(corner) > 150 and mid[0] > 200 and mid[1] < 80 and edge[0] > 200 and edge[1] < 80, {"corner": corner, "mid": mid, "edge": edge, "box": box})
    below = await E(PX, [0.5, b_ + 0.03]); above = await E(PX, [0.5, t_ - 0.03]); far = await E(PX, [0.2, 0.05])
    chk(f"[{lang} {w}] drop shadow: darker just under the picture than just above it, the page far away untouched", sum(below) < sum(above) - 30 and min(far) > 240, {"below": below, "above": above, "far": far})
    # the shadow and the corners go when the effects are turned off
    await E("()=>window.__studio.actions.run('off',(q)=>{q.tracks.filter(t=>t.kind==='video')[0].clips[0].effects=[]})"); await frame(pg)
    corner0 = await E(PX, [l + 0.004, t_ + 0.006]); below0 = await E(PX, [0.5, b_ + 0.03])
    chk(f"[{lang} {w}] without the effects the corner is the picture's and there is no shadow", corner0[0] > 200 and corner0[1] < 80 and min(below0) > 240, {"corner": corner0, "below": below0})
    # accent words: one title, white and green
    await E("""()=>{const S=window.__studio,p=S.editor.project;S.actions.run('text',(q)=>{for(const t of q.tracks)if(t.kind==='video')t.clips=[];q.background='#000000';
      const tt=q.tracks.find(t=>t.kind==='text');tt.clips=[S.core.textClip('AAAA *WWWW*',0,{dur:3,animIn:{type:'none',dur:0},animOut:{type:'none',dur:0},style:{...S.core.textClip('x',0).style,font:'Inter',size:0.12,weight:900,color:'#ffffff',shadow:null,accent:'#00ff00'}})];})}""")
    await frame(pg)
    row = await E(ROW, 0.5)
    lit = [p for p in row if max(p[1:]) > 150]; white = [p[0] for p in lit if p[1] > 150 and p[3] > 150]; green = [p[0] for p in lit if p[2] > 150 and p[1] < 120 and p[3] < 120]
    chk(f"[{lang} {w}] accent words: the plain word is white, the starred one green, after it — the stars are not drawn", white and green and max(white) < min(green), {"white": white[:3] + white[-3:], "green": green[:3] + green[-3:]})
    plain = await E("()=>{const S=window.__studio;S.actions.run('no accent',(q)=>{const c=q.tracks.find(t=>t.kind==='text').clips[0];c.style.accent=null;});return 1}"); await frame(pg)
    row2 = await E(ROW, 0.5); g2 = [p for p in row2 if p[2] > 150 and p[1] < 120 and p[3] < 120]
    chk(f"[{lang} {w}] without an accent colour the stars are ordinary letters and nothing is green", not g2, len(g2))
    # anchored by its start edge: the text starts at its place (the middle of the frame here) and runs right (left in Arabic)
    for word, rtl in [("ABCDEF", False), ("مرحبا بكم", True)]:
        await E("""(w)=>{const S=window.__studio;S.actions.run('anchor',(q)=>{const c=q.tracks.find(t=>t.kind==='text').clips[0];c.text=w;c.style.accent=null;c.style.anchor='start';c.transform.x=0;});}""", word); await frame(pg)
        row3 = await E(ROW, 0.5); xs = [p[0] for p in row3 if max(p[1:]) > 150]
        ok = xs and (min(xs) >= 0.49 if not rtl else max(xs) <= 0.51) and (max(xs) > 0.6 if not rtl else min(xs) < 0.4)
        chk(f"[{lang} {w}] anchored by its start: {'Arabic runs left' if rtl else 'Latin runs right'} from its place", ok, {"min": min(xs) if xs else None, "max": max(xs) if xs else None})
    # the Inspector has the controls (on a computer, where it is always open)
    if w > 500:
     await E("()=>{const S=window.__studio,c=S.editor.project.tracks.find(t=>t.kind==='text').clips[0];S.editor.select([c.id]);S.ui.set({inspector:'text'})}"); await pg.wait_for_timeout(400)
     has = await E("()=>!!document.querySelector('[data-testid=text-accent-on]')")
     chk(f"[{lang} {w}] the title's settings have accent words and place-by", has, has)
    # the AI prompt motion graphic draws its picker next to the +
    diff = await E("""()=>{const M=window.__studio.motion,T=M.templateOf('pr-prompt');const draw=(chip)=>{const c=document.createElement('canvas');c.width=960;c.height=540;const x=c.getContext('2d');M.drawTemplate(x,'pr-prompt',{...M.defaultsOf(T,'en'),chip,theme:'dark'},3,5,960,540);return x.getImageData(0,0,960,540).data};
      const a=draw(''),b=draw('Agent 1');let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>60)n++;return n}""")
    chk(f"[{lang} {w}] the AI prompt draws its picker (Agent 1 ▾) when one is given", diff > 150, diff)
    chk(f"[{lang} {w}] no page errors", not errs, errs)
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
        for _ in range(60):
            try:
                import urllib.request; urllib.request.urlopen(B + "/v1/health", timeout=1); break
            except Exception: await asyncio.sleep(0.5)
        await run(b, 1440, "en"); await run(b, 390, "ar")
        await b.close()
try: asyncio.run(main())
finally: srv.terminate()
print("\nALL OK" if not fails else f"\n{len(fails)} FAILED: " + "; ".join(fails)); raise SystemExit(1 if fails else 0)
