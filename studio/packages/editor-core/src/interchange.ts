// (v355) Projects in from — and out to — other editors. In: Final Cut Pro / DaVinci Resolve (FCPXML), Premiere Pro / Resolve /
// Avid (Final Cut 7 XML "xmeml"), OpenTimelineIO (.otio — Resolve, Nuke Studio, Hiero, RV, Blender's importer), any editor's
// CMX3600 EDL and CapCut / JianYing drafts (draft_content.json). Out (besides FCPXML, EDL and MLT in nle.ts): Premiere XML and
// OTIO. The cuts, their order, the layers, speed, volume, titles and markers come across; the media is matched by file name
// (bring the files and they are relinked; the rest stay "offline" in the library until you add them). Our own code, written
// from the formats' public descriptions.
import type { Asset, AssetKind, MediaClip, Project, TextClip, Track } from "./schema";
import { emptyProject, mediaClip, textClip, track as mkTrack, uid } from "./defaults";
import * as T from "./timeline";
import { fileName, mainOf } from "./nle";

// ---------------------------------------------------------------- a small XML reader (elements, attributes, text, CDATA)
export interface XNode { name: string; attrs: Record<string, string>; kids: XNode[]; text: string }
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unesc = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e] ?? m);
export function parseXML(src: string): XNode {
  const root: XNode = { name: "#root", attrs: {}, kids: [], text: "" }; const stack = [root]; let i = 0; const n = src.length;
  while (i < n) {
    const lt = src.indexOf("<", i); const top = stack[stack.length - 1];
    if (lt < 0) { top.text += unesc(src.slice(i)); break; }
    if (lt > i) top.text += unesc(src.slice(i, lt));
    if (src.startsWith("<!--", lt)) { const e = src.indexOf("-->", lt + 4); i = e < 0 ? n : e + 3; continue; }
    if (src.startsWith("<![CDATA[", lt)) { const e = src.indexOf("]]>", lt + 9); top.text += src.slice(lt + 9, e < 0 ? n : e); i = e < 0 ? n : e + 3; continue; }
    if (src[lt + 1] === "?" || src[lt + 1] === "!") { const e = src.indexOf(">", lt); i = e < 0 ? n : e + 1; continue; }
    const gt = (() => { let q: string | null = null; for (let k = lt + 1; k < n; k++) { const ch = src[k]; if (q) { if (ch === q) q = null; } else if (ch === '"' || ch === "'") q = ch; else if (ch === ">") return k; } return n; })();
    const body = src.slice(lt + 1, gt); i = gt + 1;
    if (body[0] === "/") { const nm = body.slice(1).trim(); for (let k = stack.length - 1; k > 0; k--) if (stack[k].name === nm) { stack.length = k; break; } continue; }
    const self = body.endsWith("/"); const b = self ? body.slice(0, -1) : body; const m = /^([^\s/>]+)/.exec(b); if (!m) continue;
    const el: XNode = { name: m[1], attrs: {}, kids: [], text: "" };
    const re = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g; let a: RegExpExecArray | null; while ((a = re.exec(b.slice(m[1].length)))) el.attrs[a[1]] = unesc(a[3] ?? a[4] ?? "");
    top.kids.push(el); if (!self) stack.push(el);
  }
  return root.kids.find((k) => !k.name.startsWith("#")) || root;
}
const kid = (x: XNode | undefined, name: string) => x?.kids.find((k) => k.name === name);
const kids = (x: XNode | undefined, name: string) => (x ? x.kids.filter((k) => k.name === name) : []);
const txt = (x: XNode | undefined) => (x ? x.text.trim() : "");
const path = (x: XNode | undefined, ...names: string[]) => { let c = x; for (const nm of names) c = kid(c, nm); return c; };
function* walk(x: XNode): Generator<XNode> { yield x; for (const k of x.kids) yield* walk(k); }

// ---------------------------------------------------------------- the common shape every importer fills
export interface ImpMedia { key: string; name: string; path: string; kind: Exclude<AssetKind, "lut" | "font">; duration?: number; w?: number; h?: number }
export interface ImpClip { media: string; start: number; dur: number; in: number; speed?: number; reverse?: boolean; name?: string; volume?: number; muted?: boolean }
export interface ImpTrack { clips: ImpClip[]; name?: string }
export interface Imported {
  format: string; name: string; width: number; height: number; fps: number; media: ImpMedia[];
  video: ImpTrack[];   // bottom (the main track) → top
  audio: ImpTrack[]; titles: { start: number; dur: number; text: string }[]; markers: { t: number; name: string }[]; notes: string[];
}
const blank = (format: string, name = "Imported"): Imported => ({ format, name, width: 1920, height: 1080, fps: 30, media: [], video: [], audio: [], titles: [], markers: [], notes: [] });
export const baseName = (p: string) => { let s = String(p || ""); try { s = decodeURIComponent(s); } catch { /* as is */ } return s.replace(/^file:\/\/(localhost)?/i, "").split(/[\\/]/).pop() || s; };
const kindOfName = (n: string, hasVideo = true): ImpMedia["kind"] => /\.(png|jpe?g|webp|gif|bmp|tiff?|heic|psd|exr|dpx|tga)$/i.test(n) ? "image" : /\.(wav|mp3|m4a|aac|aiff?|flac|ogg|opus|caf)$/i.test(n) || !hasVideo ? "audio" : "video";

