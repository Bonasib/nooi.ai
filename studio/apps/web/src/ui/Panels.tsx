// The rail and its panels: Media (the library), Audio, Text, Captions, Effects (+ transitions), Color, AI.
import { AnglesPanel } from "./Angles378";
import { ScenesPanel } from "./Scenes380";   // (v380) scenes from one take
import { StockPanel } from "./Stock378";
import { BehindPanel } from "./Behind360";
import { SplitPanel } from "./Split370";
import { LayersPanel } from "./Layers369";
import { BinBar, matte360, pickTile, sortAssets, useBin } from "./Bin360";
import { retryExact } from "../exactfill360";
import { relink360 } from "../relink360";
import { tc360 } from "../time360";
import { AiEditPanel } from "./AiEdit359";   // v359: edit a part of a clip with AI (place, outfit, light, view, camera, look)
import { AiVoice } from "./Voice297";
import { AiSound } from "./AiSound357";
import { AvatarsPanel } from "./Avatars328";   // (v328) the AI avatars
import { useTranslation } from "react-i18next";
import { CodeMusic } from "./Music";
import { useEffect, useRef, useState } from "react";
import type { DragEvent } from "react";
import { Btn, Icon, Slider } from "@nooi/ui";
import { setTrackDuck } from "../actions278";
import { EFFECTS, FONTS, LOOKS, TEXT_TEMPLATES, TRANSITIONS, beatTrack, uid } from "@nooi/editor-core";
import * as C from "@nooi/editor-core";
import type { Asset } from "@nooi/editor-core";
import { editor, toast, ui, useProject, useUI, playerRef, autosave } from "../state";
import type { Rail } from "../state";
import { assetFromJob, decodeSound, fileOf, importFiles, monoOf, uploadAsset } from "../media/library";
import { api } from "../api";
import * as A from "../actions";
import { StickersPanel, LogoPanel, SfxPanel, EffectTiles, MotionTiles, AiGenPanel, TemplatesPanel } from "./Extras";
import { AIPanel } from "./AIPanel";
import { CaptionsPanel } from "./Captions";
import { voiceOver } from "./Shell";
import { RestylePanel } from "./Restyle";
import { TextFxGrid } from "./TextFx";
import { MotionGallery } from "../motion/Gallery";
import { ReplacePanel } from "./Replace";
import { BackdropPanel } from "./Backdrop";
import { findShots377, footage377 } from "../shots377";
import type { Shot377 } from "../crew377";
import { Shots377, shotSay377 } from "./Agents377";
import { RecastPanel } from "./Recast";
import { ExtendPanel } from "./Extend";   // v242: Extend with AI
import { AutoPanel } from "./Auto";
import { relinkOffline } from "./Interchange355";
import { LightPanel } from "./Light355";   // (v355) studio lighting
import { EffectLibrary, TransitionLibrary, LookTiles } from "./Lib278";

// (v355) in the order of the work: bring media in · build the edit · the look (transitions, effects, light) · sound · extras · AI
export const RAILS: [Rail, string][] = [["media", "media"], ["stock", "stock"], ["templates", "template"], ["titles", "text"], ["transitions", "transitions"], ["effects", "effects"], ["light", "lamp"], ["audio", "audio"], ["stickers", "sticker"], ["people", "users"], ["auto", "wand"]];
const RAIL_GAP = new Set<Rail>(["templates", "audio", "people"]);   // a thin line before each group
// (v377) Simple leaves out the sections most edits never open
const PRO_ONLY = new Set<Rail>(["light", "people"]);
/** `tabs`: the row of icons over the library (computers and tablets) — the open one shows its name; `mobile`: the phone's foot;
 *  `toggle`: a phone held sideways, where a second tap closes the section */
