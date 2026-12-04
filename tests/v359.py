# v359: what the owner's three reference videos and two reports asked for.
#  · one language: the editor follows the site's language (and the latest choice made on either side, also from another tab)
#  · projects on every device: an empty editor opens the newest project on the account; a project changed on another device opens in
#    its newer version (or, with changes not saved here yet, asks)
#  · Edit with AI (Stock & AI → Edit with AI): one change in the seconds picked, priced first; the clip then plays the edited video,
#    the original kept ("Back to the original"); "Light flash" cuts the clip where the change begins and puts a light burst there
#  · motion graphics from the references: Mask slide (faces in strips), AI edit in action (a timeline under the picture)
#  · titles: "Written by hand" (a pen writes the line, in the reading direction), accent words in their own font
#  · the agents: Edit with AI by what is asked, words written by hand, the talking-head band, mask slide, the AI edit timeline
import asyncio, json, os, shutil, subprocess, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8559; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v359-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
for i, c in enumerate(["0xff3020", "0x2060ff"]):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={c}:s=640x360:rate=30:duration=4", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "400k", f"{M}/c{i}.webm"], check=True, stdin=subprocess.DEVNULL)
shutil.copy(f"{M}/c1.webm", D + "/media/edited359.webm")   # the "edited" video the stand-in engine returns
for i, c in enumerate(["0xf0c0a0", "0xa0c0f0", "0xc0f0a0"]):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={c}:s=600x800", "-frames:v", "1", f"{M}/f{i}.png"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_", "MINIMAX_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
async def studio(ctx, q="?new=1"):
    pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.goto(B + "/studio/" + q); await pg.wait_for_function("window.__studio&&" + P, timeout=30000); return pg, errs
async def ask(pg, text):
    E = pg.evaluate
    if not await E("()=>!!document.querySelector('.mate textarea')"): await E("()=>window.__studio.ui.set({mate:true})")
    await pg.wait_for_selector('.mate textarea', timeout=10000); await pg.fill('.mate textarea', text); await pg.click('[data-testid="mate-go"]')
    await pg.wait_for_function("!document.querySelector('[data-testid=mate-thinking]')", timeout=30000); await pg.wait_for_timeout(300)
    return await E("()=>[...document.querySelectorAll('.mate .mcard span')].map(x=>x.textContent)"), await E("()=>document.querySelector('[data-testid=mate-missed]')?.textContent||''")
async def card(pg, i=-1, has=None):
    await pg.evaluate("([i,h])=>{const c=[...document.querySelectorAll('.mate .mcard')];const k=h?c.find(x=>new RegExp(h).test(x.textContent)):c.at(i);k.querySelector('button').click()}", [i, has]); await pg.wait_for_timeout(900)

async def language(b):
    ctx = await b.new_context(viewport={"width": 1280, "height": 800}, locale="en-US")
    await ctx.add_init_script("if(!sessionStorage.getItem('v359')){sessionStorage.setItem('v359','1');localStorage.setItem('nooi.lang279','ar')}")
    pg, errs = await studio(ctx); E = pg.evaluate
    l1 = await E("()=>[window.__studio.ui.get().lang,document.documentElement.dir]")
    chk("the editor opens in the site's language (Arabic on the site, an English browser)", l1 == ["ar", "rtl"], l1)
    await E("()=>window.__studio.ui.set({lang:'en'})"); sh = await E("()=>JSON.parse(localStorage.getItem('nooi.lang359'))")
    chk("a language picked in the editor is written for the site too", sh and sh["l"] == "en", sh)
    site = await ctx.new_page(); await site.goto(B + "/"); await site.wait_for_function("typeof S==='object'&&S.lang", timeout=30000)
    chk("the site opens in the language picked in the editor", await site.evaluate("()=>S.lang") == "en")
    await site.evaluate("()=>{S.lang='ar';persist();renderAll()}"); await pg.wait_for_timeout(800)
    l2 = await E("()=>window.__studio.ui.get().lang")
    chk("a language picked on the site (another tab) changes the open editor", l2 == "ar", l2)
    pg2, _ = await studio(ctx); l3 = await pg2.evaluate("()=>window.__studio.ui.get().lang")
    chk("and the editor opened again stays in it", l3 == "ar", l3)
    chk("no script errors (language)", not errs, errs); await ctx.close()