/** which editor a file came from */
export type TimelineFormat = "fcpxml" | "xmeml" | "edl" | "otio" | "capcut" | "unknown";
export function detectTimeline(name: string, text: string): TimelineFormat {
  const n = name.toLowerCase(), h = text.slice(0, 4000);
  if (/\.fcpxml(d)?$/.test(n) || /<fcpxml[\s>]/.test(h)) return "fcpxml";
  if (/<xmeml[\s>]/.test(h)) return "xmeml";
  if (/\.otio$/.test(n) || /"OTIO_SCHEMA"\s*:\s*"(Timeline|SerializableCollection)/.test(h)) return "otio";
  if (/draft_(content|info)/.test(n) || (/"materials"\s*:/.test(text) && /"tracks"\s*:/.test(text) && /"target_timerange"/.test(text))) return "capcut";
  if (/\.edl$/.test(n) || /^\s*TITLE:/m.test(h) || /^\d{3,6}\s+\S+\s+(V|A|AA|A2|B|AA\/V|A\/V)\s+[CDWK]/m.test(h)) return "edl";
  return "unknown";
}
export function importTimeline(name: string, text: string): Imported {
  const f = detectTimeline(name, text);
  if (f === "fcpxml") return fromFCPXML(text);
  if (f === "xmeml") return fromXMEML(text);
  if (f === "otio") return fromOTIO(JSON.parse(text));
  if (f === "capcut") return fromCapCut(JSON.parse(text));
  if (f === "edl") return fromEDL(text);
  throw Object.assign(new Error("This isn't a timeline file nooi can read"), { code: "format" });
}

// ---------------------------------------------------------------- FCPXML (Final Cut Pro 10.4+, DaVinci Resolve, Premiere's importer)
const fcpT = (v?: string) => { if (!v) return 0; const m = /^(-?\d+)(?:\/(\d+))?s$/.exec(v.trim()); return m ? +m[1] / (m[2] ? +m[2] : 1) : parseFloat(v) || 0; };
export function fromFCPXML(text: string): Imported {
  const x = parseXML(text); const out = blank("fcpxml");
  const fmts = new Map<string, XNode>(), assets = new Map<string, XNode>();
  for (const e of walk(x)) { if (e.name === "format" && e.attrs.id) fmts.set(e.attrs.id, e); if (e.name === "asset" && e.attrs.id) assets.set(e.attrs.id, e); }
  const seq = [...walk(x)].find((e) => e.name === "sequence"); if (!seq) throw Object.assign(new Error("No sequence in this FCPXML"), { code: "empty" });
  const proj = [...walk(x)].find((e) => e.name === "project"); out.name = proj?.attrs.name || "Final Cut project";
  const f = fmts.get(seq.attrs.format || ""); if (f) { out.width = +f.attrs.width || 1920; out.height = +f.attrs.height || 1080; const fd = fcpT(f.attrs.frameDuration); if (fd > 0) out.fps = Math.round((1 / fd) * 1000) / 1000; }
  const media = new Map<string, ImpMedia>();
  const mediaOf = (ref: string): ImpMedia | null => {
    if (media.has(ref)) return media.get(ref)!; const a = assets.get(ref); if (!a) return null;
    const src = a.attrs.src || kid(a, "media-rep")?.attrs.src || a.attrs.name || ref; const nm = baseName(src) || a.attrs.name || ref;
    const af = fmts.get(a.attrs.format || ""); const kind = a.attrs.hasVideo === "0" ? "audio" : kindOfName(nm, true);
    const m: ImpMedia = { key: ref, name: nm, path: src, kind, duration: a.attrs.duration ? fcpT(a.attrs.duration) : undefined, w: af ? +af.attrs.width || undefined : undefined, h: af ? +af.attrs.height || undefined : undefined };
    media.set(ref, m); return m;
  };
  const vl = new Map<number, ImpTrack>(), al = new Map<number, ImpTrack>();
  const lane = (n: number, audio: boolean) => { const M = audio ? al : vl; if (!M.has(n)) M.set(n, { clips: [] }); return M.get(n)!; };
  const speedOf = (e: XNode) => { const tm = kid(e, "timeMap"); const pts = kids(tm, "timept"); if (pts.length >= 2) { const a = pts[0], b = pts[pts.length - 1]; const dt = fcpT(b.attrs.time) - fcpT(a.attrs.time); if (dt > 0) return Math.abs((fcpT(b.attrs.value) - fcpT(a.attrs.value)) / dt) || 1; } return 1; };
  const volOf = (e: XNode) => { const v = kid(e, "adjust-volume")?.attrs.amount; if (!v) return 1; const db = parseFloat(v); return isFinite(db) ? Math.max(0, Math.min(2, 10 ** (db / 20))) : 1; };
  const place = (e: XNode, ref: string, abs: number, ln: number, inPt: number, dur: number) => {
    const m = mediaOf(ref); if (!m || dur <= 0) return; const audio = ln < 0 || m.kind === "audio"; inPt -= fcpT(assets.get(ref)?.attrs.start);   // source times count from the file's own first timecode
    lane(audio ? Math.min(-1, ln) : Math.max(0, ln), audio).clips.push({ media: m.key, start: abs, dur, in: Math.max(0, inPt), speed: speedOf(e), name: e.attrs.name, volume: volOf(e), muted: e.attrs.enabled === "0" });
  };
  // an element of a storyline at timeline time `abs` on lane `ln`; its connected children (lane="n") hang off its own time
  const item = (e: XNode, abs: number, ln: number) => {
    const S = fcpT(e.attrs.start), D = fcpT(e.attrs.duration);
    if (["asset-clip", "video", "audio"].includes(e.name) && e.attrs.ref) place(e, e.attrs.ref, abs, ln, S, D);
    else if (e.name === "clip" || e.name === "sync-clip" || e.name === "ref-clip" || e.name === "mc-clip") {
      // the media inside a clip: visible from S for D, each inner piece at its own offset with its own start
      for (const k of e.kids) if ((k.name === "video" || k.name === "audio" || k.name === "asset-clip") && k.attrs.ref && !k.attrs.lane) {
        const o = fcpT(k.attrs.offset), s = fcpT(k.attrs.start), d = fcpT(k.attrs.duration) || D; const a0 = Math.max(S, o), a1 = Math.min(S + D, o + d);
        if (a1 > a0) place(k, k.attrs.ref, abs + (a0 - S), ln, s + (a0 - o), a1 - a0);
      }
      if (e.name !== "clip" && e.name !== "sync-clip") out.notes.push("compound / multicam clips come in as their first angle only");
    } else if (e.name === "title") {
      const words = [...walk(e)].filter((q) => q.name === "text-style" || (q.name === "text" && !q.kids.length)).map((q) => q.text.trim()).filter(Boolean).join(" ").trim();
      if (words) out.titles.push({ start: abs, dur: D, text: words.slice(0, 400) });
    }
    for (const k of e.kids) {
      if (k.attrs.lane == null) { if (k.name === "marker" || k.name === "chapter-marker") out.markers.push({ t: abs + fcpT(k.attrs.start) - S, name: k.attrs.value || "" }); continue; }
      const kl = +k.attrs.lane || 0, kabs = abs + (fcpT(k.attrs.offset) - S);
      if (k.name === "spine") { const first = k.kids.length ? fcpT(k.kids[0].attrs.offset) : 0; for (const q of k.kids) item(q, kabs + fcpT(q.attrs.offset) - first, kl); }
      else item(k, kabs, kl);
    }
  };
  const spine = kid(seq, "spine"); for (const e of spine?.kids || []) if (e.name !== "transition") item(e, fcpT(e.attrs.offset), 0);
  for (const k of seq.kids) if (k.name === "marker") out.markers.push({ t: fcpT(k.attrs.start), name: k.attrs.value || "" });
  out.media = [...media.values()];
  out.video = [...vl.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]); out.audio = [...al.entries()].sort((a, b) => b[0] - a[0]).map((e) => e[1]);
  if (spine && spine.kids.some((k) => k.name === "transition")) out.notes.push("transitions are not brought across — add them again in nooi");
  return out;
}