export function RailBar({ mobile, toggle, tabs }: { mobile?: boolean; toggle?: boolean; tabs?: boolean }) {
  const { t } = useTranslation(); const rail = useUI((s) => s.rail); const open = useUI((s) => s.panelOpen); const pro = useUI((s) => s.level) === "pro"; const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (tabs) ref.current?.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [rail, tabs]);
  return (
    <nav className={mobile ? "mrail" : "rail" + (tabs ? " tabs377" : "")} aria-label={t("rail.label")} ref={ref}>
      {RAILS.filter(([k]) => pro || mobile || !PRO_ONLY.has(k) || rail === k).map(([k, ic]) => (
        <button key={k} type="button" className={!tabs && RAIL_GAP.has(k) ? "rgap" : undefined} aria-pressed={rail === k && (!(mobile || toggle) || open)} aria-label={t("rail." + k)} title={tabs ? t("rail." + k) : undefined} onClick={() => ui.set({ rail: k, panelOpen: mobile || toggle ? !(rail === k && open) : true })} data-testid={"rail-" + k}>
          <Icon name={ic} size={tabs ? 18 : 20} /><span>{t("rail." + k)}</span>
        </button>
      ))}
    </nav>
  );
}
/** (v377) the library beside the timeline: its sections on top, and a button that gives it the full height of the editor */
export function Library() {
  const { t } = useTranslation(); const big = useUI((s) => s.libBig);
  return <section className="lib377"><RailBar tabs /><Btn icon={big ? "shrink" : "expand"} ghost className="libbig" label={t(big ? "ag377.shrink" : "ag377.expand")} pressed={big} onClick={() => ui.set({ libBig: !big })} testid="lib-big" /><Panel /></section>;
}
/** (v373) changes when the server answers or someone signs in / out: a panel opened before that said "needs the nooi server" and stayed so */
function useSite373() { const k = () => (api.online ? "on:" : "off:") + (api.me.uid || (api.me.signedIn ? "in" : "")); const [s, set] = useState(k); useEffect(() => {
  // (v380) not under someone's typing: the panel waits until they leave the box
  const f = () => { const a = document.activeElement as HTMLElement | null; if (a?.matches("input,textarea") && a.closest(".pbody")) { a.addEventListener("blur", () => setTimeout(f, 60), { once: true }); return; } set(k()); };
  f(); return api.on(f); }, []); return s; }
export function Panel() {
  const rail = useUI((s) => s.rail); const { t } = useTranslation(); const site = useSite373();
  return (
    <section className="panel" aria-label={t("rail." + rail)}>
      <h2 className="ns-h2 phead">{t("rail." + rail)}</h2>
      <div className="pbody" key={rail === "media" ? "media" : site}>
        {rail === "media" && <MediaPanel />}{rail === "stock" && <StockTabs />}{rail === "people" && <PeopleTabs />}{rail === "auto" && <AutoPanel />}{rail === "audio" && <AudioTabs />}{rail === "titles" && <TitleTabs />}
        {rail === "transitions" && <TransitionsPanel />}{rail === "effects" && <EffectsPanel />}{rail === "light" && <LightPanel />}{rail === "stickers" && <StickerTabs />}{rail === "templates" && <TemplatesPanel />}
      </div>
    </section>
  );
}
function Sub({ rail, tabs }: { rail: Rail; tabs: string[] }) {
  const { t } = useTranslation(); const cur = subOf(useUI((s) => s.sub[rail]), tabs);
  return <div className="subtabs" role="tablist">{tabs.map((x) => <button key={x} role="tab" type="button" aria-selected={cur === x} onClick={() => ui.set((s) => ({ sub: { ...s.sub, [rail]: x } }))}>{t("sub." + x)}</button>)}</div>;
}
// (v329) a tab saved before a move (e.g. "avatars" under Audio) falls back to the first tab
const subOf = (v: string | undefined, tabs: string[]) => (v && tabs.includes(v) ? v : tabs[0]);
export const dragAsset = (e: DragEvent, a: Asset) => { e.dataTransfer.setData("application/x-nooi-asset", a.id); e.dataTransfer.effectAllowed = "copy"; };

