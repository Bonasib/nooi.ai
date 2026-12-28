# Home create box: nooi button + one model chip (sheet), bots, durations, send, results appear under the box (no page change),
# Approve opens the editor (video) or the Images page (image). Demo mode (jobs simulated in the browser).
import asyncio, json, os, subprocess, time, urllib.request
from playwright.async_api import async_playwright

PORT = 8095
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

async def main():
    srv = subprocess.Popen(["node", "server.js"], cwd=ROOT, env=dict(os.environ, PORT=str(PORT), SECRET_KEY="h" * 32), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    out, fails = {}, []
    try:
        for _ in range(60):
            try: urllib.request.urlopen(f"http://localhost:{PORT}/", timeout=1); break
            except Exception: time.sleep(.25)
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for w in (390, 1280):
                ctx = await b.new_context(viewport={"width": w, "height": 900}, is_mobile=w < 800, has_touch=w < 800)
                pg = await ctx.new_page(); errs = []
                pg.on("pageerror", lambda e, errs=errs: errs.append(str(e)[:200]))
                await pg.route("**/*", lambda r: r.continue_() if "localhost" in r.request.url else r.abort())
                await pg.goto(f"http://localhost:{PORT}/"); await pg.wait_for_timeout(1200)
                E = pg.evaluate; await pg.wait_for_function("()=>API.mode==='server'&&!!API.cfg", timeout=20000); await pg.wait_for_timeout(300)   # (else the server's settings arrive after "demo" is chosen and the demo results never finish)
                await E("()=>{API.mode='demo';S.myPlan='studio';QK361.pin=true;S.langAsked=true;document.getElementById('langsug')?.remove();S.lang='en';S.user={name:'T',method:'google'};AU.showAuth=false;S.credits=5000;S.hf.out=[];S.hf.n=2;S.hf.tab='image';go('home');renderAll()}")
                row = await E("()=>[...document.querySelectorAll('.hfmrow .hfmi')].map(b=>b.dataset.act)")
                await E("()=>document.querySelector('.hfmi[data-act=hf-model]').click()"); await pg.wait_for_timeout(200); await E("()=>document.querySelector('.hfmodel[data-v=nanopro]').click()"); await pg.wait_for_timeout(200)
                picked = await E("()=>S.hf.iModel")
                await E("()=>{document.querySelector('#hfq').value='a red fox in snow';document.querySelector('.hfsend').click()}")
                await pg.wait_for_timeout(400)
                stay = await E("()=>S.view"); cards = await E("()=>document.querySelectorAll('.hfres .hfrc').length")
                await pg.wait_for_function("()=>S.hf.out.length&&S.hf.out.every(id=>(S.jobs.find(j=>j.id===id)||{}).status==='complete')&&S.jobs.filter(j=>S.hf.out.includes(j.id)).some(j=>j.kind==='image')", timeout=60000); await pg.wait_for_selector("[data-act=hfr-ok]", state="attached"); await pg.wait_for_timeout(500)
                done = await E("()=>S.hf.out.map(id=>S.jobs.find(j=>j.id===id).status)")
                await E("()=>document.querySelector('[data-act=hfr-ok]').click()"); await pg.wait_for_timeout(300)
                img_view = await E("()=>S.view")
                await E("()=>{go('home');S.hf.tab='video';S.hf.vModel='auto';renderView()}")
                auto_first = await E("async()=>{const b=document.querySelector('.hfmi');const ok=b.classList.contains('eng171')&&b.dataset.act==='hf-model'&&/nooi/.test(b.textContent);b.click();await new Promise(r=>setTimeout(r,200));document.querySelector('.hfmodel[data-v=auto]').click();await new Promise(r=>setTimeout(r,200));return ok&&nooiOn()&&!!document.querySelector('.hfbots .botstrip')&&HF_DURS.filter(hfDurOK).includes(30)}")   # (v171: the nooi Auto chip holds the engines — it opens their list, nooi Auto first)
                await E("()=>{document.querySelector('#hfq').value='waves at sunset';document.querySelector('.hfsend').click()}")
                await pg.wait_for_function("()=>S.hf.out.length&&S.hf.out.every(id=>(S.jobs.find(j=>j.id===id)||{}).status==='complete')&&S.jobs.filter(j=>S.hf.out.includes(j.id)).some(j=>j.kind==='video')", timeout=60000); await pg.wait_for_selector("[data-act=hfr-ok]", state="attached"); await pg.wait_for_timeout(500)
                await E("()=>document.querySelector('[data-act=hfr-ok]').click()"); await pg.wait_for_timeout(300)
                vid_view = await E("()=>S.view")
                # the bots keep the model the client picked (never switch back to nooi) and allow 30 s with it
                await E("()=>{go('home');S.hf.tab='video';S.hf.vModel='auto';S.hf.bots=true;renderView()}")
                await E("()=>document.querySelector('.hfmi[data-act=hf-model]').click()"); await pg.wait_for_timeout(200); await E("()=>document.querySelector('.hfmodel[data-v=kling30]').click()"); await pg.wait_for_timeout(200)
                await E("()=>{document.querySelector('[data-act=hf187-set]').click();document.querySelector('#modalRoot [data-act=hfx-bots]').click();closeSheet()}"); await pg.wait_for_timeout(150)
                off = await E("()=>[S.hf.vModel,S.hf.bots,!!document.querySelector('.hfbots'),Math.max(...HF_DURS.filter(hfDurOK))]")
                await E("()=>{document.querySelector('[data-act=hf187-set]').click();document.querySelector('#modalRoot [data-act=hfx-bots]').click();closeSheet()}"); await pg.wait_for_timeout(150)
                on = await E("()=>[S.hf.vModel,S.hf.bots,!!document.querySelector('.hfbots .botstrip'),Math.max(...HF_DURS.filter(hfDurOK))]")
                bots_keep = off == ["kling30", False, False, 30] and on == ["kling30", True, True, 30]   # (v132: any engine goes long — the server's agents plan the parts either way)
                # audio results: compact player with play/pause, time and sound; the right example and price per audio type
                await E("()=>{const n=8000,b=new ArrayBuffer(44+n*2),d=new DataView(b),w=(o,s)=>[...s].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));w(0,'RIFF');d.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,8000,true);d.setUint32(28,16000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);w(36,'data');d.setUint32(40,n*2,true);for(let i=0;i<n;i++)d.setInt16(44+i*2,Math.sin(i/3)*8000,true);S.jobs.push({id:'aud1',kind:'music',status:'complete',prompt:'calm oud',created:Date.now(),resultUrl:URL.createObjectURL(new Blob([b],{type:'audio/wav'}))});S.hf.out=['aud1'];S.hf.tab='audio';S.hf.audio='music';S.hf.prompt='';renderView()}")
                await pg.wait_for_timeout(600)
                aud = await E("()=>{const c=document.querySelector('.hfrc.aud');return c?{h:c.querySelector('.hfrm').getBoundingClientRect().height,svg:Math.max(...[...c.querySelectorAll('svg')].map(s=>s.getBoundingClientRect().width)),play:!!c.querySelector('[data-act=hfap]'),mute:!!c.querySelector('[data-act=hfam]'),t:c.querySelector('.hfat .t').textContent,ph:document.querySelector('#hfq').placeholder,cost:+document.querySelector('.hfcost').textContent}:null}")
                await E("()=>document.querySelector('[data-act=hfam]').click()")
                muted = await E("()=>document.querySelector('.hfaud audio').muted")
                mus_ph = await E("()=>HF_PH.audio_music.map(x=>L(x[0],x[1]))")   # (the example is picked at random from the music ones)
                # avatar: when it is done, offer to use the face in a scene, UGC ad, poster, post or a new line
                await E("()=>{S.hf.out=[];S.hf.tab='avatar';M.hfRef={url:'/logo.png',remote:'/logo.png',name:'face.png'};renderView();document.querySelector('#hfq').value='hello';document.querySelector('.hfsend').click()}")
                for _ in range(20):
                    await pg.wait_for_timeout(1000)
                    if await E("()=>S.hf.out.length&&S.jobs.find(j=>j.id===S.hf.out[0]).status==='complete'"): break
                use = await E("()=>[...document.querySelectorAll('.hfuc')].map(b=>b.dataset.act)")
                await E("()=>document.querySelector('[data-act=hfu-ugc]').click()"); await pg.wait_for_timeout(200)
                ugc = await E("()=>[S.hf.tab,S.hf.aspect,!!(M.hfRef&&M.hfRef.url),S.draft.type]")
                if use != ["hfe-ed","hfu-scene","hfu-ugc","hfu-poster","hfu-post","hfu-talk"] or ugc != ["video","9:16",True,"ugc"]: fails.append(f"{w}: avatar use-in {use} {ugc}")
                await E("()=>{S.hf.out=['aud1'];S.hf.tab='audio';renderView()}"); await pg.wait_for_timeout(300)
                # × removes the reference photo; nooi Studio 2.0 plans each shot (lighter model between hero shots) and shows the saving
                await E("()=>{S.hf.tab='avatar';M.hfRef={url:'/logo.png',remote:'/logo.png',name:'f.png'};renderView()}")
                await E("()=>document.querySelector('.hfrefx').click()"); refx = await E("()=>!M.hfRef&&!!document.querySelector('.hfang.add')")
                await E("()=>{S.myPlan='studio';S.hf.tab='video';S.hf.vModel='auto';S.hf.bots=true;S.hf.dur=30;S.hf.prompt='A woman runs through a neon market';renderView()}")
                plan = await E("()=>{const p=hfStudioP();return[p.n,p.shots[0].m===p.shots[2].m,p.shots[1].m!==p.shots[0].m,p.total<p.all,+document.querySelector('.hfcost').textContent===p.total,!!document.querySelector('.hfbots.pro .hfstplan')]}")
                if not refx or plan != [3, True, True, True, True, True]: fails.append(f"{w}: photo x {refx} / studio plan {plan}")
                await E("()=>{S.hf.out=['aud1'];S.hf.tab='audio';renderView()}"); await pg.wait_for_timeout(300)
                # v67: send bar above the bots, the plan written by the bots, results grouped by type, select many → folder / project
                lay = await E("()=>{S.hf.tab='video';renderView();const b=document.querySelector('.hfbox .hf187row'),t=document.querySelector('.hfbox .hfbots');return[!!b&&!!t&&b.getBoundingClientRect().top<t.getBoundingClientRect().top,document.querySelectorAll('.hbl').length>=7,document.querySelectorAll('.hbl .mdl').length===3]}")
                await E("()=>{const mk=(id,kind)=>({id,kind,status:'complete',prompt:id,created:Date.now(),progress:1,pal:PALS[0],seed:1,dur:5,aspect:'16:9'});S.jobs.push(mk('gv','video'),mk('gi','image'),mk('gm','music'));S.hf.out=['gv','gi','gm'];S.hf.tab='video';renderView()}")
                grp = await E("()=>[...document.querySelectorAll('.hfgrp')].map(g=>g.dataset.g)")
                await E("()=>{document.querySelector('[data-act=hfs-mode]').click();document.querySelector('.hfrc[data-id=gv]').click();document.querySelector('.hfrc[data-id=gi]').click();document.querySelector('[data-act=hfs-folder]').click();document.querySelector('#hffdn').value='F1';document.querySelector('[data-act=hfs-fdnew]').click()}")
                fd = await E("()=>(S.folders||[]).filter(f=>f.name==='F1').map(f=>f.items.join(','))")
                if lay != [True, True, True] or grp != ["video","image","audio"] or fd != ["gv,gi"]: fails.append(f"{w}: v67 layout/plan {lay} groups {grp} folder {fd}")
                await E("()=>{S.hf.out=['aud1'];S.hf.tab='audio';renderView()}"); await pg.wait_for_timeout(300)
                audio_ok = bool(aud) and aud["h"] < 160 and aud["svg"] <= 48 and aud["play"] and aud["mute"] and aud["t"].endswith("0:01") and aud["ph"] in mus_ph and aud["cost"] == 15 and muted
                r = {"modelRow": row, "picked": picked, "stayedOnHome": stay, "cards": cards, "statuses": done, "approveImage": img_view, "autoFirst": auto_first, "approveVideo": vid_view, "botsKeepModel": [off, on], "audio": aud, "errors": errs}
                out[w] = r
                if not (row and row[0] == "hf-model" and "hfx-nooi" not in row and row.count("hf-model") == 1 and picked == "nanopro"): fails.append(f"{w}: model row")   # (v171: one chip — nooi Auto with the engines inside)
                if stay != "home" or cards != 2: fails.append(f"{w}: results not under the box ({stay}, {cards})")
                if done != ["complete", "complete"]: fails.append(f"{w}: images did not finish {done}")
                if img_view != "image" or vid_view != "edit": fails.append(f"{w}: approve went to {img_view}/{vid_view}")
                if not auto_first: fails.append(f"{w}: nooi button / bots / 30 s")
                if not bots_keep: fails.append(f"{w}: bots switched the model {off} {on}")
                if not audio_ok: fails.append(f"{w}: audio card {aud} muted={muted}")
                if errs: fails.append(f"{w}: page errors {errs}")
                await ctx.close()
            await b.close()
    finally:
        srv.terminate()
    print(json.dumps({"fails": fails, "detail": out}, indent=1))
    raise SystemExit(1 if fails else 0)

asyncio.run(main())