// ---------------------------------------------------------------- Final Cut 7 XML / Premiere Pro XML / Resolve XML ("xmeml")
export function fromXMEML(text: string): Imported {
  const x = parseXML(text); const out = blank("xmeml");
  const seq = [...walk(x)].find((e) => e.name === "sequence"); if (!seq) throw Object.assign(new Error("No sequence in this XML"), { code: "empty" });
  out.name = txt(kid(seq, "name")) || "Premiere project";
  const rateOf = (e?: XNode) => { const r = kid(e, "rate"); const tb = +txt(kid(r, "timebase")) || 0; const ntsc = /true/i.test(txt(kid(r, "ntsc"))); return tb ? (ntsc ? (tb * 1000) / 1001 : tb) : 0; };
  const fps = rateOf(seq) || 30; out.fps = Math.round(fps * 1000) / 1000;
  const sc = path(seq, "media", "video", "format", "samplecharacteristics"); if (sc) { out.width = +txt(kid(sc, "width")) || 1920; out.height = +txt(kid(sc, "height")) || 1080; }
  const files = new Map<string, ImpMedia>();
  const fileOf = (f?: XNode): ImpMedia | null => {
    if (!f) return null; const id = f.attrs.id || txt(kid(f, "name")); if (files.has(id)) return files.get(id)!;
    const p = txt(kid(f, "pathurl")) || txt(kid(f, "name")); const nm = baseName(p) || txt(kid(f, "name")) || id; if (!nm) return null;
    const fr = rateOf(f) || fps; const hasV = !!path(f, "media", "video"), hasA = !!path(f, "media", "audio");
    const s2 = path(f, "media", "video", "samplecharacteristics");
    const m: ImpMedia = { key: id, name: nm, path: p, kind: hasV ? kindOfName(nm, true) : hasA ? "audio" : kindOfName(nm), duration: +txt(kid(f, "duration")) / fr || undefined, w: +txt(kid(s2, "width")) || undefined, h: +txt(kid(s2, "height")) || undefined };
    files.set(id, m); return m;
  };
  // every file defined anywhere (a later <file id="x"/> only points at it)
  for (const e of walk(seq)) if (e.name === "file" && e.kids.length) fileOf(e);
  const readTrack = (tr: XNode, audio: boolean, seen: Set<string>): ImpTrack => {
    const t: ImpTrack = { clips: [], name: txt(kid(tr, "name")) || undefined }; const all = tr.kids.filter((k) => ["clipitem", "generatoritem", "transitionitem"].includes(k.name));
    all.forEach((ci, i) => {
      if (ci.name === "transitionitem") return;
      let st = +txt(kid(ci, "start")), en = +txt(kid(ci, "end")); let cin = +txt(kid(ci, "in")) || 0; const cout = +txt(kid(ci, "out")) || 0;
      // −1: the clip runs into a transition — the cut goes in the middle of it (one track, no overlap)
      const mid = (x?: XNode) => x ? (+txt(kid(x, "start")) + +txt(kid(x, "end"))) / 2 : NaN;
      if (st < 0) { const pv = all[i - 1]; if (pv?.name === "transitionitem") { const m = mid(pv); cin += m - +txt(kid(pv, "start")); st = m; } else st = pv ? +txt(kid(pv, "end")) : 0; if (!(st >= 0)) st = en - (cout - cin); }
      if (en < 0) { const nx = all[i + 1]; en = nx?.name === "transitionitem" ? mid(nx) : nx ? +txt(kid(nx, "start")) : st + (cout - cin); if (!(en >= 0)) en = st + (cout - cin); }
      if (en <= st) return;
      if (ci.name === "generatoritem") { const words = [...walk(ci)].filter((q) => q.name === "parameter" && /^(str|text|1)$/i.test(txt(kid(q, "parameterid")))).map((q) => txt(kid(q, "value"))).join(" ").trim();
        if (words && !audio) out.titles.push({ start: st / fps, dur: (en - st) / fps, text: words.slice(0, 400) }); return; }
      const m = fileOf(kid(ci, "file")) || files.get(kid(ci, "file")?.attrs.id || ""); if (!m) return;
      const fx = [...walk(ci)].find((q) => q.name === "parameter" && txt(kid(q, "parameterid")) === "speed"); const sp = fx ? Math.abs(+txt(kid(fx, "value")) || 100) / 100 : (cout - cin) / (en - st) || 1;
      const rev = [...walk(ci)].some((q) => q.name === "parameter" && txt(kid(q, "parameterid")) === "reverse" && /true/i.test(txt(kid(q, "value"))));
      // the sound of a video already on a picture track at the same time comes with that clip
      const key = m.key + "@" + st; if (audio && m.kind === "video" && seen.has(key)) return; if (!audio) seen.add(key);
      const lv = [...walk(ci)].find((q) => q.name === "parameter" && txt(kid(q, "parameterid")) === "level"); const vol = lv ? Math.max(0, Math.min(2, +txt(kid(lv, "value")) || 1)) : 1;
      t.clips.push({ media: m.key, start: st / fps, dur: (en - st) / fps, in: cin / (rateOf(ci) || fps), speed: Math.max(0.1, Math.min(10, sp)), reverse: rev, name: txt(kid(ci, "name")) || undefined, volume: vol, muted: /false/i.test(txt(kid(ci, "enabled"))) });
    });
    return t;
  };
  const seen = new Set<string>();
  out.video = kids(path(seq, "media", "video"), "track").map((tr) => readTrack(tr, false, seen));
  out.audio = kids(path(seq, "media", "audio"), "track").map((tr) => readTrack(tr, true, seen)).filter((t) => t.clips.length);
  for (const mk of kids(seq, "marker")) out.markers.push({ t: (+txt(kid(mk, "in")) || 0) / fps, name: txt(kid(mk, "name")) || txt(kid(mk, "comment")) });
  out.media = [...files.values()]; if ([...walk(seq)].some((e) => e.name === "transitionitem")) out.notes.push("transitions are not brought across — add them again in nooi");
  return out;
}