// ---------------- Media: upload, drop, folders, "made on nooi"
export function MediaPanel() {
  const { t } = useTranslation(); const p = useProject(); const folder = useUI((s) => s.folder); const sub = useUI((s) => s.sub.media) || "files";
  const [busy, setBusy] = useState(0); const [note, setNote] = useState(""); const [prog, setProg] = useState<Record<string, number>>({}); const [jobs, setJobs] = useState<Asset[] | null>(null); const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (sub === "nooi" && jobs == null) api.init().then(() => api.jobs()).then((js) => setJobs(js.filter((j) => ["complete", "done"].includes(j.status)).map((j) => assetFromJob({ ...j, resultUrl: j.resultUrl || (j as { url?: string }).url })).filter(Boolean) as Asset[])); }, [sub, jobs]);
  const add = async (files: FileList | File[]) => {
    setBusy((b) => b + 1);
    const r = await importFiles(files, folder, (a) => { A.addAssets([a]); }, (name, k, step) => setNote(t(step === "up" ? "cine355.up" : "cine355.convert", { name, n: Math.round(k * 100) })));
    setBusy((b) => b - 1); setNote("");
    if (r.skipped.length) toast(t("media.skipped", { names: r.skipped.slice(0, 3).join(", ") }), "warn");
    if (r.signIn?.length) toast(t("cine355.signIn", { names: r.signIn.slice(0, 3).join(", ") }), "warn");
    // (v355) a file an imported edit was waiting for takes the offline one's place — its clips play again
    const moved = relinkOffline(r.assets); if (moved.size) toast(t("ix355.relinked", { n: moved.size }), "ok");
    const fresh = r.assets.filter((a) => !r.reusedIds?.includes(a.id));
    if (r.reused?.length) toast(t("media.already", { n: r.reused.length, names: r.reused.slice(0, 3).join(", ") }), "info");
    if (fresh.length) toast(t("media.added", { n: fresh.length }), "ok");
    for (const a0 of fresh) if (a0.kind !== "font") { const id = moved.get(a0.id) || a0.id; const a = { ...a0, id }; uploadAsset(a, (k) => setProg((s) => ({ ...s, [id]: k }))).then((url) => {
      setProg((s) => { const o = { ...s }; delete o[id]; return o; });
      if (url) { editor.run("uploaded", (d) => { if (d.assets[id]) d.assets[id] = { ...d.assets[id], src: url }; }); editor.past.pop(); autosave(); }
    }); }
  };
  const sort = useBin((s) => s.sort);   // (v360) Newest · Numeric file name · Name; matte / mask files in their own group
  const inFolder = Object.values(p.assets).filter((a) => (a.folder || null) === folder);
  const assets = sortAssets(inFolder.filter((a) => !matte360(a)), sort); const mattes = sortAssets(inFolder.filter(matte360), "num"); const shown = assets.map((a) => a.id);
  const newFolder = () => { const name = prompt(t("media.folderName")) || ""; if (name.trim()) A.run("folder", (d) => { d.folders.push({ id: uid("f"), name: name.trim().slice(0, 40), parent: folder }); }); };
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) add(e.dataTransfer.files); };
  return (
    <div className={"media" + (over ? " over" : "")} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={drop}>
      <Sub rail="media" tabs={["files", "nooi"]} />
      {sub === "files" ? (<>
        <div className="addrow">
          <Btn icon="upload" primary onClick={() => fileRef.current?.click()} testid="upload">{t("media.upload")}</Btn>
          <Btn icon="folder" onClick={newFolder}>{t("media.newFolder")}</Btn>
          <input ref={fileRef} type="file" multiple hidden accept="video/*,image/*,audio/*,.cube,.ttf,.otf,.woff,.woff2,.mxf,.mov,.r3d,.braw,.ari,.dng,.exr,.dpx,.tif,.tiff,.cr2,.cr3,.nef,.arw,.raf,.heic,.psd,.mts,.m2ts,.avi,.aif,.aiff,.caf" onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ""; }} data-testid="file-input" />
        </div>
        {!assets.length && <p className="hint">{t("media.hint")}</p>}
        {footage377().length > 0 && <FindShot />}
        {(assets.length > 0 || mattes.length > 0) && <BinBar shown={assets} />}
        {busy > 0 && <p className="hint busy">{note || t("media.reading")}</p>}
        {folder && <button type="button" className="crumb" onClick={() => ui.set({ folder: p.folders.find((f) => f.id === folder)?.parent || null })}><Icon name="prev" size={14} />{p.folders.find((f) => f.id === folder)?.name}</button>}
        <div className="lib">
          {p.folders.filter((f) => (f.parent || null) === folder).map((f) => (
            <button key={f.id} type="button" className="libf" onClick={() => ui.set({ folder: f.id })}
              onDragOver={(e) => { if (e.dataTransfer.types.includes("application/x-nooi-asset")) e.preventDefault(); }}
              onDrop={(e) => { const id = e.dataTransfer.getData("application/x-nooi-asset"); if (id) { e.preventDefault(); e.stopPropagation(); A.run("move to folder", (d) => { if (d.assets[id]) d.assets[id].folder = f.id; }); } }}>
              <Icon name="folder" size={20} /><span>{f.name}</span><small>{Object.values(p.assets).filter((a) => a.folder === f.id).length}</small>
            </button>
          ))}
          {assets.map((a) => <AssetTile key={a.id} a={a} prog={prog[a.id]} shown={shown} />)}
        </div>
        {mattes.length > 0 && <><h3 className="ns-lbl matteh" data-testid="mattes">{t("x360.mattes", { n: mattes.length })}</h3><p className="hint">{t("x360.mattesHint")}</p>
          <div className="lib">{mattes.map((a) => <AssetTile key={a.id} a={a} prog={prog[a.id]} shown={mattes.map((x) => x.id)} />)}</div></>}
        {!assets.length && !p.folders.length && <div className="empty"><Icon name="upload" size={20} /><p>{t("media.empty")}</p></div>}
      </>) : (<>
        <p className="hint">{t("media.nooiHint")}</p>
        {jobs == null ? <p className="hint">{t("media.loading")}</p> : !jobs.length ? <p className="hint">{api.me.signedIn ? t("media.noJobs") : t("media.signIn")}</p> :
          <div className="lib">{jobs.map((a) => <AssetTile key={a.id} a={a} fromJob />)}</div>}
      </>)}
    </div>
  );
}
/** (v377) describe a shot and the moments that show it come up, from every video and picture of the project */
function FindShot() {
  const { t } = useTranslation(); const [q, setQ] = useState(""); const [busy, setBusy] = useState(false); const [r, setR] = useState<{ say: string; shots: Shot377[] } | null>(null);
  const go = async () => { const s = q.trim(); if (!s || busy) return; setBusy(true); setR(null); const x = await findShots377(s); setR({ say: shotSay377(t, s, x), shots: x.shots }); setBusy(false); };
  return <div className="find377"><form onSubmit={(e) => { e.preventDefault(); void go(); }}><Icon name="search" size={14} /><input className="ns-input" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ag377.find")} aria-label={t("ag377.find")} data-testid="find-shot" />
    {r ? <Btn icon="close" ghost label={t("ag377.clearFind")} onClick={() => { setR(null); setQ(""); }} /> : <button type="submit" className="ns-btn" disabled={!q.trim() || busy} data-testid="find-go">{t("ag377.findGo")}</button>}</form>
    {busy && <p className="hint busy"><b className="spin292" />{t("ag377.looking")}</p>}{r && <><p className="hint" dir="auto" data-testid="find-say">{r.say}</p>{r.shots.length > 0 && <Shots377 shots={r.shots} />}</>}</div>;
}
function AssetTile({ a, prog, fromJob, shown }: { a: Asset; prog?: number; fromJob?: boolean; shown?: string[] }) {
  const { t } = useTranslation();
  const ic = a.kind === "audio" ? "audio" : a.kind === "lut" ? "color" : a.kind === "font" ? "text" : a.kind === "image" ? "image" : "film";
  const add = () => { if (fromJob && !editor.project.assets[a.id]) A.addAssets([a]); A.addAsset(editor.project.assets[a.id] || a); };
  const picked = useBin((s) => s.sel.includes(a.id));
  // (v360) a video or sound is placed only once its exact length is known; one that can't be read says so (Retry · Relink)
  const av = a.kind === "video" || a.kind === "audio"; const measuring = av && !a.unreadable && !a.offline && !C.exactDur(a);
  return (
    <div className={"libi" + (a.offline && !a.src ? " offline" : "") + (picked ? " picked" : "") + (a.unreadable ? " bad" : "")} aria-selected={shown ? picked : undefined} title={a.offline && !a.src ? t("ix355.offlineTip", { path: a.offline }) : undefined} draggable onDragStart={(e) => { if (fromJob && !editor.project.assets[a.id]) A.addAssets([a]); dragAsset(e, a); }} data-testid="asset">
      {shown && !fromJob && <input type="checkbox" className="libsel" checked={picked} aria-label={t("x360.pick", { name: a.name })} title={t("x360.pickTip")}
        onClick={(e) => { e.preventDefault(); pickTile(a.id, shown, e); }} onChange={() => undefined} data-testid="asset-pick" />}
      {a.unreadable && <span className="libbad" role="status" data-testid="asset-unreadable"><b>{t("x360.unreadableTile")}</b>
        <button type="button" onClick={() => retryExact(a.id)} data-testid="asset-retry">{t("x360.retry")}</button>
        <label className="relink">{t("x360.relink")}<input type="file" hidden accept={a.kind === "audio" ? "audio/*" : "video/*"} data-testid="asset-relink" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) await relink360(a.id, f); }} /></label></span>}
      <button type="button" className="libp" disabled={measuring || !!a.unreadable} onClick={(e) => { if (shown && (e.shiftKey || e.metaKey || e.ctrlKey)) { pickTile(a.id, shown, e); return; } add(); }} aria-label={t("media.addOne", { name: a.name })} title={t("media.addOne", { name: a.name })}>
        {a.thumb ? <img src={a.thumb} alt="" draggable={false} /> : a.waveform ? <Wave peaks={a.waveform} /> : <span className="libic"><Icon name={ic} size={20} /></span>}
        {measuring ? <i className="meas" data-testid="asset-measuring">{t("x360.measuring")}</i> : C.exactDur(a) ? <i dir="ltr">{a.frames && a.fps ? tc360(C.exactDur(a), a.fps) : fmt(C.exactDur(a))}</i> : null}
        {a.offline && !a.src && <b className="offl" data-testid="asset-offline">{t("ix355.offline")}</b>}
        <span className="plus" aria-hidden="true"><Icon name="plus" size={14} /></span>
        {prog != null && <span className="upl" style={{ width: Math.round(prog * 100) + "%" }} aria-label={t("media.uploading")} />}
      </button>
      <span className="libn" dir="auto">{a.name}</span>
      {!fromJob && <button type="button" className="libx" aria-label={t("media.remove", { name: a.name })} onClick={() => {
        const used = editor.project.tracks.some((tr) => tr.clips.some((c) => c.type === "media" && (c.asset === a.id || c.lut?.asset === a.id)));
        if (used && !confirm(t("media.removeUsed"))) return;
        A.run("remove asset", (d) => { for (const tr of d.tracks) tr.clips = tr.clips.filter((c) => !(c.type === "media" && c.asset === a.id)); delete d.assets[a.id]; }); playerRef.current?.prune();
      }}><Icon name="close" size={14} /></button>}
    </div>
  );
}
export function Wave({ peaks: pk, color = "var(--teal)" }: { peaks: number[]; color?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = ref.current; if (!c) return; const W = (c.width = c.clientWidth * devicePixelRatio || 160), H = (c.height = c.clientHeight * devicePixelRatio || 40); const x = c.getContext("2d")!; x.clearRect(0, 0, W, H); x.fillStyle = getComputedStyle(c).color || color; const n = pk.length;
    for (let i = 0; i < W; i++) { const v = pk[Math.floor((i / W) * n)] || 0; const h = Math.max(1, v * H * 0.9); x.fillRect(i, (H - h) / 2, 1, h); } }, [pk, color]);
  return <canvas ref={ref} className="wave" style={{ color }} aria-hidden="true" />;
}
export const fmt = (s: number) => { const m = Math.floor(s / 60), x = Math.floor(s % 60); return m + ":" + String(x).padStart(2, "0"); };

