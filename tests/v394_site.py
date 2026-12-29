"""v394 on the site's pages: nothing draws before the page's last part has arrived; failures in plain words with a support ID and the same files on a
retry; a price above the balance is said before anything is sent (and the server refuses too); the 9 agents' film goes on where it stopped; examples,
prices and pictures in the greeting / drama / swap / relight studios; one voice per character; the 3D World after lost graphics; a hook put into the
storyboard. A real server, no engine: nothing is made or paid. Run: python3 tests/v393_site.py (SHOTS=/tmp/dir)"""
import asyncio, json, os, shutil, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.async_api import async_playwright
P = 8931; Q = 8932; B = f"http://127.0.0.1:{P}"; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = tempfile.mkdtemp(prefix="nooi-v394-"); SH = os.environ.get("SHOTS"); bad = []; ASKED = []
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {str(d)[:600]}"), flush=True)
    if not c: bad.append(w)
class Eng(BaseHTTPRequestHandler):   # an engine that must never be asked
    def log_message(self, *a): pass
    def do_POST(self): ASKED.append(self.path); self.send_response(402); self.end_headers(); self.wfile.write(b'{"code":402,"msg":"Credits insufficient"}')
    do_GET = do_POST
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", Q), Eng).serve_forever, daemon=True).start()
os.makedirs(D + "/data"); os.makedirs(D + "/media")   # (the server keeps its data beside where it is started: never this folder's own data)
for x in ("public", "node_modules"): os.symlink(f"{ROOT}/{x}", f"{D}/{x}")
RAW = 'engine@kling-3.0/motion-control: Error: AI engine 402: {"code":402,"msg":"Credits insuffici'
json.dump({"users": {"dev_cust": {"credits": 100, "jobs": {"oldjob99x1y2": {"id": "oldjob99x1y2", "kind": "video", "status": "failed", "error": RAW, "errorDetail": RAW, "prov": "kie@kling-3.0/motion-control", "created": int(time.time() * 1000) - 9e6, "title": "Motion · old", "payload": {"model": "mc30", "meta": {}}}}}}}, open(D + "/data/db.json", "w"))
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "MINIMAX", "RENDER_", "SITE_DB"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env={**env, "PORT": str(P), "SECRET_KEY": "k" * 40, "PUBLIC_BASE_URL": "", "FREE_PERIOD": "false", "KIE_API_KEY": "stand-in", "KIE_BASE_URL": f"http://127.0.0.1:{Q}", "NV_AUTOCHECK": "false"}, stdout=open(D + "/log", "w"), stderr=subprocess.STDOUT)
for _ in range(120):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.25)
def api(path, body=None, who="cust"):
    r = urllib.request.Request(B + path, data=None if body is None else json.dumps(body).encode(), headers={"content-type": "application/json", **({"X-Dev-User": who} if who else {})})
    try:
        with urllib.request.urlopen(r, timeout=20) as a: return a.status, json.loads(a.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

async def slow(b):
    """the page's parts arrive one after another, 0.15 s apart, and every answer of the server comes at once"""
    for who, user in (("owner", None), ("customer", "cust")):
        c = await b.new_context(viewport={"width": 1280, "height": 800}, extra_http_headers={"X-Dev-User": user} if user else {}); p = await c.new_page(); errs = []
        await p.goto(B + "/"); await p.wait_for_function("window.GO385"); await p.evaluate("()=>{S.user=S.user||{name:'T',method:'email'};S.langAsked=1;S.view='video';S.myPlan='free';S.draft.dur=10;localStorage.setItem(LSKEY,JSON.stringify(S))}"); await p.close()
        p = await c.new_page(); p.on("pageerror", lambda e: errs.append(str(e)[:160])); n = [0]; t0 = time.time()
        async def part(r): n[0] += 1; await asyncio.sleep(max(0, (n[0] - 1) * .15 - (time.time() - t0))); await r.continue_()
        await p.route("**/p/*.js", part); await p.add_init_script("""(()=>{let n=0;window.EARLY=()=>n;const t=setInterval(()=>{if(window.GO385){clearInterval(t);return}const m=document.getElementById('main');if(m&&m.children.length&&!m.querySelector('.boot279'))n++},15)})()""")
        await p.goto(B + "/", wait_until="commit"); await p.wait_for_function("window.GO385", timeout=40000); await p.wait_for_timeout(900)
        try: await p.wait_for_function("u=>API.plan394&&(u?S.draft.dur===5:ME.role==='owner')", arg=user or "", timeout=20000); await p.wait_for_timeout(300)   # (a slow machine: the server's answers come later)
        except Exception: pass
        r = await p.evaluate("()=>({early:EARLY(),role:ME.role,mode:API.mode,cr:!!document.querySelector('#main .topm .crn'),adm:!!(document.querySelector('.adm98')||{}).offsetWidth,n:document.querySelector('#main').innerText.length,plan:S.myPlan,dur:S.draft.dur})")
        ok(n[0] > 15 and not errs and r["early"] == 0 and r["mode"] == "server" and r["cr"] and r["n"] > 200 and (r["role"] == "owner") == r["adm"] == (not user), f"slow parts ({who}): no page error, nothing drawn early, the role is known after", [errs, r, n]); ok(r["dur"] == (5 if user else 10), f"slow parts ({who}): the saved length is only cut to the plan the server names", r); await c.close()

async def one(b, lang, w, h):
    t = f"{lang} {w}"; mob = w < 700; c = await b.new_context(viewport={"width": w, "height": h}, has_touch=mob, is_mobile=mob, extra_http_headers={"X-Dev-User": "cust"}); p = await c.new_page(); errs = []; sent = []; E = p.evaluate
    p.on("pageerror", lambda e: errs.append(str(e)[:200])); p.on("request", lambda r: r.method == "POST" and "/v1/jobs" in r.url and "quote" not in r.url and sent.append(r.post_data or ""))
    async def bill(r): await r.fulfill(json={"credits": 100, "plan": "studio", "free": False, "ledger": []})
    await p.route("**/v1/billing", bill); await p.goto(B + "/"); await p.wait_for_function("window.GO385&&API.mode==='server'&&ME._srv", timeout=30000)
    ok(await E("()=>![...document.querySelectorAll('[data-go=admin]')].some(x=>x.offsetWidth)"), f"{t}: no Admin button for a customer")
    await E("""l=>{S.user=S.user||{name:'T',method:'email'};S.langAsked=1;S.lang=l;S.credits=100;S.plan='studio';window.J=(id,k,st,m,x)=>Object.assign({id,kind:k,status:st,prompt:'p '+id,title:'t '+id,model:'mc30',dur:5,aspect:'9:16',progress:1,created:Date.now(),meta:m||{}},x||{});document.querySelectorAll('.lsg,#nooiLangBanner').forEach(x=>x.remove());persist();renderAll()}""", lang)
    async def go(v, wait=350): await E("v=>{$('#modalRoot').innerHTML='';go(v);renderView()}", v); await p.wait_for_timeout(wait)
    async def shot(n):
        if SH: await p.screenshot(path=f"{SH}/{lang}-{n}.png")
    async def note():
        for _ in range(30):
            if await E("()=>!!document.querySelector('.sh394')"): return
            await p.wait_for_timeout(100)
    async def clear(n): r = await E("()=>{const s=document.querySelector('.sh394'),b=document.querySelector('.short394');if(!s||!b)return null;const a=s.getBoundingClientRect(),c=b.getBoundingClientRect();return[a.top<c.bottom&&a.bottom>c.top&&a.left<c.right&&a.right>c.left,a.height]}"); ok(r and not r[0] and r[1] > 30, f"{t}: {n}: the note doesn't lie under the button", r)
    async def fits(n):
        r = await E("()=>{const m=document.querySelector('#main'),W=innerWidth,o=[...m.querySelectorAll('.sh394,.sh394 *,.sid394,.stg394 li,.res394,.pr394>div,.cs394,.csp394,.kp394,.why394,.ex394,.dch346,.vo394,.ogr394,.hk393c')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.left<-1||r.right>W+1)}).map(e=>e.className||e.tagName);return[document.documentElement.scrollWidth-W,m.scrollWidth-m.clientWidth,o.slice(0,4)]}")
        ok(r[0] <= 0 and r[1] <= 1 and not r[2], f"{t}: {n} fits the screen", r)
    # ---- N02: an old failed Motion Control job with the engine's words in it
    await E("()=>{const O1=J('old1','video','failed',{motion83:1},{remote:'abcd1234efgh',error:'" + RAW.replace("'", "") + "',detail:'engine@kling-3.0 402 raw'});S.jobs=[J('old2','video','failed',{motion83:1},{error:'engine@wan: TypeError: x is undefined'}),J('old3','video','failed',{motion83:1},{error:'No person found in the video.'}),O1];S.lastVideo='old1'}")
    for v in ("motion", "library", "video"):
        await go(v); x = await E("()=>document.querySelector('#main').innerText+[...document.querySelectorAll('#main [title]')].map(e=>e.title).join(' ')"); ok(not any(k in x for k in ("402", "kling-3.0", "Credits insuff", "TypeError", "{\"code")), f"{t}: {v}: a failed job never shows the engine's words", x[-400:])
        if v == "motion": ok("N-ABCD1234" in x and await E("()=>errText81(S.jobs[2]).length>20&&errText81(S.jobs[1]).includes(S.lang==='ar'?'':'No person')"), f"{t}: a plain line and a support ID", x[-300:]); await fits("a failed Motion Control job"); await E("()=>{const e=document.querySelector('.pfail79');e&&e.scrollIntoView({block:'center'})}"); await shot("n02")
    r = await E("async()=>{let v='';navigator.clipboard.writeText=async x=>{v=x};document.querySelector('[data-act=sid394]')||(go('motion'),renderView());document.querySelector('[data-act=sid394]').click();await new Promise(r=>setTimeout(r,60));return[v,(document.querySelector('#toast')||{}).innerText]}"); ok(r[0] == "N-ABCD1234", f"{t}: the support ID is copied", r)
    await E("()=>toast('AI engine 402: {\"code\":402}',{detail:'kie raw'})"); x = await E("()=>document.querySelector('#toast').textContent"); ok("402" not in x and "raw" not in x and len(x) > 20, f"{t}: a message with the engine's words is said plainly", x)
    r = await E("""()=>{const a=[];const o=addJob;addJob=j=>{a.push(j);return J('n'+a.length,j.kind,'queued',j.meta)};S.jobs=[J('m','video','failed',{motion83:1,consent:true},{inputs83:{mcChar:'/media/a.png',mcMove:'/media/b.mp4'},inputsUrl:{}}),J('i','image','failed',{},{sentIn394:{iRef:'/media/c.png'}})];retry79('m');retry79('i');addJob=o;return a.map(x=>[x.inputs83,x.inputsUrl])}""")
    ok(r[0][0] == {"mcChar": "/media/a.png", "mcMove": "/media/b.mp4"} and r[1][1] == {"iRef": "/media/c.png"}, f"{t}: Try again sends the same files", r)
    # ---- N03: the price above the balance
    await E("()=>{S.jobs=[];S.lastVideo=null;S.credits=50;S.draft.ugc.mode='product';S.draft.ugc.desc='a mug';S.ugc79.dur=10;S.ugc79.model=ugcVidModels79().slice().sort((a,b)=>vcost(b,10)-vcost(a,10))[0]}"); n0 = len(sent); await go("ugcads"); await note()
    r = await E("()=>({p:ugcCost79(),b:price394(document.querySelector('[data-act=ugc-make]')),n:(document.querySelector('.sh394')||{}).innerText||'',fit:!!document.querySelector('[data-act=fit394]')})"); ok(r["p"] > 50 and r["b"] == r["p"] and str(r["p"]) in r["n"] and "50" in r["n"] and r["fit"], f"{t}: UGC ads: the button's own price, and that it is above the balance", r); await fits("UGC ads"); await E("()=>document.querySelector('.sh394').scrollIntoView({block:'center'})"); await shot("n03")
    await E("()=>document.querySelector('[data-act=ugc-make]').click()"); await p.wait_for_timeout(200); r = await E("()=>[S.jobs.length,!!document.querySelector('#modalRoot .sheet')]"); ok(r == [0, True] and len(sent) == n0, f"{t}: pressing it sends nothing and opens the top-up", r)
    await E("()=>{$('#modalRoot').innerHTML='';document.querySelector('[data-act=fit394]').click()}"); await p.wait_for_timeout(300); r = await E("()=>[ugcCost79(),!!document.querySelector('.sh394'),price394(document.querySelector('[data-act=ugc-make]'))]"); ok(0 < r[0] <= 50 and not r[1] and r[2] == r[0], f"{t}: 'Fit my balance' picks what fits, the price follows", r)
    r = await E("""async()=>{const w=()=>new Promise(r=>setTimeout(r,120)),q=()=>price394(document.querySelector('[data-act=gen-video]')),o=[];go('video');const d=S.draft;d.prompt='x';d.model='seedance';d.dur=5;d.variations=1;S.credits=9999;renderView();await w();o.push(q());d.dur=10;renderView();await w();o.push(q());d.variations=2;renderView();await w();o.push(q());d.model='veo31';renderView();await w();o.push(q());S.credits=60;renderView();for(let i=0;i<40&&!document.querySelector('[data-act=fit394]');i++)await w();o.push(!!document.querySelector('.sh394'));const f=document.querySelector('[data-act=fit394]');f&&f.click();for(let i=0;i<40&&q()>60;i++)await w();o.push(q());return o}""")
    ok(r[0] < r[1] < r[2] < r[3] and r[4] and 0 < r[5] <= 60, f"{t}: nooi Studio: the price follows length, takes and engine, and one tap fits the balance", r); await E("()=>{S.credits=20;S.draft.dur=10;S.draft.model='veo31';S.draft.variations=2;renderView()}"); await p.wait_for_timeout(200); await note(); await clear("nooi Studio"); await fits("nooi Studio over the balance"); await shot("n03-video"); await E("()=>{S.credits=1;S.img.prompt='x'}"); await go("image"); await note(); await clear("Create image"); await fits("Create image over the balance"); await shot("n03-image")
    # ---- N19: the film by 9 agents, stopped after three agents
    await E("""()=>{S.credits=100;S.crew.brief.idea='A lighthouse keeper';const f=fallback;const run={id:'r1',t:Date.now(),brief:JSON.parse(JSON.stringify(S.crew.brief)),stages:Object.fromEntries(BOTS.map(b=>[b.id,{status:'waiting',attempts:0,errors:[]}])),out:{},log:[],loops:0,status:'running',active:'cine'};const x={brief:run.brief,out:run.out,audit:[]};BOTS.slice(0,3).forEach(b=>{run.out[b.id]=crewNormalize(b.id,f(b.id,x),x);run.stages[b.id].status='done'});run.stages[BOTS[3].id].status='working';S.crew.run=run;S.view='crew';localStorage.setItem(LSKEY,JSON.stringify(S))}""")
    await p.reload(); await p.wait_for_function("window.GO385&&API.mode==='server'&&ME._srv", timeout=30000); await E("l=>{S.lang=l;S.credits=100;S.plan='studio';window.J=(id,k,st,m,x)=>Object.assign({id,kind:k,status:st,prompt:'p '+id,title:'t '+id,model:'mc30',dur:5,aspect:'9:16',progress:1,created:Date.now(),meta:m||{}},x||{})}", lang); await go("crew")
    r = await E("()=>[[...document.querySelectorAll('.stg394 li')].map(x=>x.dataset.stage+':'+x.className),(document.querySelector('[data-act=crew394]')||{}).innerText,BOTS[3].name[S.lang==='ar'?1:0],!!document.querySelector('#agsrc,[data-act=ag-learn],[data-act=ag-skill]')]")
    ok(r[0][:3] == ["writer:done", "casting:done", "shots:part"] and r[0][3] == "sound:wait" and r[1] and r[2] in r[1], f"{t}: the stages survive a reload, and the film can go on from the agent it stopped at", r); ok(not r[3], f"{t}: no learning controls for a customer"); await E("()=>document.querySelector('.stg394').scrollIntoView({block:'center'})"); await fits("the film by 9 agents"); await shot("n19")
    r = await E("""async()=>{const ran=[],o=runStage;runStage=async(run,x,id)=>{ran.push(id);const st=run.stages[id];st.status='done';const v=crewNormalize(id,fallback(id,x),x);x.out[id]=v;run.out[id]=v;return v};const w=JSON.stringify(S.crew.run.out.writer);document.querySelector('[data-act=crew394]').click();for(let i=0;i<40&&CREW.busy;i++)await new Promise(r=>setTimeout(r,50));runStage=o;return[ran.slice(0,6),BOTS.slice(3).map(b=>b.id),JSON.stringify(S.crew.run.out.writer)===w]}""")
    ok(r[0][:6] == r[1][:6] and r[2], f"{t}: only the agents that hadn't finished work", r)
    # ---- N23: greeting and drama
    await E("()=>{S.jobs=[];GR342().occ='eid'}"); await go("greet342"); a = await E("()=>document.querySelector('.ex394').innerText"); await fits("the greeting"); await E("()=>document.querySelector('.ex394').scrollIntoView({block:'center'})"); await p.wait_for_timeout(500); await shot("n23-greet"); await E("()=>{GR342().occ='birthday';renderView()}"); b2 = await E("()=>document.querySelector('.ex394').innerText")
    ok(("مثال" if lang == "ar" else "Example") in a and a != b2 and ("عيد مبارك" if lang == "ar" else "Eid Mubarak") in a, f"{t}: the greeting's empty place shows an example of the occasion, said to be one", [a, b2])
    await E("""()=>{const long='عبدالرحمن بن عبدالعزيز بن محمد آل سعيد الهاشمي القحطاني';S.chars=[normChar({id:'x1',name:long,age:30,gender:'male',face:'%s',facePic:'%s'}),normChar({id:'x2',name:'Sara',age:28,gender:'female',face:'%s',facePic:'%s'})];const d=DR346();d.cast=['x1','x2'];d.idea='x';d.len=5;d.eps=5;d.season=outline346(d);Object.assign(d.season,{sid:'s1',gen:d.gen,len:10,aspect:'9:16'});d.q=[];S.credits=9999}""" % ((PNG,) * 4)); await go("drama346")
    r = await E("()=>({a:[...document.querySelectorAll('.pr394[data-k=plan] dd')].map(x=>parseInt(x.textContent)),b:[...document.querySelectorAll('.pr394[data-k=season] dd')].map(x=>parseInt(x.textContent)),e:price394(document.querySelector('[data-act=dr346-ep]')),n:document.querySelectorAll('.cs394 img').length,c5:epCost346(5),c10:epCost346(10),m:0})")
    ok(r["a"] == [r["c5"], r["c5"] * 5] and r["b"] == [r["c10"], r["c10"] * 5] and r["e"] == r["c10"] and r["n"] == 2, f"{t}: the drama's episode and season prices apart, at the season's own length; the cast's pictures by the episodes", r); await fits("the short drama"); await shot("n23-drama"); await E("()=>document.querySelector('.dhead346').scrollIntoView()"); await shot("n23-season")
    # ---- N24
    for v, slots in (("swap343", ("fs343f", "fs343t")), ("relight344", ("rl344",))):
        await E("""async([v,sl,u])=>{const im=new Image();im.src=u;await im.decode();for(const s of sl)M[s]={type:'image',url:u,el:im,name:'a.png'};S.credits=9999;const k=v==='swap343'?'fs343':'rl344';S.jobs=[J('k1','image','complete',{[k]:{gid:'g',i:0,aspect:'1:1',orig:u}},{resultUrl:u,model:'nano'}),J('k2','image','failed',{[k]:{gid:'g',i:1,aspect:'1:1',orig:u}},{error:'x@y: Error: AI engine 500: boom',model:'nano'})]}""", [v, slots, PNG]); await go(v)
        r = await E("()=>({l:[...document.querySelectorAll('#main .form343 .lbl,#main .fform343 .lbl')].map(x=>x.textContent).join('|'),k:!!document.querySelector('.kp394'),w:!!document.querySelector('.why394'),o:document.querySelectorAll('.og394').length,s:document.querySelectorAll('.fcard343 .sid394').length,t:document.querySelector('#main').innerText.includes('boom')})")
        ok((("الهدف" if lang == "ar" else "Target") in r["l"]) and (v != "swap343" or (("المصدر" if lang == "ar" else "Source") in r["l"] and r["w"])) and r["k"] and r["o"] == 2 and r["s"] == 1 and not r["t"], f"{t}: {v}: what each picture is for, the original at hand, permission explained", r); await fits(v); await shot("n24-" + v)
    r = await E("""()=>{RL344().mode='fix';MK344.strokes=[];MK344.bin=null;renderView();const cv=document.getElementById('mk344'),q=cv.getBoundingClientRect(),f=(n,x)=>cv.dispatchEvent(new PointerEvent(n,{bubbles:true,pointerId:1,clientX:q.left+x,clientY:q.top+5}));const u=()=>document.querySelector('[data-act=rl344-undo]');const o=[u().disabled];for(const k of [5,20]){f('pointerdown',k);f('pointermove',k+4);f('pointerup',k+4)}o.push(u().disabled,MK344.strokes.length);document.querySelector('[data-act=rl344-clear]').click();o.push(MK344.strokes.length);u().click();o.push(MK344.strokes.length);u().click();o.push(MK344.strokes.length);return o}""")
    ok(r == [True, False, 2, 0, 2, 1], f"{t}: Undo works right after a stroke, and brings back what Clear took", r)
    # ---- N27: one voice per character
    r = await E("""async()=>{for(let i=0;i<60&&!CAST.items;i++){castLoad();await new Promise(r=>setTimeout(r,200))}S.chars=[];const c=CAST.items.find(x=>x.name[0]==='Omar'),ch=castUse273(c),was=ch.voice.vname;ch.voice.vid=VOICES91.find(x=>x[1]==='Brian')[0];ch.voice.vname='Brian';persist();
      const again=castUse273(c).voice.vname;CAST.open=c.id;castSheet273();const win=document.querySelector('.cmeta273').innerText;let ask=null;const rq=window.fetch;window.fetch=(u,o)=>{if(String(u).includes('/v1/voice/sample')){ask=JSON.parse(o.body);return Promise.resolve(new Response('{"url":""}',{status:200}))}return rq(u,o)};document.querySelector('[data-act=cast273-hear]').click();await new Promise(r=>setTimeout(r,300));window.fetch=rq;
      $('#modalRoot').innerHTML='';useCast348(c.id);go('avatars348');renderView();const av=(document.querySelector('.vo394')||{}).innerText;S.hf.prompt='@'+ch.name+' says hi';S.hf.vc157={mode:'preset',voice:VOICES91.find(x=>x[1]==='Sarah')[0]};vcSheet157();const box=document.querySelector('.vc157v.on b').textContent;S.hf.vc157=null;vcSheet157();const own=(document.querySelector('.vb394')||{}).innerText;$('#modalRoot').innerHTML='';return{was,again,win,ask,av,box,own}}""")
    ok(r["was"] == "Roger" and r["again"] == "Brian" and "Brian" in r["win"] and r["ask"] and "cast" not in r["ask"] and "Brian" in r["av"] and r["box"] == "Brian" and "Brian" in (r["own"] or ""), f"{t}: the voice picked for a cast member stays in Characters, the avatars and the box", r); await go("avatars348"); await E("()=>{const e=document.querySelector('.vo394');e&&e.scrollIntoView({block:'center'})}"); await fits("AI avatars"); await shot("n27")
    # ---- N30: the hook
    await E("()=>{S.board.frames=[{id:'f1',action:'A man walks in',dialogue:'Hello there',dur:5,x:0,y:0,seed:1},{id:'f2',action:'b',dialogue:'c',dur:5,x:300,y:0,seed:2}];S.hk.topic='coffee'}"); await go("hooks"); await E("()=>document.querySelector('[data-act=hkb394]').click()"); await p.wait_for_timeout(250); await shot("n30")
    r = await E("()=>[document.querySelector('.hk393c.old394').innerText,document.querySelector('.hk393c.new394').innerText,S.board.frames[0].dialogue]"); await E("()=>document.querySelector('.hkr394 [data-act=close-sheet]').click()"); r2 = await E("()=>[JSON.stringify(S.board.frames.map(f=>[f.action,f.dialogue])),!!document.querySelector('#modalRoot .sheet')]")
    ok("Hello there" in r[0] and "A man walks in" in r[0] and "Hello there" not in r[1] and r[2] == "Hello there" and r2 == ['[["A man walks in","Hello there"],["b","c"]]', False], f"{t}: the hook: old and new side by side; Cancel changes nothing", [r, r2])
    r = await E("""async()=>{const w=()=>new Promise(r=>setTimeout(r,80)),q=()=>S.board.frames.map(f=>[f.action,f.dialogue].join('/')).join('|'),a=q();document.querySelector('[data-act=hkb394]').click();await w();document.querySelector('[data-act=hkp394]').click();await w();const b=q(),f=S.board.frames[0];document.querySelector('#toast .tbtn,#toast .tact,#toast button:not([data-act])').click();await w();return[a,b,q(),f.id]}""")
    ok(r[0] == r[2] and r[1] != r[0] and r[1].endswith("|b/c") and "A man walks in" in r[1], f"{t}: it goes in the first shot only, and Undo puts the old words back", r)
    ok(not errs, f"{t}: no page errors", errs[:4]); await c.close()

async def world(b):
    c = await b.new_context(viewport={"width": 1280, "height": 800}); p = await c.new_page(); E = p.evaluate; await p.goto(B + "/"); await p.wait_for_function("window.GO385&&API.mode==='server'")
    await E("()=>{S.user=S.user||{name:'T',method:'email'};S.langAsked=1;S.lang='en';go('world')}"); await p.wait_for_function("window.NW||typeof NW!=='undefined'&&NW.E", timeout=40000); await p.wait_for_function("()=>NW.E&&NW.E.canvas&&!NW.busy", timeout=40000)
    await E("async()=>{const M=await nwMods();await nwBuild(M.localPlan('a car',{}))}"); hint = await E("()=>document.querySelector('.nw-hint').innerText"); cv = await E("()=>{window.CV0=NW.E.canvas;const g=CV0.getContext('webgl2');g.getExtension('WEBGL_lose_context').loseContext();return NW.W.plan.objects.length}")
    try: await p.wait_for_function("()=>NW.E&&NW.E.canvas&&NW.E.canvas!==CV0&&NW.W&&NW.E.running", timeout=30000); back = True
    except Exception: back = False
    r = await E("()=>[NW.W&&NW.W.plan.objects.length,(document.querySelector('.nw-say')||{}).textContent,document.querySelectorAll('.nw-canvas').length]"); ok(back and r[0] == cv and r[1] == "" and r[2] == 1, "3D World: graphics lost for good: the same world is built again", [back, r, cv]); ok(0 < len(hint) < 70 and await E("()=>!!document.querySelector('[data-act=hint394]')"), "3D World: a short line on how to move, and a button that shows it again", hint)
    if SH: await p.screenshot(path=f"{SH}/world.png")
    await c.close()

async def main():
    # the server: an old failure in plain words, the price refused, the learning controls
    s, o = api("/v1/jobs/oldjob99x1y2"); ok(s == 200 and "402" not in o["error"] and "kling" not in json.dumps(o) and "detail" not in o, "server: an old failed job is told in plain words to a customer", o)
    s, o = api("/v1/jobs", {"kind": "video", "model": "veo31", "dur": 15, "aspect": "16:9", "prompt": "a cat", "cid": "t1"}); _, bl = api("/v1/billing"); ok(s == 402 and bl["credits"] == 100 and not [x for x in ASKED if "createTask" in x or "generate" in x], "server: a job above the balance (or the plan) is refused, nothing taken, no engine asked", [s, o, bl.get("credits"), ASKED])
    r = [api("/v1/agents/learn", {})[0]]
    for m, u in (("PUT", "/v1/agents/sources"), ("PUT", "/v1/agents/skills/x")):
        q = urllib.request.Request(B + u, data=b"{}", method=m, headers={"content-type": "application/json", "X-Dev-User": "cust"})
        try: r.append(urllib.request.urlopen(q, timeout=10).status)
        except urllib.error.HTTPError as e: r.append(e.code)
    ok(r == [403, 403, 403] and "sources" not in api("/v1/agents")[1], "server: only the site's team teaches the agents", r)
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]); only = os.environ.get("ONLY", "")
        jobs = [("slow", lambda: slow(b)), ("en", lambda: one(b, "en", 1440, 900)), ("ar", lambda: one(b, "ar", 390, 844)), ("world", lambda: world(b))]; jobs = [(k, f) for k, f in jobs if not only or k in only.split(",")]
        for i in range(0, len(jobs), 2):
            for (k, _), e in zip(jobs[i:i + 2], await asyncio.gather(*(f() for _, f in jobs[i:i + 2]), return_exceptions=True)):
                if isinstance(e, BaseException): ok(False, k + " stopped", repr(e))
        await b.close()
try: asyncio.run(main())
finally: srv.kill(); shutil.rmtree(D, ignore_errors=True)
print("v394 site:", "OK" if not bad else f"{len(bad)} FAILED"); sys.exit(1 if bad else 0)