// ---------------------------------------------------------------- CMX3600 EDL (every editor)
export function fromEDL(text: string, fpsIn = 0): Imported {
  const out = blank("edl"); const lines = text.split(/\r?\n/); let fps = fpsIn || 0;
  const tm = /TITLE:\s*(.*)/i.exec(text); if (tm) out.name = tm[1].trim() || "EDL";
  const tcs = [...text.matchAll(/\b(\d{2}):(\d{2}):(\d{2})[:;](\d{2})\b/g)].map((m) => +m[4]); const maxF = Math.max(0, ...tcs);
  // the highest frame number says the least the rate can be (…:29 → 30); with none above 23 the usual social rate (30) is taken
  if (!fps) fps = maxF >= 50 ? 60 : maxF >= 30 ? 50 : maxF >= 25 ? 30 : maxF >= 24 ? 25 : 30;
  out.fps = fps;
  const tc = (s: string) => { const m = /(\d{2}):(\d{2}):(\d{2})[:;](\d{2})/.exec(s); return m ? ((+m[1] * 60 + +m[2]) * 60 + +m[3]) + +m[4] / fps : 0; };
  interface Ev { reel: string; ch: string; sIn: number; sOut: number; rIn: number; rOut: number; name?: string; speed?: number }
  const evs: Ev[] = []; let last: Ev | null = null;
  for (const l of lines) {
    const m = /^\s*(\d{1,6})\s+(\S+)\s+(\S+)\s+(C|D|W\d*|K\s*[BO]?)\s*(\d+)?\s+(\d{2}:\d{2}:\d{2}[:;]\d{2})\s+(\d{2}:\d{2}:\d{2}[:;]\d{2})\s+(\d{2}:\d{2}:\d{2}[:;]\d{2})\s+(\d{2}:\d{2}:\d{2}[:;]\d{2})/.exec(l);
    if (m) { if (/^(BL|BLACK)$/i.test(m[2])) { last = null; continue; } last = { reel: m[2], ch: m[3].toUpperCase(), sIn: tc(m[6]), sOut: tc(m[7]), rIn: tc(m[8]), rOut: tc(m[9]) }; evs.push(last); if (/^D/.test(m[4]) && evs.length > 1) out.notes.push("dissolves come in as cuts"); continue; }
    const nm = /^\*\s*FROM CLIP NAME:\s*(.+)$/i.exec(l); if (nm && last) { last.name = nm[1].trim(); continue; }
    const sp = /^M2\s+(\S+)\s+(-?[\d.]+)/.exec(l); if (sp && last) { last.speed = Math.abs(+sp[2]) / fps || 1; continue; }
    const mk = /^\*\s*(?:LOC|MARKER):?\s*(\d{2}:\d{2}:\d{2}[:;]\d{2})\s*(?:\S+\s+)?(.*)$/i.exec(l); if (mk) out.markers.push({ t: tc(mk[1]), name: mk[2].trim() });
  }
  if (!evs.length) throw Object.assign(new Error("No events in this EDL"), { code: "empty" });
  const t0 = Math.min(...evs.map((e) => e.rIn)); const start = t0 >= 3600 ? Math.floor(t0 / 3600) * 3600 : 0;
  for (const mk of out.markers) mk.t = Math.max(0, mk.t - start);
  const media = new Map<string, ImpMedia>(); const v: ImpTrack = { clips: [] }, a: ImpTrack = { clips: [] };
  for (const e of evs) {
    const key = e.name || e.reel; const nm = e.name || e.reel; if (!media.has(key)) media.set(key, { key, name: nm, path: nm, kind: kindOfName(nm, !/^A/.test(e.ch) || e.ch.includes("V")) });
    const dur = e.rOut - e.rIn; if (dur <= 0) continue; const clip: ImpClip = { media: key, start: e.rIn - start, dur, in: e.sIn, speed: e.speed || (e.sOut - e.sIn) / dur || 1, name: nm };
    (e.ch.includes("V") || e.ch === "B" ? v : a).clips.push(clip);
  }
  out.media = [...media.values()]; out.video = v.clips.length ? [v] : []; out.audio = a.clips.length ? [a] : [];
  return out;
}