// ---------------- Audio: the sounds you added, a voice-over, ducking, beats
function AudioPanel() {
  const { t } = useTranslation(); const p = useProject(); const rec = useUI((s) => s.rec);
  const sounds = Object.values(p.assets).filter((a) => a.kind === "audio");
  const findBeats = async () => {
    const c = A.sel1(); const a = c?.type === "media" ? p.assets[c.asset] : sounds[0]; if (!a) { toast(t("audio.pickMusic"), "info"); return; }
    const b = await fileOf(a); const ab = b && await decodeSound(b); if (!ab) { toast(t("audio.cantRead"), "warn"); return; }
    const tb = beatTrack(monoOf(ab), ab.sampleRate), raw = tb.beats; const off = c?.type === "media" ? c.start - c.in / c.speed : 0;
    A.run("beats", (d) => { d.beats = raw.map((x) => Math.round((off + x / (c?.type === "media" ? c.speed : 1)) * 1000) / 1000).filter((x) => x >= 0); });
    toast(t("audio.beats", { n: raw.length }) + (tb.bpm ? " · " + tb.bpm + " BPM" : ""), "ok");
  };
  return (<>
    <div className="addrow"><Btn icon={rec === "rec" ? "pause" : "mic"} pressed={rec !== "idle"} onClick={voiceOver} testid="voiceover">{rec === "rec" ? t("audio.stop") : t("audio.voiceover")}</Btn><Btn icon="beat" onClick={findBeats} testid="beats">{t("audio.findBeats")}</Btn></div>
    <span className="ns-lbl">{t("vx.title")}</span><AiVoice />
    <span className="ns-lbl">{t("audio.ducking")}</span>
    <label className="row"><input type="checkbox" checked={p.ducking.enabled} onChange={(e) => A.run("ducking", (d) => { d.ducking.enabled = e.target.checked; if (!d.ducking.voiceTracks.length) { const v = d.tracks.filter((x) => x.kind === "audio")[1] || d.tracks.find((x) => x.kind === "audio"); if (v) d.ducking.voiceTracks = [v.id]; } })} /> {t("audio.duckOn")}</label>
    {p.ducking.enabled && <>
      <label className="ns-field"><span>{t("audio.duckAmount")}<b>{Math.round(p.ducking.amount * 100)}%</b></span><input className="ns-range" type="range" min={0.1} max={0.95} step={0.05} value={p.ducking.amount} onChange={(e) => A.run("ducking", (d) => { d.ducking.amount = +e.target.value; })} /></label>
      <span className="hint">{t("audio.voiceTracks")}</span>
      <div className="chips">{p.tracks.filter((x) => x.kind === "audio").map((tr) => <button type="button" key={tr.id} className="chip" aria-pressed={p.ducking.voiceTracks.includes(tr.id)} onClick={() => A.run("ducking", (d) => { const v = d.ducking.voiceTracks; d.ducking.voiceTracks = v.includes(tr.id) ? v.filter((x) => x !== tr.id) : [...v, tr.id]; })}>{tr.name}</button>)}</div>
      <span className="hint">{t("pro2.duckEach")}</span>
      {p.tracks.filter((x) => x.kind !== "text" && !p.ducking.voiceTracks.includes(x.id)).map((tr) => <div key={tr.id} className="duck278"><Slider label={tr.name} value={tr.duck ?? p.ducking.amount} min={0} max={0.95} step={0.05} fmt={(v) => Math.round(v * 100) + "%"} onChange={(v) => setTrackDuck(tr.id, v)} testid={"duck-" + tr.name} />{tr.duck != null && <Btn icon="undo" ghost label={t("pro2.duckSame")} onClick={() => setTrackDuck(tr.id, null)} />}</div>)}
    </>}
    <span className="ns-lbl">{t("as357.title")}</span>
    <AiSound />
    <span className="ns-lbl">{t("cm.title")}</span>
    <CodeMusic />
    <span className="ns-lbl">{t("audio.yours")}</span>
    {sounds.length ? <div className="lib">{sounds.map((a) => <AssetTile key={a.id} a={a} />)}</div> : <p className="hint">{t("audio.none")}</p>}
  </>);
}

