// (v360) Cut lists and ordered appends — an edit decided somewhere else (a CSV of frame ranges) put on the timeline exactly, and a
// folder of numbered shots appended in their numeric order. Frames are integers and ends are exclusive; the millisecond columns of
// a CSV are for people to read only (they are checked against the frames, never used to place anything).
import type { Asset, MediaClip, Project, Track } from "./schema";
import { mediaClip, track as mkTrack } from "./defaults";
import { addClip, clipEnd, sortTrack } from "./timeline";

export interface CutRow { line: number; clip: string; in: number; out: number; length: number; startMs?: number; endMs?: number }
export interface CutIssue { line: number; level: "error" | "warn"; code: string; en: string; ar: string }
export interface CutList { rows: CutRow[]; issues: CutIssue[]; total: number; first: number; fps: number | null; impliedFps: number | null }

/** RFC 4180 CSV: quoted fields with commas, doubled quotes and new lines inside, a byte-order mark, CRLF or LF */
export function parseCSV(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, ""); const out: string[][] = []; let row: string[] = [], f = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; continue; }
    if (ch === '"' && f === "") { q = true; continue; }
    if (ch === ",") { row.push(f); f = ""; continue; }
    if (ch === "\r") continue;
    if (ch === "\n") { row.push(f); out.push(row); row = []; f = ""; continue; }
    f += ch;
  }
  if (f !== "" || row.length) { row.push(f); out.push(row); }
  return out.filter((r) => r.some((x) => x.trim() !== ""));
}

const KEYS: Record<string, string[]> = {
  clip: ["clip", "name", "stem", "shot", "file", "source"], in: ["in_frame", "in", "start_frame", "from"], out: ["out_exclusive", "out", "end_frame", "to"],
  length: ["length", "frames", "len", "duration_frames"], startMs: ["start_ms", "startms"], endMs: ["end_ms", "endms"],
};
const isInt = (v: string) => /^-?\d+$/.test(v.trim());
const issue = (line: number, level: CutIssue["level"], code: string, en: string, ar: string): CutIssue => ({ line, level, code, en, ar });

/** a cut list read and checked: unique stems, whole-number boundaries, positive lengths, out − in = length, no missing or doubled
 *  frames between rows, and the millisecond columns agreeing with the frames at one rate. `fps` = the project's rate (to compare). */