// ---------------------------------------------------------------- OpenTimelineIO (.otio JSON)
type J = Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any
const rt = (r?: J) => (r && r.rate ? (+r.value || 0) / +r.rate : 0);
const schema = (o?: J) => String(o?.OTIO_SCHEMA || "").split(".")[0];
export function fromOTIO(j: J): Imported {
  const out = blank("otio"); let tl = j;
  if (schema(j) === "SerializableCollection") tl = (j.children || []).find((c: J) => schema(c) === "Timeline") || j;
  if (schema(tl) !== "Timeline") throw Object.assign(new Error("No timeline in this OTIO file"), { code: "empty" });
  out.name = tl.name || "OTIO timeline"; const st = tl.tracks || {}; const media = new Map<string, ImpMedia>();
  let rate = 0;
  const refOf = (c: J): J | null => c.media_references ? c.media_references[c.active_media_reference_key || "DEFAULT_MEDIA"] || Object.values(c.media_references)[0] as J : c.media_reference || null;
  for (const tr of st.children || []) {
    if (schema(tr) !== "Track") continue; const audio = /audio/i.test(tr.kind || ""); const t: ImpTrack = { clips: [], name: tr.name || undefined }; let at = 0;
    for (const c of tr.children || []) {
      const sc = schema(c); const sr = c.source_range; const d = sr ? rt(sr.duration) : 0; if (!rate && sr?.duration?.rate) rate = +sr.duration.rate;
      if (sc === "Transition") continue;
      if (sc === "Gap") { at += d; continue; }
      if (sc === "Clip") {
        const ref = refOf(c) || {}; const url = ref.target_url || ref.target_url_base || ""; const nm = baseName(url) || c.name || "clip";
        const generator = schema(ref) === "GeneratorReference" || schema(ref) === "MissingReference" && !url;
        const ws = (c.effects || []).find((e: J) => schema(e) === "LinearTimeWarp"); const sp = ws ? +ws.time_scalar || 1 : 1;
        if (generator) { if (!audio && c.name) out.titles.push({ start: at, dur: d, text: String(c.name) }); at += d; continue; }
        const key = url || nm; if (!media.has(key)) { const av = ref.available_range; media.set(key, { key, name: nm, path: url, kind: audio && !/\.(mov|mp4|mxf|m4v|webm|mkv|avi)$/i.test(nm) ? "audio" : kindOfName(nm, !audio), duration: av ? rt(av.duration) || undefined : undefined }); }
        const nm2 = (c.metadata && c.metadata.nooi) || {};
        t.clips.push({ media: key, start: at, dur: d, in: sr ? rt(sr.start_time) : 0, speed: Math.abs(sp) || 1, reverse: sp < 0, name: c.name || undefined, volume: nm2.volume != null ? +nm2.volume : undefined, muted: !!nm2.muted || c.enabled === false });
        for (const mk of c.markers || []) out.markers.push({ t: at + rt(mk.marked_range?.start_time) - (sr ? rt(sr.start_time) : 0), name: mk.name || "" });
        at += d; continue;
      }
      if (sc === "Stack" || sc === "Track") { out.notes.push("nested stacks come in as a gap"); at += d; continue; }
      at += d;
    }
    (audio ? out.audio : out.video).push(t);
  }
  for (const mk of st.markers || []) out.markers.push({ t: rt(mk.marked_range?.start_time), name: mk.name || "" });
  if (rate) out.fps = rate; const md = tl.metadata || {}; const res = md.resolve || md.fcp_xml || {}; if (res.width && res.height) { out.width = +res.width; out.height = +res.height; }
  out.media = [...media.values()]; out.audio = out.audio.filter((t) => t.clips.length);
  if (!out.video.length) out.video.push({ clips: [] });
  return out;
}