// ---------------- Text: templates (each drawn in its own style), fonts
function TextPanel() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang);
  return (<>
    <Btn icon="plus" primary onClick={() => A.addText("title")} testid="add-text">{t("text.add")}</Btn>
    <span className="ns-lbl">{t("text.templates")}</span>
    <div className="ns-grid tpl">
      {TEXT_TEMPLATES.map((x) => { const s = x.style as Record<string, unknown>; const st: React.CSSProperties = { fontFamily: `"${s.font}",var(--f)`, fontWeight: Number(s.weight) || 700, color: (s.color as string) || "#fff", WebkitTextStroke: s.stroke ? "1px #000" : undefined, textShadow: s.shadow ? "0 0 8px " + (s.shadow as { color: string }).color : undefined, background: s.box ? (s.box as { color: string }).color : undefined };
        return <button key={x.id} type="button" className="ns-tile tplt" onClick={() => A.addText(x.id)} draggable onDragStart={(e) => { e.dataTransfer.setData("application/x-nooi-text", x.id); }} data-testid={"tpl-" + x.id}><b style={st}>{lang === "ar" ? "أبجد" : "Aa"}</b><span>{lang === "ar" ? x.ar : x.en}</span></button>; })}
    </div>
    <TextFxGrid />
    <p className="hint">{t("text.fontsHint2", { n: FONTS.length })}</p>
  </>);
}