export function parseCutList(text: string, fps?: number): CutList {
  const t = parseCSV(text); const issues: CutIssue[] = []; const rows: CutRow[] = [];
  if (!t.length) return { rows, issues: [issue(0, "error", "empty", "The file has no rows.", "الملف بلا صفوف.")], total: 0, first: 0, fps: fps || null, impliedFps: null };
  const head = t[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const col = (k: string) => head.findIndex((h) => KEYS[k].includes(h));
  const ci = col("clip"), ii = col("in"), oi = col("out"), li = col("length"), si = col("startMs"), ei = col("endMs");
  if (ci < 0 || ii < 0 || (oi < 0 && li < 0)) return { rows, issues: [issue(1, "error", "header", "The header needs clip, in_frame and out_exclusive (or length) columns.", "يحتاج سطر العناوين إلى الأعمدة clip و in_frame و out_exclusive (أو length).")], total: 0, first: 0, fps: fps || null, impliedFps: null };
  const seen = new Map<string, number>(); const rates: number[] = [];
  for (let r = 1; r < t.length; r++) {
    const line = r + 1, c = t[r]; const name = (c[ci] || "").trim();
    if (!name) { issues.push(issue(line, "error", "noname", "A row has no clip name.", "صف بلا اسم مقطع.")); continue; }
    const key = name.toLowerCase();
    if (seen.has(key)) issues.push(issue(line, "error", "dup", `"${name}" appears twice (rows ${seen.get(key)} and ${line}).`, `«${name}» مكرّر (الصفان ${seen.get(key)} و${line}).`)); else seen.set(key, line);
    const vIn = c[ii] ?? "", vOut = oi >= 0 ? c[oi] ?? "" : "", vLen = li >= 0 ? c[li] ?? "" : "";
    if (!isInt(vIn) || (oi >= 0 && !isInt(vOut)) || (li >= 0 && vLen.trim() !== "" && !isInt(vLen))) { issues.push(issue(line, "error", "int", `"${name}": frame boundaries must be whole numbers.`, `«${name}»: حدود الإطارات يجب أن تكون أعدادًا صحيحة.`)); continue; }
    const a = +vIn, len = li >= 0 && vLen.trim() !== "" ? +vLen : NaN, b = oi >= 0 ? +vOut : a + len;
    if (a < 0) { issues.push(issue(line, "error", "neg", `"${name}" starts before frame 0.`, `«${name}» يبدأ قبل الإطار 0.`)); continue; }
    if (!(b > a)) { issues.push(issue(line, "error", "len", `"${name}" has no frames (out must be after in).`, `«${name}» بلا إطارات (يجب أن تأتي النهاية بعد البداية).`)); continue; }
    if (!Number.isNaN(len) && len !== b - a) issues.push(issue(line, "error", "lenmismatch", `"${name}": length ${len} doesn't match ${b} − ${a} = ${b - a}.`, `«${name}»: الطول ${len} لا يساوي ${b} − ${a} = ${b - a}.`));
    const sm = si >= 0 && c[si]?.trim() ? +c[si] : undefined, em = ei >= 0 && c[ei]?.trim() ? +c[ei] : undefined;
    if (sm != null && sm > 0 && a > 0) rates.push((a * 1000) / sm);
    if (em != null && em > 0) rates.push((b * 1000) / em);
    rows.push({ line, clip: name, in: a, out: b, length: b - a, startMs: sm, endMs: em });
  }
  const sorted = [...rows].sort((x, y) => x.in - y.in);
  for (let i = 1; i < sorted.length; i++) {
    const p = sorted[i - 1], q = sorted[i];
    if (q.in > p.out) issues.push(issue(q.line, "error", "gap", `Frames ${p.out}–${q.in - 1} are missing between "${p.clip}" and "${q.clip}".`, `الإطارات ${p.out}–${q.in - 1} مفقودة بين «${p.clip}» و«${q.clip}».`));
    else if (q.in < p.out) issues.push(issue(q.line, "error", "overlap", `"${q.clip}" starts at ${q.in}, inside "${p.clip}" (ends at ${p.out}).`, `«${q.clip}» يبدأ عند ${q.in} داخل «${p.clip}» (ينتهي عند ${p.out}).`));
  }
  let impliedFps: number | null = null;
  if (rates.length) {
    const m = rates.reduce((x, y) => x + y, 0) / rates.length; impliedFps = Math.round(m * 1000) / 1000;
    if (rates.some((r) => Math.abs(r - m) / m > 0.002)) issues.push(issue(0, "warn", "rates", "The millisecond columns don't follow one frame rate — the frame columns are used; the milliseconds are only shown.", "أعمدة الملّي ثانية لا تتبع معدّلًا واحدًا — تُستخدم أعمدة الإطارات، والملّي ثانية للعرض فقط."));
    else if (fps && Math.abs(m - fps) / fps > 0.002) issues.push(issue(0, "warn", "fps", `The milliseconds were written at ${impliedFps} fps; the project is ${fps} fps.`, `كُتبت الملّي ثانية بمعدّل ${impliedFps} إطارًا/ث؛ والمشروع ${fps} إطارًا/ث.`));
  }
  const first = sorted.length ? sorted[0].in : 0, total = sorted.length ? sorted[sorted.length - 1].out - first : 0;
  return { rows: sorted, issues, total, first, fps: fps || null, impliedFps };
}

/** a file's stem: its name without folders and extension, compared without case, spaces and dashes treated alike */
export const stemOf = (n: string) => String(n || "").replace(/^.*[\\/]/, "").replace(/\.[a-z0-9]{1,5}$/i, "").trim().toLowerCase().replace(/[\s_]+/g, "-");
/** names in the order a person reads numbered files: 2-Shot before 10-Shot */
export const numericCompare = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
/** a matte, mask or alpha pass — never appended to the edit by itself */
export const isMatte = (name: string) => /(^|[-_\s.])(matte|mask|alpha|holdout|key)([-_\s.]|$)/i.test(String(name).replace(/\.[a-z0-9]{1,5}$/i, ""));

export interface CutMatch { row: CutRow; asset: Asset | null; candidates: Asset[] }
/** each row's media, by stem; two files with the same stem are ambiguous (the person picks); none = unmatched */
export function matchCuts(rows: CutRow[], assets: Asset[]): CutMatch[] {
  const by = new Map<string, Asset[]>();
  for (const a of assets) { if (a.kind !== "video" && a.kind !== "image") continue; const k = stemOf(a.name); by.set(k, [...(by.get(k) || []), a]); }
  return rows.map((row) => { const c = by.get(stemOf(row.clip)) || []; return { row, asset: c.length === 1 ? c[0] : null, candidates: c }; });
}

/** the cut list on a video track (the main one unless given): each shot from its source's start (`in` = 0 — every clip in the list is
 *  its own file), at its frame in the list, exactly `length` frames long. Rows without media are skipped (and reported by the caller).
 *  Returns the new clips. One call = one undo step when run inside Editor.run. */
export function applyCutList(p: Project, rows: CutRow[], pick: Record<number, string>, o: { fps?: number; trackId?: string | null; at?: number } = {}): MediaClip[] {
  const fps = o.fps || p.fps || 24; const first = rows.length ? Math.min(...rows.map((r) => r.in)) : 0; const base = o.at ?? 0;
  let tr: Track | undefined = o.trackId ? p.tracks.find((x) => x.id === o.trackId) : undefined;
  if (!tr) tr = [...p.tracks].reverse().find((x) => x.kind === "video" && !x.locked);
  if (!tr) { tr = mkTrack("video", "V1"); const ai = p.tracks.findIndex((x) => x.kind === "audio"); if (ai < 0) p.tracks.push(tr); else p.tracks.splice(ai, 0, tr); }
  // the list decides every place: when the track already has clips in that span, the list goes on a new track of its own (nothing the
  // person made is moved, trimmed or deleted)
  const last = rows.length ? Math.max(...rows.map((r) => r.out)) : first, s0 = base, s1 = base + (last - first) / fps;
  if (tr.clips.some((x) => x.start < s1 - 1e-6 && clipEnd(x) > s0 + 1e-6)) { const nt = mkTrack("video", "V" + (p.tracks.filter((x) => x.kind === "video").length + 1)); p.tracks.unshift(nt); tr = nt; }
  const out: MediaClip[] = [];
  for (const r of rows) {
    const a = p.assets[pick[r.line]]; if (!a) continue;
    out.push(addClip(p, mediaClip(a, base + (r.in - first) / fps, { dur: r.length / fps, in: 0 }), tr.id) as MediaClip);
  }
  sortTrack(tr); return out;
}

export interface AppendPlan { order: Asset[]; mattes: Asset[]; audio: Asset[]; dupStems: string[]; frames: number; seconds: number }
/** "Append in order": the picked videos and pictures in numeric file order (mattes left aside, sounds offered for A1), the stems
 *  that appear twice, and the total length the main track gets (in project frames) */
export function appendPlan(assets: Asset[], fps: number): AppendPlan {
  const vis = assets.filter((a) => a.kind === "video" || a.kind === "image");
  const mattes = vis.filter((a) => a.bin === "matte" || isMatte(a.name)), order = vis.filter((a) => !mattes.includes(a)).sort((a, b) => numericCompare(a.name, b.name));
  const seen = new Map<string, number>(); for (const a of order) seen.set(stemOf(a.name), (seen.get(stemOf(a.name)) || 0) + 1);
  const dupStems = [...seen].filter(([, n]) => n > 1).map(([k]) => k);
  const f = (a: Asset) => (a.kind === "image" ? 4 * fps : a.frames && a.fps ? Math.round((a.frames / a.fps) * fps) : Math.round((a.duration || 0) * fps));
  const frames = order.reduce((s, a) => s + f(a), 0);
  return { order, mattes, audio: assets.filter((a) => a.kind === "audio"), dupStems, frames, seconds: frames / fps };
}