// ---------------------------------------------------------------- CapCut / JianYing drafts (draft_content.json / draft_info.json)
export function fromCapCut(j: J): Imported {
  const out = blank("capcut", j.name || "CapCut project"); const us = (v: number) => (+v || 0) / 1e6; const M = j.materials || {};
  if (j.canvas_config?.width) { out.width = +j.canvas_config.width; out.height = +j.canvas_config.height; }
  out.fps = +j.fps || 30;
  const media = new Map<string, ImpMedia>(); const texts = new Map<string, string>(), speeds = new Map<string, number>();
  for (const v of M.videos || []) { const p = v.path || v.media_path || v.material_name || v.id; const nm = v.material_name || baseName(p);
    media.set(v.id, { key: v.id, name: nm, path: p, kind: v.type === "photo" ? "image" : kindOfName(nm), duration: us(v.duration) || undefined, w: +v.width || undefined, h: +v.height || undefined }); }
  for (const a of M.audios || []) { const p = a.path || a.name || a.id; media.set(a.id, { key: a.id, name: a.name || baseName(p), path: p, kind: "audio", duration: us(a.duration) || undefined }); }
  for (const t of M.texts || []) { let s = String(t.content || t.text || ""); try { const o = JSON.parse(s); if (o && typeof o.text === "string") s = o.text; } catch { s = s.replace(/<[^>]+>/g, "").replace(/^\[|\]$/g, ""); } texts.set(t.id, s.trim()); }
  for (const s of M.speeds || []) speeds.set(s.id, +s.speed || 1);
  const vids: ImpTrack[] = [];
  for (const tr of j.tracks || []) {
    const t: ImpTrack = { clips: [] };
    for (const s of tr.segments || []) {
      const tg = s.target_timerange || {}, sr = s.source_timerange || {}; const start = us(tg.start), dur = us(tg.duration); if (dur <= 0) continue;
      if (tr.type === "text") { const w = texts.get(s.material_id); if (w) out.titles.push({ start, dur, text: w }); continue; }
      if (!media.has(s.material_id)) continue; const sp = +s.speed || (s.extra_material_refs || []).map((id: string) => speeds.get(id)).find((x: number | undefined) => x) || 1;
      t.clips.push({ media: s.material_id, start, dur, in: us(sr.start), speed: sp, volume: s.volume != null ? Math.max(0, Math.min(2, +s.volume)) : 1, reverse: !!s.reverse });
    }
    if (tr.type === "video") vids.push(t); else if (tr.type === "audio" && t.clips.length) out.audio.push(t);
  }
  out.video = vids.length ? vids : [{ clips: [] }]; out.media = [...media.values()];
  if ((M.transitions || []).length) out.notes.push("transitions are not brought across — add them again in nooi");
  if ((M.effects || []).length || (M.video_effects || []).length) out.notes.push("CapCut effects and filters stay behind");
  return out;
}

// ---------------------------------------------------------------- the imported edit → a nooi project
export interface BuildResult { project: Project; offline: Asset[]; clips: number; titles: number }
/** `find` gives a library asset for a file the edit uses (same name), or null — those come in "offline" until their file is added */
export function buildProject(imp: Imported, find: (m: ImpMedia) => Asset | null = () => null): BuildResult {
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const p = emptyProject({ name: imp.name.slice(0, 80), width: even(imp.width), height: even(imp.height), fps: Math.max(1, Math.min(120, Math.round(imp.fps * 1000) / 1000)) });
  p.export = { ...p.export, fps: Math.round(imp.fps) || 30 }; p.tracks = []; const offline: Asset[] = []; const byKey = new Map<string, Asset>();
  for (const m of imp.media) {
    const have = find(m); if (have) { const a = { ...have }; p.assets[a.id] = a; byKey.set(m.key, a); continue; }
    const a: Asset = { id: uid("a"), kind: m.kind, name: m.name.slice(0, 120), src: "", offline: m.path || m.name, duration: m.duration && isFinite(m.duration) ? m.duration : undefined, w: m.w, h: m.h, hasAudio: m.kind !== "image", createdAt: Date.now() };
    p.assets[a.id] = a; byKey.set(m.key, a); offline.push(a);
  }
  let clips = 0;
  const fill = (tr: Track, list: ImpClip[]) => { for (const c of [...list].sort((a, b) => a.start - b.start)) { const a = byKey.get(c.media); if (!a || c.dur <= 0.001) continue;
    const mc: MediaClip = mediaClip(a, Math.max(0, c.start), { dur: c.dur, in: Math.max(0, c.in), speed: Math.max(0.1, Math.min(10, c.speed || 1)), reverse: !!c.reverse, name: (c.name || a.name).slice(0, 80), volume: c.volume ?? 1, muted: !!c.muted });
    // overlapping clips on one track (an import of stacked layers) go on a new track of their own
    if (tr.clips.some((x) => x.start < mc.start + mc.dur - 1e-4 && mc.start < x.start + x.dur - 1e-4)) { const nt = mkTrack(tr.kind, tr.name + "+"); p.tracks.splice(p.tracks.indexOf(tr), 0, nt); nt.clips.push(mc); }
    else tr.clips.push(mc); clips++; } };
  // tracks top → bottom: titles, picture layers (top first, V1 last), then sound
  if (imp.titles.length) { const tt = mkTrack("text", "T1"); p.tracks.push(tt); for (const x of [...imp.titles].sort((a, b) => a.start - b.start)) { const c: TextClip = textClip(x.text, x.start, { dur: Math.max(0.2, x.dur) }); if (!tt.clips.some((q) => q.start < c.start + c.dur && c.start < q.start + q.dur)) tt.clips.push(c); } }
  else p.tracks.push(mkTrack("text", "T1"));
  const vids = imp.video.length ? imp.video : [{ clips: [] }];
  for (let i = vids.length - 1; i >= 0; i--) { const tr = mkTrack("video", "V" + (i + 1)); p.tracks.push(tr); fill(tr, vids[i].clips); }
  if (vids.length === 1) p.tracks.splice(p.tracks.length - 1, 0, mkTrack("video", "V2"));
  imp.audio.forEach((at, i) => { const tr = mkTrack("audio", "A" + (i + 1)); p.tracks.push(tr); fill(tr, at.clips); });
  if (!imp.audio.length) p.tracks.push(mkTrack("audio", "A1"));
  for (const t of p.tracks) T.sortTrack(t);
  for (const m of imp.markers) if (isFinite(m.t) && m.t >= 0) T.addMarker(p, m.t, m.name.slice(0, 60));
  p.magnetic = false;   // the other editor's gaps and timing are kept as they were
  return { project: p, offline, clips, titles: imp.titles.length };
}