// ---------------- Effects (+ transitions): see one on the preview by pointing at it; tap to add
// Audio: music & voice · sound effects;  Text: text · stickers & graphics · logo
function AudioTabs() { const tabs = ["audio", "sfx"]; const sub = subOf(useUI((s) => s.sub.audio), tabs); return (<><Sub rail="audio" tabs={tabs} />{sub === "sfx" ? <SfxPanel /> : <AudioPanel />}</>); }
// (v329) the people tools have their own place: ready AI avatars and Recast (a person → your character)
function PeopleTabs() { const tabs = ["avatars", "recast"]; const sub = subOf(useUI((s) => s.sub.people), tabs); return (<><Sub rail="people" tabs={tabs} />{sub === "recast" ? <RecastPanel /> : <AvatarsPanel />}</>); }
function TitleTabs() { const sub = useUI((s) => s.sub.titles) || "text"; return (<><Sub rail="titles" tabs={["text", "mgfx", "captions", "behind"]} />{sub === "captions" ? <CaptionsPanel /> : sub === "mgfx" ? <MotionGallery /> : sub === "behind" ? <BehindPanel /> : <TextPanel />}</>); }   // (v360) Behind subject
function StickerTabs() { const sub = useUI((s) => s.sub.stickers) || "stickers"; return (<><Sub rail="stickers" tabs={["stickers", "logo"]} />{sub === "logo" ? <LogoPanel /> : <StickersPanel />}</>); }
// (v380) twelve tools in three groups, so the row stays short: make something new, change your video, take it apart
export const STOCK380: Record<string, string[]> = { make: ["aigen", "library378", "layers"], change: ["scenes380", "angles378", "aiedit", "replace", "extend", "restyle"], cut: ["split", "background", "aitools"] };
function StockTabs() { const { t } = useTranslation(); const sub = subOf(useUI((s) => s.sub.stock), Object.values(STOCK380).flat()), group = Object.keys(STOCK380).find((g) => STOCK380[g].includes(sub)) || "make", tabs = STOCK380[group]; return (<><div className="ns-seg stk380" role="tablist" aria-label={t("rail.stock")}>{Object.keys(STOCK380).map((g) => <button key={g} type="button" role="tab" aria-selected={g === group} aria-pressed={g === group} onClick={() => ui.set((s) => ({ sub: { ...s.sub, stock: STOCK380[g][0] } }))} data-testid={"stk-" + g}>{t("stk380." + g)}</button>)}</div><Sub rail="stock" tabs={tabs} />{sub === "scenes380" ? <ScenesPanel /> : sub === "aitools" ? <AIPanel /> : sub === "extend" ? <ExtendPanel /> : sub === "restyle" ? <RestylePanel /> : sub === "replace" ? <ReplacePanel /> : sub === "background" ? <BackdropPanel /> : sub === "layers" ? <LayersPanel /> : sub === "split" ? <SplitPanel /> : sub === "library378" ? <StockPanel /> : sub === "angles378" ? <AnglesPanel /> : sub === "aiedit" ? <AiEditPanel /> : <AiGenPanel />}</>); }
function EffectsPanel() {
  const { t } = useTranslation(); const sub = useUI((s) => s.sub.effects) || "effects"; const lang = useUI((s) => s.lang);
  const hover = (id: string | null) => ui.set({ preview: id });
  void hover; void lang;
  return (<>
    <Sub rail="effects" tabs={["effects", "filters", "weather", "erase", "motion"]} />
    {sub === "filters" ? <ColorPanel /> : <><p className="hint">{t("fx.hint." + sub)}</p>{sub === "motion" ? <MotionTiles /> : sub === "effects" ? <EffectLibrary /> : <EffectTiles group={sub} />}</>}
  </>);
}
function TransitionsPanel() { return <TransitionLibrary />; }

// ---------------- Color: looks, LUTs (.cube)
function ColorPanel() {
  const { t } = useTranslation(); const p = useProject(); const lang = useUI((s) => s.lang); const ref = useRef<HTMLInputElement>(null);
  const luts = Object.values(p.assets).filter((a) => a.kind === "lut");
  return (<>
    <p className="hint">{t("color.hint")}</p>
    <LookTiles />
    <span className="ns-lbl">LUT (.cube)</span>
    <div className="addrow"><Btn icon="upload" onClick={() => ref.current?.click()}>{t("color.importLut")}</Btn><input ref={ref} type="file" accept=".cube" hidden onChange={async (e) => { if (e.target.files) { const r = await importFiles(e.target.files); A.addAssets(r.assets); if (r.assets[0]) A.applyLut(r.assets[0].id); } e.target.value = ""; }} /></div>
    {luts.map((l) => <button key={l.id} type="button" className="ns-btn wide" onClick={() => A.applyLut(l.id)}><Icon name="color" size={14} />{l.name}</button>)}
    <p className="hint">{t("color.more")}</p>
  </>);
}
export function noop() { /* keeps the rail list stable for tests */ }