async def devices(b):
    A_ = await b.new_context(viewport={"width": 1280, "height": 800}); pa, ea = await studio(A_); E = pa.evaluate
    await E("""()=>{const S=window.__studio;S.editor.run('t',p=>{p.name='Trip edit 359';const c=S.core.textClip('Hello from device A',0,{dur:3});S.core.addClip(p,c,S.core.addTrack(p,'text').id)});S.actions.run('x',()=>{})}""")
    await pa.wait_for_function("window.__studio.ui.get().saved==='saved'", timeout=30000)
    B_ = await b.new_context(viewport={"width": 1280, "height": 800}); pb, eb = await studio(B_, "")
    await pb.wait_for_function("window.__sync359", timeout=30000); r = await pb.evaluate("()=>[window.__sync359," + P + ".name," + P + ".tracks.flatMap(t=>t.clips).filter(c=>c.type==='text').map(c=>c.text)]")
    chk("another device: the empty editor opens the newest project on the account", r[0] == "opened" and r[1] == "Trip edit 359" and "Hello from device A" in r[2], r)
    await pa.wait_for_timeout(1200)
    await E("""()=>{const S=window.__studio;S.actions.run('edit',p=>{const c=p.tracks.flatMap(t=>t.clips).find(c=>c.type==='text');c.text='Changed on device A'})}""")
    await pa.wait_for_function("window.__studio.ui.get().saved==='saved'", timeout=30000)
    r2 = await pb.evaluate("async()=>{const x=await window.__studio.v359.checkCloud359();return [x," + P + ".tracks.flatMap(t=>t.clips).filter(c=>c.type==='text').map(c=>c.text)]}")
    chk("a project changed on another device opens in its newer version", r2[0] == "newer" and "Changed on device A" in r2[1], r2)
    await pb.evaluate("()=>{const S=window.__studio;S.editor.run('b',p=>{p.name='B is editing'});S.editor.dirty=true;S.ui.set({saved:'saving'})}")
    await pa.wait_for_timeout(1200); await E("()=>window.__studio.actions.run('e2',p=>{p.tracks.flatMap(t=>t.clips).find(c=>c.type==='text').text='Again from A'})")
    await pa.wait_for_function("window.__studio.ui.get().saved==='saved'", timeout=30000)
    r3 = await pb.evaluate("async()=>{const x=await window.__studio.v359.checkCloud359();await new Promise(r=>setTimeout(r,400));return [x,[...document.querySelectorAll('.toast')].map(x=>x.textContent).join(' | ')]}")
    chk("with changes not saved here, it asks instead (Open the newer one)", r3[0] == "asked" and "Open the newer one" in r3[1], r3)
    chk("no script errors (devices)", not ea and not eb, ea + eb); await A_.close(); await B_.close()

