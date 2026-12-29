"""v388: the rest of the quality plan (N20-N22, N25, N26, N29, N32) on a computer (en) and a phone (ar). The engine is never asked:
jobs and posts are stood in on the page. Run: python3 tests/v388_quality.py (SHOTS=/tmp/dir)"""
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SH = os.environ.get("SHOTS"); bad = []
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"))
    if not c: bad.append(w)
SETUP = """()=>{window.J=(id,k,st,m,x)=>Object.assign({id,kind:k,status:st,prompt:id,title:id,model:'wan27',dur:5,aspect:'9:16',progress:1,created:Date.now(),meta:m||{},resultUrl:st==='complete'?'data:video/mp4;base64,AAAA#'+id:null},x||{});
 S.user=S.user||{name:'t'};S.credits=99999;window.MADE=[];addJob=j=>{MADE.push(j);const q=J('n'+MADE.length,j.kind,'queued',j.meta);S.jobs.push(q);return q};return true}"""
async def one(b, lang, w, h):
    t = f"{lang} {w}"; c = await b.new_context(viewport={"width": w, "height": h}, has_touch=w < 700, is_mobile=w < 700); p = await c.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e))); await p.goto("file://" + ROOT + "/public/index.html"); await p.wait_for_timeout(1500); E = p.evaluate; await E(SETUP); await E("l=>{S.lang=l;applyLang&&applyLang();renderAll()}" if await E("typeof applyLang==='function'") else "l=>{S.lang=l;document.documentElement.dir=l==='ar'?'rtl':'ltr';renderAll()}", lang)
    async def go(v): await E("v=>{$('#modalRoot').innerHTML='';go(v);renderView()}", v); await p.wait_for_timeout(250)
    async def shot(n):
        if SH: await p.screenshot(path=f"{SH}/{lang}-{n}.png", full_page=False)
    async def wide(n): d = await E("document.documentElement.scrollWidth-innerWidth"); ok(d <= 0, f"{t}: {n} fits the screen", d)
    # N21: seven frames, six made, one failed
    await E("()=>{S.jobs=[];S.board.frames=Array.from({length:7},(_,i)=>({id:'f'+i,action:'shot '+i,dur:5,x:i*30,y:0,seed:i}));S.board.frames.forEach((f,i)=>S.jobs.push(J('c'+i,'video',i===3?'failed':'complete',{frame:f.id})))}"); await go("board")
    r = await E("()=>{const b=document.querySelector('[data-act=board388]'),e=document.querySelector('[data-act=board388-edit]');return[b.innerText,b.disabled,document.querySelector('.bd388').innerText,e.disabled,vcost('wan22',5)]}"); ok(str(r[4]) in r[0] and not r[1] and r[3] and "6" in r[2] and "4" in r[2], f"{t}: the board counts ready and failed, prices one clip, and says why it can't be put together", r); await shot("board")
    await E("document.querySelector('[data-act=board388]').click()"); m = await E("MADE.splice(0).map(x=>x.meta.frame)"); ok(m == ["f3"], f"{t}: only the failed frame is made again", m)
    await E("()=>{S.jobs=S.jobs.filter(j=>j.status!=='queued');S.jobs.find(j=>j.id==='c3').status='complete';S.jobs.find(j=>j.id==='c3').resultUrl='data:video/mp4;base64,AAAA#c3';window.ORD=[];edUseJob=async j=>{ORD.push(j.meta.frame)}}"); await go("board")
    r = await E("async()=>{const b=document.querySelector('[data-act=board388]');const d=b.disabled;const g=go;go=()=>{};document.querySelector('[data-act=board388-edit]').click();await new Promise(r=>setTimeout(r,200));go=g;return[d,ORD]}"); ok(r[0] and r[1] == [f"f{i}" for i in range(7)], f"{t}: all ready: nothing to pay for, and the clips go in the board's order", r)
    # N20: the second of three chapters again
    await E("()=>{window.ENQ=[];enqueueChapter=c=>{ENQ.push(c.id);return true};S.story.chapters=[1,2,3].map(i=>({id:'h'+i,title:'c'+i,prompt:'p'+i,dur:5,model:'wan27',camera:'static',status:'complete',progress:1,resultUrl:'https://x.test/'+i+'.mp4'}));S.focus=1}"); await go("story")
    ok(await E("()=>!!document.querySelector('.prev388 video')&&/1/.test(document.querySelector('.prev388').innerText)"), f"{t}: a chapter shows the frame it starts on"); await E("document.querySelector('[data-act=render-ch]').click()"); await p.wait_for_timeout(150)
    r = await E("()=>[$('#modalRoot').innerText,ENQ.length,vcost('wan27',5)]"); ok(r[1] == 0 and "3" in r[0] and str(r[2]) in r[0], f"{t}: what comes after is said before credits are spent", r); await shot("chapter"); await E("document.querySelector('[data-act=ask388]').click()"); r = await E("ENQ"); ok(r == ["h2"], f"{t}: only chapter two is made again", r)
    # N22: music and back
    await E("()=>{S.jobs=[];const c=SS83();c.pics=[1,2,3].map(i=>({url:'data:image/gif;base64,R0lGODlhAQABAAAAACw='+'#'+i,cap:'cap'+i}));c.secs=4;c.music=''}"); await go("slideshow"); await E("document.querySelector('[data-act=ss388-music]').click()"); await p.wait_for_timeout(300)
    ok(await E("()=>S.view==='voice'&&!!document.querySelector('.back388')"), f"{t}: 'Make music' opens the sound page with the way back"); await wide("the sound page"); await shot("voice"); ok(await E("()=>!!document.querySelector('#alab .where388.dev')"), f"{t}: the audio lab says it works on the device")
    await E("()=>{S.jobs.push(J('song','music','complete',{},{created:Date.now()+5}));renderView();document.querySelector('[data-act=ss388-back]').click()}"); await p.wait_for_timeout(300); r = await E("()=>[S.view,SS83().music.endsWith('#song'),SS83().pics.map(p=>p.cap).join(),SS83().secs]"); ok(r == ["slideshow", True, "cap1,cap2,cap3", 4], f"{t}: the music is put in; the pictures, captions and seconds are kept", r)
    # N29: a post
    await E("()=>{S.jobs=[J('v','video','complete',{},{aspect:'16:9'})];S.pub.accounts={tiktok:true,x:true};S.pub.posts=[{id:'p',date:todayStr(),time:'23:59',platforms:['tiktok','x'],media:'v',caption:'hi',title:'t',hashtags:'',status:'draft'}];S.pub.sel='p';window.SENT=0;publishPost=q=>{SENT++;q.status='published'}}"); await go("calendar")
    r = await E("document.querySelector('.sum388').innerText"); ok("TikTok" in r and "UTC" in r and "16:9" in r and "23:59" in r, f"{t}: a post says its accounts, clock and crop", r); await wide("the calendar"); await shot("post")
    await E("document.querySelector('[data-act=post-now]').click()"); await p.wait_for_timeout(100); a = await E("SENT"); await E("document.querySelector('[data-act=close-sheet]:not(.modal)').click()"); b2 = await E("SENT"); await E("document.querySelector('[data-act=post-now]').click()"); await p.wait_for_timeout(100); await E("document.querySelector('[data-act=ask388]').click()"); r = [a, b2, await E("SENT")]; ok(r == [0, 0, 1], f"{t}: nothing goes out before the answer; then once", r)
    # N32: the coloring book on paper
    for z, (pw, ph) in {"a4": (794, 1123), "post": (1080, 1350)}.items():
        await E("z=>{S.cb.size=z;const c=document.createElement('canvas');c.width=720;c.height=1280;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,720,1280);x.strokeRect(1,1,718,1278);const u=c.toDataURL();CB.pages=[1,2].map(i=>({title:'t'+i,cap:'كلمات طويلة '.repeat(12),art:u}))}", z); await go("coloring")
        r = await E("()=>[...document.querySelectorAll('.pp388')].map(s=>{const a=s.getBoundingClientRect(),cs=getComputedStyle(s),i=s.querySelector('img').getBoundingClientRect(),pad=parseFloat(cs.paddingLeft);return[+(a.width/a.height).toFixed(2),i.left>=a.left+pad-1&&i.right<=a.right-pad+1&&i.top>=a.top+pad-2&&i.bottom<=a.bottom-pad+2]})"); want = round((210 / 297) if z == "a4" else 0.8, 2); ok(len(r) == 2 and all(abs(x[0] - want) < .02 and x[1] for x in r), f"{t}: {z}: the page's edge and margins, the drawing inside", r)
        if z == "a4": await shot("coloring")
        q = await c.new_page(); await q.set_viewport_size({"width": pw - 90, "height": ph - 90}); await q.set_content("<body style='margin:0'>" + await E("cbPrintHTML()") + "</body>"); r = await q.evaluate("[...document.querySelectorAll('.pg')].map(p=>{const a=p.getBoundingClientRect();return[...p.children].every(k=>{const b=k.getBoundingClientRect();return b.top>=a.top-1&&b.bottom<=a.bottom+1&&b.left>=a.left-1&&b.right<=a.right+1})&&a.height<=innerHeight})"); ok(len(r) == 3 and all(r), f"{t}: {z}: nothing is cut on the printed page", r); await q.close()
    # N25: numbered steps; a removed picture isn't the video's start any more
    await E("()=>{S.jobs=[J('m1','image','complete',{mb347:{bid:MB347().bid}},{resultUrl:'data:image/gif;base64,R0lGODlhAQABAAAAACw='})];MB347().sel='m1'}"); await go("board347"); x = await E("()=>{const f=document.querySelector('[data-act=mb347-vid]').disabled;S.jobs=[];renderView();return[f,document.querySelector('[data-act=mb347-vid]').disabled,getComputedStyle(document.querySelector('.nd347>header'),'::before').content]}"); ok(x[0] is False and x[1] is True and "counter" in x[2], f"{t}: the moodboard's steps are numbered; a removed picture must be replaced", x)
    ok(not errs, f"{t}: no page errors", errs[:3]); await c.close()
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--no-sandbox"]); await asyncio.gather(one(b, "en", 1440, 900), one(b, "ar", 390, 844)); await b.close()
    print("v388 quality:", "OK" if not bad else f"{len(bad)} FAILED"); sys.exit(1 if bad else 0)
asyncio.run(main())
