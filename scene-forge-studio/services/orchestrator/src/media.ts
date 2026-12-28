// What a file really is: by its first bytes, never by its name or what the browser says. Its name must agree.
import fs from "node:fs"; import type { Config } from "./config.ts"; import { HttpError } from "./errors.ts"; import { runProgram } from "./proc.ts";
export type Kind = "image" | "svg" | "video" | "audio" | "font" | "lut" | "glb" | "hdri";
export interface Sort { kind: Kind; ext: string; mime: string; names: string[] }
const S = (kind: Kind, ext: string, mime: string, ...names: string[]): Sort => ({ kind, ext, mime, names: [ext, ...names] });
const TYPES = { png: S("image", "png", "image/png"), jpg: S("image", "jpg", "image/jpeg", "jpeg", "jfif"), webp: S("image", "webp", "image/webp"), mp4: S("video", "mp4", "video/mp4", "m4v"), mov: S("video", "mov", "video/quicktime", "qt"), webm: S("video", "webm", "video/webm"), m4a: S("audio", "m4a", "audio/mp4", "mp4"), mp3: S("audio", "mp3", "audio/mpeg"), wav: S("audio", "wav", "audio/wav", "wave"), flac: S("audio", "flac", "audio/flac"), ogg: S("audio", "ogg", "audio/ogg", "oga", "opus"), ttf: S("font", "ttf", "font/ttf"), otf: S("font", "otf", "font/otf"), woff2: S("font", "woff2", "font/woff2"), glb: S("glb", "glb", "model/gltf-binary"), hdr: S("hdri", "hdr", "image/vnd.radiance"), exr: S("hdri", "exr", "image/x-exr"), svg: S("svg", "svg", "image/svg+xml"), cube: S("lut", "cube", "text/plain") };
export const ACCEPTED = [...new Set(Object.values(TYPES).flatMap((t) => t.names))];
const MP4 = new Set(["isom", "iso2", "iso3", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "dash", "M4V ", "M4VP", "MSNV", "mmp4"]);
export function sniff(b: Buffer): Sort | null {
  const a = (s: number, e: number) => b.toString("latin1", s, e), is = (...x: number[]) => x.every((v, i) => b[i] === v);
  if (is(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return TYPES.png; if (is(0xff, 0xd8, 0xff)) return TYPES.jpg;
  if (a(0, 4) === "RIFF") return a(8, 12) === "WEBP" ? TYPES.webp : a(8, 12) === "WAVE" ? TYPES.wav : null;
  if (a(4, 8) === "ftyp") { const brand = a(8, 12); return brand === "qt  " ? TYPES.mov : brand === "M4A " || brand === "M4B " ? TYPES.m4a : MP4.has(brand) ? TYPES.mp4 : null; }
  if (["moov", "mdat", "wide", "free"].includes(a(4, 8))) return TYPES.mov;
  if (is(0x1a, 0x45, 0xdf, 0xa3)) return b.subarray(0, 64).includes("webm") ? TYPES.webm : null;
  if (a(0, 3) === "ID3" || (b[0] === 0xff && (b[1]! & 0xe6) === 0xe2 && (b[2]! & 0xf0) !== 0xf0)) return TYPES.mp3; if (a(0, 4) === "fLaC") return TYPES.flac; if (a(0, 4) === "OggS") return TYPES.ogg;
  if (is(0, 1, 0, 0) || a(0, 4) === "true") return TYPES.ttf; if (a(0, 4) === "OTTO") return TYPES.otf; if (a(0, 4) === "wOF2") return TYPES.woff2;
  if (a(0, 4) === "glTF" && b.length >= 8 && b.readUInt32LE(4) === 2) return TYPES.glb; if (a(0, 10) === "#?RADIANCE" || a(0, 6) === "#?RGBE") return TYPES.hdr; if (is(0x76, 0x2f, 0x31, 0x01)) return TYPES.exr;
  return null;
}
/** A drawing may hold shapes and text: no program, no address, nothing fetched. */
export const badSVG = (s: string) => /<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(s) || /<\s*(?:[\w-]+:)?(script|foreignObject|iframe|object|embed|audio|video|handler|listener)\b/i.test(s) || /[\s"'/]on[a-z]+\s*=/i.test(s) || /(?:href|src)\s*=\s*(?!\s*["']?\s*(?:#|data:image\/(?:png|jpeg|webp);))/i.test(s) || /(?:javascript|vbscript)\s*:/i.test(s) || /@import/i.test(s) || /url\((?!\s*["']?\s*#)/i.test(s) || /&#/.test(s);
const isSVG = (s: string) => /^\uFEFF?\s*(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/.test(s);
const isCube = (s: string) => /^\s*LUT_(?:3D|1D)_SIZE\s+\d+\s*$/m.test(s) && /^\s*-?[\d.]+(?:e[-+]?\d+)?\s+-?[\d.]+(?:e[-+]?\d+)?\s+-?[\d.]+/im.test(s) && !/[<>{}]/.test(s.replace(/^\s*(#|TITLE).*$/gm, ""));

export async function identify(file: string, name: string): Promise<Sort> {
  const ext = (/\.([A-Za-z0-9]{1,8})$/.exec(name)?.[1] ?? "").toLowerCase(), refuse = (m: string) => new HttpError(415, "file_refused", m, { accepted: ACCEPTED }), size = (await fs.promises.stat(file)).size; if (!size) throw refuse("The file is empty.");
  const fd = await fs.promises.open(file, "r"), head = Buffer.alloc(Math.min(size, 4096)); try { await fd.read(head, 0, head.length, 0); } finally { await fd.close(); }
  let t = sniff(head);
  if (!t && (ext === "svg" || ext === "cube") && size <= 20 * 1048576 && !head.includes(0)) { const s = await fs.promises.readFile(file, "utf8"); if (ext === "svg" && isSVG(s)) { if (badSVG(s)) throw refuse("This SVG has a script, an address or something else that isn't a drawing. Save it as a plain SVG."); t = TYPES.svg; } if (ext === "cube" && isCube(s)) t = TYPES.cube; }
  if (!t) throw refuse("This kind of file can't be used here."); if (!t.names.includes(ext)) throw refuse(`The file is called “.${ext || "?"}” but it is really ${t.ext.toUpperCase()}.`); return t;
}
/** Sizes, length, frames — read by ffprobe with every other protocol closed. A picture or a video that can't be read is refused. */
export async function probe(cfg: Pick<Config, "ffprobe">, file: string, t: Sort): Promise<Record<string, number>> {
  if (!["image", "video", "audio"].includes(t.kind)) return {}; let out = "", r;
  try { r = await runProgram({ cmd: cfg.ffprobe, args: ["-v", "error", "-protocol_whitelist", "file", "-print_format", "json=compact=1", "-show_streams", "-show_format", ...(t.kind === "video" ? ["-count_packets"] : []), file], signal: AbortSignal.timeout(60_000), onLine: (l) => (out += l) }); } catch (e) { if ((e as { code?: string }).code === "ENOENT") throw new HttpError(503, "no_ffprobe", "The server can't read media files: ffprobe is missing."); throw e; }
  let j: { streams?: Record<string, any>[]; format?: Record<string, any> } = {}; try { j = JSON.parse(out); } catch { /* unreadable */ }
  const v = j.streams?.find((s) => s.codec_type === "video"), a = j.streams?.find((s) => s.codec_type === "audio"), bad = new HttpError(415, "file_unreadable", "The file is damaged or can't be read."); if (r.code !== 0 || !(t.kind === "audio" ? a : v)) throw bad;
  const n = (x: unknown) => { const y = Number(x); return Number.isFinite(y) && y > 0 ? y : 0; }, seconds = n(j.format?.duration) || n(v?.duration) || n(a?.duration), o: Record<string, number> = {};
  if (t.kind !== "audio") { if (!n(v!.width) || !n(v!.height) || n(v!.width) * n(v!.height) > 200e6) throw bad; const turned = Math.abs(Number(v!.side_data_list?.find((s: any) => s.rotation !== undefined)?.rotation ?? 0)) % 180 === 90; o.width = turned ? n(v!.height) : n(v!.width); o.height = turned ? n(v!.width) : n(v!.height); }
  if (t.kind === "video") { const [p, q] = String(v!.avg_frame_rate).split("/").map(Number), fps = q ? p! / q : 0; o.fps = Math.round((fps > 0 && fps <= 240 ? fps : 30) * 1000) / 1000; o.frames = Math.max(1, n(v!.nb_read_packets) || Math.round(seconds * o.fps)); o.audio = a ? 1 : 0; }
  if (t.kind !== "image") o.seconds = Math.round(seconds * 1000) / 1000; return o;
}
/** Ready to be put in a TimelineGraph's `assets` (a glb or an HDRI goes into a scene by its `src` instead). */
export function timelineAsset(id: string, file: string, kind: Kind, meta: Record<string, number>, name: string): Record<string, unknown> | null {
  if (kind === "image" || kind === "svg" || kind === "audio" || kind === "lut") return { id, kind, src: file }; if (kind === "video") return { id, kind, src: file, fps: meta.fps, frames: Math.min(36_000, meta.frames ?? 1) };
  if (kind === "font") return { id, kind, src: file, family: name.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N} _-]+/gu, " ").trim().slice(0, 60) || "Uploaded font", weight: 400 }; return null;
}
export const MIME: Record<string, string> = { ...Object.fromEntries(Object.values(TYPES).map((t) => [t.ext, t.mime])), json: "application/json", html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", ico: "image/x-icon", wasm: "application/wasm", txt: "text/plain; charset=utf-8", map: "application/json", webmanifest: "application/manifest+json", woff: "font/woff", gif: "image/gif", avif: "image/avif" };
export const mimeOf = (name: string) => MIME[name.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";