async def run(b, lang):
    ctx = await b.new_context(viewport={"width": 1280, "height": 800} if lang == "en" else {"width": 1054, "height": 761})
    pg, errs = await studio(ctx); E = pg.evaluate
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c0.webm", f"{M}/f0.png", f"{M}/f1.png", f"{M}/f2.png"])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.kind==='video'&&a.duration>1).length>=1&&Object.values(" + P + ".assets).filter(a=>a.kind==='image').length>=3", timeout=60000)
    await E("()=>{const S=window.__studio,a=Object.values(S.editor.project.assets).find(a=>a.kind==='video');S.actions.addAsset(a,0)}"); await pg.wait_for_timeout(600)
    # ---- templates drawn
    tp = await E("""async()=>{const M=window.__studio.motion,W=640,H=360,p=window.__studio.editor.project,ids=Object.values(p.assets).filter(a=>a.kind==='image').map(a=>a.id);
      const sh=(id,pr,t,d)=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');M.drawTemplate(x,id,{...M.defaultsOf(M.templateOf(id),'en'),...pr},t,d,W,H,p);const g=x.getImageData(0,0,W,H).data;let n=0,s=0;for(let i=3;i<g.length;i+=16){if(g[i]>20)n++;s+=g[i-3]+g[i-2]*3+g[i-1]*7}return [n,s]};
      for(let i=0;i<40;i++){if(ids.every(id=>{const im=document.createElement('img');return true}))break;await new Promise(r=>setTimeout(r,50))}
      const a1=sh('mk-slide',{pics:ids},1.2,6);await new Promise(r=>setTimeout(r,600));const a2=sh('mk-slide',{pics:ids},1.2,6),a3=sh('mk-slide',{pics:ids},2.7,6),a4=sh('mk-slide',{pics:['',...ids.slice(1)]},1.2,6);
      const b1=sh('pr-aiedit',{},0.5,4.5),b2=sh('pr-aiedit',{},2.1,4.5),b3=sh('pr-aiedit',{},4.0,4.5),fl=sh('pr-aiedit',{},3.1,4.5);
      return {a2,a3,a4,b1,b2,b3,fl}}""")
    chk(f"[{lang}] Mask slide: the base face fills the frame, strips move over it", tp["a2"][0] > 10000 and tp["a2"][1] != tp["a3"][1], tp)
    chk(f"[{lang}] Mask slide with no base sits over the video (mostly see-through)", 0 < tp["a4"][0] < tp["a2"][0] * 0.7, tp["a4"])
    chk(f"[{lang}] AI edit in action: the timeline, the card and Generate change through time", len({tp["b1"][1], tp["b2"][1], tp["b3"][1]}) == 3 and tp["fl"][1] > tp["b3"][1], tp)
    # ---- written by hand, accent font
    hw = await E("""async()=>{const T=await window.__studio.v359.text(),C=window.__studio.core,W=640,H=360;
      const mk=(s,anim)=>{const c=C.textClip(s,0,{dur:4});c.animIn={type:anim,dur:2};c.style={...c.style,size:0.12};return c};
      const half=(c,t)=>{const r=T.textCanvas(c,t,W,H),x=r.cv.getContext('2d'),g=x.getImageData(0,0,W,H).data;let L=0,R=0;for(let y=0;y<H;y+=2)for(let i=0;i<W;i+=2){if(g[(y*W+i)*4+3]>40){if(i<W/2)L++;else R++}}return [L,R]};
      const e1=mk('Hello written world','handwrite'),a1=mk('مرحبا بالعالم المكتوب','handwrite');
      const r={en05:half(e1,0.6),en3:half(e1,3),ar05:half(a1,0.6),ar3:half(a1,3)};
      const s1=mk('You are *competing* on value','fade');s1.style={...s1.style,accent:'#d9f43b'};const s2=JSON.parse(JSON.stringify(s1));s2.id='zz';s2.style.accentFont='Playfair Display';
      const px=(c)=>{const x=T.textCanvas(c,3,W,H).cv.getContext('2d').getImageData(0,0,W,H).data;let h=0;for(let i=0;i<x.length;i+=8)h=(h*31+x[i]+x[i+3])|0;return h};r.acc=[px(s1),px(s2)];return r}""")
    chk(f"[{lang}] Written by hand: the pen has written the start of the line first (left in English, right in Arabic), then all", hw["en05"][0] > hw["en05"][1] * 2 and hw["ar05"][1] > hw["ar05"][0] * 2 and min(hw["en3"]) > 50 and min(hw["ar3"]) > 50, hw)
    chk(f"[{lang}] accent words drawn in their own font", hw["acc"][0] != hw["acc"][1], hw["acc"])
    # ---- the agents
    c1, m1 = await ask(pg, 'band layout, title "AI video editing in 2027"' if lang == "en" else 'شريط في المنتصف، عنوان «التعديل بالذكاء في 2027»')
    chk(f"[{lang}] agents: the talking-head band is understood", any(("band" in c) or ("شريط" in c) for c in c1) and not m1, {"c": c1, "m": m1})
    await card(pg, 0, "band|شريط")
    bd = await E("()=>{const p=" + P + ";return {w:p.width,h:p.height,t:p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='text'&&!c.motion).map(c=>[c.text,c.transform.y])}}")
    chk(f"[{lang}] the band: a tall frame, the title above the video", bd["h"] > bd["w"] and any(abs(y + 0.36) < 0.01 for _, y in bd["t"]), bd)
    c2, m2 = await ask(pg, 'handwritten words "parallel lives"' if lang == "en" else 'كلمات بخط اليد «حياة موازية»')
    await card(pg, 0, "hand|باليد"); hwt = await E("()=>" + P + ".tracks.flatMap(t=>t.clips).filter(c=>c.type==='text'&&c.animIn.type==='handwrite').map(c=>c.text)")
    chk(f"[{lang}] agents: words written by hand", not m2 and len(hwt) == 1, {"c": c2, "m": m2, "t": hwt})
    c3, m3 = await ask(pg, "mask slide with my photos" if lang == "en" else "قناع منزلق بصوري")
    await card(pg, 0, "Mask|قناع"); mk = await E("()=>" + P + ".tracks.flatMap(t=>t.clips).filter(c=>c.motion?.tpl==='mk-slide').map(c=>c.motion.props.pics.length)")
    chk(f"[{lang}] agents: mask slide with the library's pictures", not m3 and mk and mk[0] >= 3, {"c": c3, "m": m3, "mk": mk})
    c4, m4 = await ask(pg, 'AI edit in action timeline "Change location" "a Paris apartment"' if lang == "en" else 'تعديل بالذكاء على الخط الزمني «تغيير المكان» «شقة في باريس»')
    await card(pg, 0, "timeline|زمني"); ae = await E("()=>" + P + ".tracks.flatMap(t=>t.clips).filter(c=>c.motion?.tpl==='pr-aiedit').map(c=>[c.motion.props.title,c.motion.props.prompt])")
    chk(f"[{lang}] agents: the AI edit shown on a timeline, with the words asked", not m4 and ae and ae[0][1], {"c": c4, "m": m4, "ae": ae})
    c5, m5 = await ask(pg, "change the location to a Paris apartment with the Eiffel Tower" if lang == "en" else "غيّر المكان إلى شقة في باريس مع برج إيفل")
    await card(pg, 0, "Edit with AI|تعديل بالذكاء"); await pg.wait_for_timeout(500)
    st = await E("()=>{const u=window.__studio.ui.get();return {rail:u.rail,sub:u.sub.stock,txt:document.querySelector('[data-testid=ae-words]')?.value||'',on:document.querySelector('[data-testid=ae-k-place]')?.getAttribute('aria-checked')}}")
    chk(f"[{lang}] agents: 'change the location' opens Edit with AI filled in (nothing charged from the agents)", st["rail"] == "stock" and st["sub"] == "aiedit" and ("Paris" in st["txt"] or "باريس" in st["txt"]), {"c": c5, "st": st})
    await E("()=>window.__studio.ui.set({mate:false})")
    # ---- Edit with AI with a stand-in engine (the quote, the job, the result)
    sent = {}
    async def quote(route):
        sent["q"] = json.loads(route.request.post_data or "{}"); await route.fulfill(json={"total": 96, "secs": 2.5, "parts": 1, "ready": True, "dur": 4})
    async def jobs(route):
        if route.request.method == "POST": sent["job"] = json.loads(route.request.post_data or "{}"); await route.fulfill(json={"id": "j359", "status": "rendering", "kind": "video"})
        else: await route.fallback()
    async def job(route): await route.fulfill(json={"id": "j359", "status": "done", "kind": "video", "url": "/media/edited359.webm", "dur": 4, "progress": 1})
    await pg.route("**/v1/edit135/quote", quote); await pg.route("**/v1/jobs", jobs); await pg.route("**/v1/jobs/j359", job)
    await E("()=>{const S=window.__studio,c=S.editor.project.tracks.flatMap(t=>t.clips).find(c=>c.type==='media'&&S.editor.project.assets[c.asset].kind==='video');S.editor.select([c.id]);S.ui.set(u=>({rail:'stock',sub:{...u.sub,stock:'aiedit'},panelOpen:true}))}")
    await pg.wait_for_selector('[data-testid=ae359]', timeout=10000)
    await pg.click('[data-testid=ae-k-outfit]'); await pg.fill('[data-testid=ae-words]', "a green knitted cardigan" if lang == "en" else "سترة صوف خضراء")
    await pg.click('[data-testid=ae-range]'); await pg.fill('[data-testid=ae-from]', "1"); await pg.fill('[data-testid=ae-to]', "3.5")
    await pg.wait_for_function("document.querySelector('[data-testid=ae-go]')&&!document.querySelector('[data-testid=ae-go]').disabled&&/96/.test(document.querySelector('[data-testid=ae-go]').textContent)", timeout=20000)
    chk(f"[{lang}] Edit with AI: the price is shown first, for the seconds picked", abs(sent["q"].get("from", 0) - 1) < 0.01 and abs(sent["q"].get("to", 0) - 3.5) < 0.01, sent.get("q"))
    old = await E("()=>{const S=window.__studio;return S.editor.project.tracks.flatMap(t=>t.clips).find(c=>c.id===S.editor.selection[0]).asset}")
    await pg.click('[data-testid=ae-go]')
    await pg.wait_for_function("window.__studio.editor.project.tracks.flatMap(t=>t.clips).some(c=>c.orig359)", timeout=30000)
    res = await E("""()=>{const p=window.__studio.editor.project,v=p.tracks.flatMap(t=>t.clips).filter(c=>c.type==='media'&&(c.orig359||p.assets[c.asset].kind==='video')).sort((a,b)=>a.start-b.start);
      return {n:v.length,assets:v.map(c=>c.asset),orig:v.map(c=>c.orig359||null),start2:v[1]?.start,tr:p.transitions.map(t=>t.type)}}""")
    jb = sent.get("job", {}); m = (jb.get("meta") or {}).get("edit135") or {}
    chk(f"[{lang}] the job: only the seconds picked, with the change in words", abs(m.get("from", 0) - 1) < 0.01 and abs(m.get("to", 0) - 3.5) < 0.01 and (m.get("src") or m.get("job")) and ("cardigan" in jb.get("prompt", "") or "سترة" in jb.get("prompt", "")), jb)
    chk(f"[{lang}] the clip plays the edited video, the original kept, a light burst where the change begins", res["n"] == 2 and all(o == old for o in res["orig"]) and all(a != old for a in res["assets"]) and abs((res["start2"] or 0) - 1) < 0.02 and "flareBurst" in res["tr"], {"res": res, "old": old})
    await pg.click('[data-testid=ae-back]'); await pg.wait_for_timeout(300)
    back = await E("()=>{const S=window.__studio,c=S.editor.project.tracks.flatMap(t=>t.clips).find(c=>c.id===S.editor.selection[0]);return [c.asset,!!c.orig359]}")
    chk(f"[{lang}] Back to the original", back[0] == old and not back[1], back)
    lay = await E("()=>{const x=document.querySelector('[data-testid=ae359]');return x?[x.scrollWidth<=x.clientWidth+1,document.documentElement.scrollWidth<=innerWidth+1]:null}")
    chk(f"[{lang}] the Edit with AI panel fits (nothing sideways)", lay == [True, True], lay)
    chk(f"[{lang}] no script errors", not errs, errs); await ctx.close()