/** put a newly added file in place of an offline one with the same name (case and extension-insensitive) */
export const sameName = (a: string, b: string) => { const k = (s: string) => baseName(s).toLowerCase().replace(/\.[a-z0-9]{2,5}$/, "").replace(/[^a-z0-9؀-ۿ]+/g, ""); return !!k(a) && k(a) === k(b); };

// ---------------------------------------------------------------- out: Premiere Pro / Resolve / Avid (xmeml v4)
const esc = (s: string) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const isMedia = (p: Project, c: { type: string }) => c.type === "media" && !!p.assets[(c as MediaClip).asset] && !["lut", "font"].includes(p.assets[(c as MediaClip).asset].kind) && !(c as MediaClip).adjust;
export function toXMEML(p: Project, title = p.name || "nooi"): string {
  const fps = Math.max(1, Math.round(p.export?.fps || p.fps || 30)), F = (s: number) => Math.max(0, Math.round(s * fps)), rate = `<rate><timebase>${fps}</timebase><ntsc>FALSE</ntsc></rate>`;
  const fileIds = new Map<string, string>(); let fid = 1, cid = 1; const defined = new Set<string>();
  const fileX = (a: Asset) => { let id = fileIds.get(a.id); if (!id) { id = "file-" + fid++; fileIds.set(a.id, id); } if (defined.has(id)) return `<file id="${id}"/>`; defined.add(id);
    const d = F(a.duration || 3600); const nm = fileName(a);
    return `<file id="${id}"><name>${esc(nm)}</name><pathurl>file://localhost/${esc(encodeURI(nm))}</pathurl>${rate}<duration>${d}</duration><media>${a.kind !== "audio" ? `<video><samplecharacteristics><width>${a.w || p.width}</width><height>${a.h || p.height}</height></samplecharacteristics></video>` : ""}${a.kind !== "image" ? `<audio><channelcount>2</channelcount></audio>` : ""}</media></file>`; };
  const item = (c: MediaClip, audio: boolean) => { const a = p.assets[c.asset]; const st = F(c.start), en = F(c.start + c.dur), inF = F(c.in), outF = inF + Math.max(1, F(c.dur * c.speed));
    const speed = Math.abs(c.speed - 1) > 1e-3 || c.reverse; const lvl = Math.abs(c.volume - 1) > 1e-3 || c.muted;
    return `<clipitem id="clipitem-${cid++}"><name>${esc(c.name || a.name)}</name><enabled>${c.muted && audio ? "FALSE" : "TRUE"}</enabled><duration>${F(a.duration || 3600)}</duration>${rate}<start>${st}</start><end>${en}</end><in>${inF}</in><out>${outF}</out>${fileX(a)}` +
      (audio ? `<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>` : "") +
      (speed ? `<filter><effect><name>Time Remap</name><effectid>timeremap</effectid><effectcategory>motion</effectcategory><effecttype>motion</effecttype><mediatype>video</mediatype><parameter><parameterid>speed</parameterid><name>speed</name><valuemin>-100000</valuemin><valuemax>100000</valuemax><value>${(c.speed * 100).toFixed(2)}</value></parameter><parameter><parameterid>reverse</parameterid><name>reverse</name><value>${c.reverse ? "TRUE" : "FALSE"}</value></parameter></effect></filter>` : "") +
      (audio && lvl ? `<filter><effect><name>Audio Levels</name><effectid>audiolevels</effectid><effectcategory>audiolevels</effectcategory><effecttype>audiolevels</effecttype><mediatype>audio</mediatype><parameter><parameterid>level</parameterid><name>Level</name><valuemin>0</valuemin><valuemax>3.98109</valuemax><value>${(c.muted ? 0 : c.volume).toFixed(4)}</value></parameter></effect></filter>` : "") + `</clipitem>`; };
  const title1 = (c: TextClip) => `<generatoritem id="clipitem-${cid++}"><name>${esc(c.text.slice(0, 40))}</name><enabled>TRUE</enabled><duration>${F(c.dur)}</duration>${rate}<start>${F(c.start)}</start><end>${F(c.start + c.dur)}</end><in>0</in><out>${F(c.dur)}</out><effect><name>Text</name><effectid>Text</effectid><effectcategory>Text</effectcategory><effecttype>generator</effecttype><mediatype>video</mediatype><parameter><parameterid>str</parameterid><name>Text</name><value>${esc(c.text)}</value></parameter></effect></generatoritem>`;
  const vt = [...p.tracks].reverse().filter((t) => t.kind !== "audio");   // V1 first
  const vx = vt.map((t) => `<track>${t.clips.filter((c) => c.type === "text" ? !(c as TextClip).motion : isMedia(p, c) && p.assets[(c as MediaClip).asset].kind !== "audio").sort((a, b) => a.start - b.start).map((c) => c.type === "text" ? title1(c as TextClip) : item(c as MediaClip, false)).join("")}<enabled>${t.hidden ? "FALSE" : "TRUE"}</enabled><locked>${t.locked ? "TRUE" : "FALSE"}</locked></track>`).filter((s) => s.includes("item"));
  // sound: the sound of the picture clips (one track), then the sound tracks
  const picSound = p.tracks.filter((t) => t.kind === "video").flatMap((t) => t.clips.filter((c) => isMedia(p, c) && p.assets[(c as MediaClip).asset].kind === "video" && p.assets[(c as MediaClip).asset].hasAudio !== false)) as MediaClip[];
  const ax = [picSound, ...p.tracks.filter((t) => t.kind === "audio").map((t) => t.clips.filter((c) => isMedia(p, c)) as MediaClip[])].filter((l) => l.length)
    .map((l) => `<track>${[...l].sort((a, b) => a.start - b.start).map((c) => item(c, true)).join("")}<enabled>TRUE</enabled><locked>FALSE</locked></track>`);
  const marks = p.markers.map((m) => `<marker><name>${esc(m.name || "Marker")}</name><comment></comment><in>${F(m.t)}</in><out>-1</out></marker>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="4">\n<sequence id="sequence-1"><uuid>${uid("nooi-")}</uuid><name>${esc(title)}</name><duration>${F(T.duration(p))}</duration>${rate}` +
    `<timecode>${rate}<string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat></timecode><media><video><format><samplecharacteristics>${rate}<width>${p.width}</width><height>${p.height}</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance></samplecharacteristics></format>\n${vx.join("\n")}\n</video><audio><numOutputChannels>2</numOutputChannels><format><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></format>\n${ax.join("\n")}\n</audio></media>${marks}</sequence>\n</xmeml>\n`;
}

// ---------------------------------------------------------------- out: OpenTimelineIO (.otio)
export function toOTIO(p: Project, title = p.name || "nooi"): string {
  const fps = Math.max(1, Math.round(p.export?.fps || p.fps || 30)); const R = (s: number) => ({ OTIO_SCHEMA: "RationalTime.1", rate: fps, value: Math.round(s * fps) });
  const TR = (s: number, d: number) => ({ OTIO_SCHEMA: "TimeRange.1", start_time: R(s), duration: R(d) });
  const trackOf = (t: Track, kind: "Video" | "Audio", list: (MediaClip | TextClip)[]) => { const ch: unknown[] = []; let at = 0;
    for (const c of [...list].sort((a, b) => a.start - b.start)) { if (c.start < at - 1e-4) continue; if (c.start - at > 0.5 / fps) ch.push({ OTIO_SCHEMA: "Gap.1", name: "", source_range: TR(0, c.start - at), effects: [], markers: [], metadata: {} });
      if (c.type === "text") ch.push({ OTIO_SCHEMA: "Clip.2", name: c.text.slice(0, 80), source_range: TR(0, c.dur), effects: [], markers: [], enabled: true, metadata: { nooi: { title: c.text } }, media_references: { DEFAULT_MEDIA: { OTIO_SCHEMA: "GeneratorReference.1", name: "Text", generator_kind: "Text", parameters: { text: c.text }, available_range: null, metadata: {} } }, active_media_reference_key: "DEFAULT_MEDIA" });
      else { const a = p.assets[c.asset]; const eff = Math.abs(c.speed - 1) > 1e-3 || c.reverse ? [{ OTIO_SCHEMA: "LinearTimeWarp.1", name: "speed", effect_name: "LinearTimeWarp", time_scalar: (c.reverse ? -1 : 1) * c.speed, metadata: {} }] : [];
        ch.push({ OTIO_SCHEMA: "Clip.2", name: c.name || a.name, source_range: TR(c.in, c.dur), effects: eff, markers: [], enabled: true, metadata: { nooi: { volume: c.volume, muted: c.muted } },
          media_references: { DEFAULT_MEDIA: { OTIO_SCHEMA: "ExternalReference.1", name: fileName(a), target_url: encodeURI(fileName(a)), available_range: a.duration ? TR(0, a.duration) : null, metadata: {} } }, active_media_reference_key: "DEFAULT_MEDIA" }); }
      at = c.start + c.dur; }
    return { OTIO_SCHEMA: "Track.1", name: t.name, kind, children: ch, source_range: null, effects: [], markers: [], enabled: !t.hidden, metadata: {} }; };
  const vids = [...p.tracks].reverse().filter((t) => t.kind !== "audio").map((t) => trackOf(t, "Video", t.clips.filter((c) => c.type === "text" ? !(c as TextClip).motion : isMedia(p, c) && p.assets[(c as MediaClip).asset].kind !== "audio") as (MediaClip | TextClip)[])).filter((t) => t.children.length);
  const auds = p.tracks.filter((t) => t.kind === "audio").map((t) => trackOf(t, "Audio", t.clips.filter((c) => isMedia(p, c)) as MediaClip[])).filter((t) => t.children.length);
  const main = mainOf(p);
  return JSON.stringify({ OTIO_SCHEMA: "Timeline.1", name: title, global_start_time: R(0), metadata: { nooi: { width: p.width, height: p.height, fps, main: main?.name || "V1" }, resolve: { width: p.width, height: p.height } },
    tracks: { OTIO_SCHEMA: "Stack.1", name: "tracks", children: [...vids, ...auds], source_range: null, effects: [], enabled: true, metadata: {},
      markers: p.markers.map((m) => ({ OTIO_SCHEMA: "Marker.2", name: m.name || "", color: "GREEN", marked_range: TR(m.t, 0), comment: "", metadata: {} })) } }, null, 1) + "\n";
}