async def fixes(b):
    # what making the demo on the live site found (v359b)
    ctx = await b.new_context(viewport={"width": 1280, "height": 800}); pg, errs = await studio(ctx); E = pg.evaluate
    await E("()=>{const S=window.__studio;S.ui.set({lang:'en',rail:'media',panelOpen:true})}")
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/c0.webm", f"{M}/c1.webm", f"{M}/f0.png", f"{M}/f1.png"])
    await pg.wait_for_function("Object.values(" + P + ".assets).filter(a=>a.kind==='video'&&a.duration>1).length>=2&&Object.values(" + P + ".assets).filter(a=>a.kind==='image').length>=2", timeout=60000)
    await E("()=>{const S=window.__studio,v=Object.values(S.editor.project.assets).filter(a=>a.kind==='video');S.actions.addAsset(v[0],0);S.actions.addAsset(v[1],4)}"); await pg.wait_for_timeout(500)
    c, m = await ask(pg, 'AI edit in action timeline on the second clip "Change location" "A Paris apartment"')
    await card(pg, 0, "timeline")
    ae = await E("()=>{const c=" + P + ".tracks.flatMap(t=>t.clips).find(c=>c.motion?.tpl==='pr-aiedit');return c?[c.start,c.dur,c.motion.props.button,c.motion.props.pics.length]:null}")
    chk("the AI edit timeline sits on the clip named, its button in the words' language, no library pictures", ae and abs(ae[0] - 4) < 0.01 and abs(ae[1] - 4) < 0.01 and ae[2] == "Generate" and ae[3] == 0, ae)
    c2, m2 = await ask(pg, 'mask slide with my photos "parallel lives"')
    chk("'mask slide with my photos' doesn't also put the photos on the timeline", len(c2) == 1 and not m2, c2)
    c3, m3 = await ask(pg, 'a title behind the person on the first clip "AI EDIT"')
    chk("a title behind the person isn't also added as a plain title", len(c3) == 1 and "behind" in c3[0], c3)
    await E("()=>window.__studio.ui.set({mate:false})")
    # music made here lasts to the end of everything on screen (titles and scenes after the clips too)
    await E("()=>{const S=window.__studio,C=S.core;S.actions.run('end',p=>{const c=C.textClip('THE END',8,{dur:5});C.addClip(p,c,C.addTrack(p,'text').id)})}")
    await E("()=>window.__studio.ui.set(u=>({rail:'audio',sub:{...u.sub,audio:'audio'},panelOpen:true}))"); await pg.wait_for_selector('[data-testid=cm-add]', timeout=10000)
    await pg.click('[data-testid=cm-add]'); await pg.wait_for_function(P + ".tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips).length>0", timeout=30000)
    mu = await E("()=>{const c=" + P + ".tracks.filter(t=>t.kind==='audio').flatMap(t=>t.clips)[0];return [c.start,c.start+c.dur]}")
    chk("music made here ends with the last title / scene, not with the last clip", mu[0] == 0 and abs(mu[1] - 13) < 0.05, mu)
    # the hand-written words of the mask slide stay inside the frame
    inside = await E("""()=>{const M=window.__studio.motion,W=360,H=640,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');let ok=true;
      for(let t=0.6;t<6;t+=0.5){x.clearRect(0,0,W,H);M.drawTemplate(x,'mk-slide',{...M.defaultsOf(M.templateOf('mk-slide'),'en'),pics:[],words:'a very long handwritten line here, another long handwritten line'},t,6,W,H);
        const g=x.getImageData(0,0,W,H).data;for(let y=0;y<H;y+=2){if(g[(y*W)*4+3]>200&&g[(y*W)*4]<60)ok=false;if(g[(y*W+W-1)*4+3]>200&&g[(y*W+W-1)*4]<60)ok=false}}return ok}""")
    chk("Mask slide: the hand-written words stay inside the frame", inside)
    chk("no script errors (fixes)", not errs, errs); await ctx.close()

async def main():
    for _ in range(60):
        try:
            import urllib.request; urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: await asyncio.sleep(0.5)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        try:
            await language(b); await devices(b); await fixes(b); await run(b, "en"); await run(b, "ar")
        finally: await b.close()
try: asyncio.run(main())
finally: srv.terminate()
print("\n" + ("ALL OK" if not fails else f"{len(fails)} FAILED: " + "; ".join(fails))); raise SystemExit(1 if fails else 0)
