// (v377) Find a shot by describing it: a few frames of every video and picture in the project are laid out on numbered sheets on
// this device, and the site's vision AI says which numbers show what was asked. Free (the quick tier); needs an account.
import type { Asset } from "@nooi/editor-core";
import { editor } from "./state";
import { api } from "./api";
import { filmStrip, urlOf } from "./media/library";
import type { Shot377 } from "./crew377";

interface Cell { asset: string; t: number; cv: HTMLCanvasElement }
const FH = 108, PER = 24, MAX = 96, strips = new Map<string, HTMLCanvasElement[]>();
const load = (u: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = no; i.src = u; });
const cut = (im: HTMLImageElement, sx: number, sw: number, sh: number) => { const c = document.createElement("canvas"); c.height = FH; c.width = Math.max(24, Math.min(200, Math.round((FH * sw) / sh))); c.getContext("2d")!.drawImage(im, sx, 0, sw, sh, 0, 0, c.width, FH); return c; };
const many = (a: Asset, room: number) => (a.kind === "image" ? 1 : Math.max(2, Math.min(room, 10, Math.round((a.duration || 4) / 2))));
async function frames(a: Asset, n: number): Promise<HTMLCanvasElement[]> {
  const k = a.id + ":" + n; const have = strips.get(k); if (have) return have; const u = await urlOf(a); if (!u) return [];
  try { let out: HTMLCanvasElement[];
    if (a.kind === "image") { const im = await load(a.thumb || u); out = [cut(im, 0, im.naturalWidth, im.naturalHeight)]; }
    else { const s = await filmStrip(u, a.duration || 0, n, FH); if (!s) return []; const im = await load(s), w = im.naturalWidth / n; out = Array.from({ length: n }, (_v, i) => cut(im, i * w, w, im.naturalHeight)); }
    strips.set(k, out); return out;
  } catch { return []; }
}
export const footage377 = () => Object.values(editor.project.assets).filter((a) => (a.kind === "video" || a.kind === "image") && a.src && !a.unreadable && a.bin !== "matte");
/** the asked words, when a line asks to find a shot ("find the shot with a car", «ابحث عن لقطة فيها سيارة») */
export function asksShot377(s: string): string | null {
  const m = /^\s*(?:please\s+)?(?:find|search for|look for|show me|where(?:'s| is| are))\s+(?:me\s+)?(.{2,})$/i.exec(s) || /^\s*(?:ابحث(?:ي)?(?: لي)? عن|ابحث|دوّر(?: لي)? (?:على|عن)|دور (?:على|عن)|جد(?: لي)?|أوجد|اوجد|اعثر على|وين|أين|اين|طلّع لي|أرني|ارني)\s+(.{2,})$/.exec(s);
  return m && !/["«“]/.test(s) && !/\b(?:stock|free) (?:video|footage|clip|photo|picture|image)|(?:مقاطع|فيديوهات|لقطات|صور) (?:جاهزة|مجانية|من المكتبة)/i.test(s) ? m[1].trim() : null;
}
export async function findShots377(q: string, onStep?: (k: number) => void): Promise<{ shots: Shot377[]; looked: number; why?: "empty" | "signin" | "failed" }> {
  const all = footage377(); if (!all.length) return { shots: [], looked: 0, why: "empty" }; if (!api.online || !api.me.signedIn) return { shots: [], looked: 0, why: "signin" };
  const cells: Cell[] = [], room = Math.max(2, Math.floor(MAX / all.length)); let k = 0;
  for (const a of all) { if (cells.length >= MAX) break; const n = many(a, room), f = await frames(a, n); f.forEach((cv, i) => cells.push({ asset: a.id, t: a.kind === "image" ? 0 : ((a.duration || 1) * (i + 0.5)) / n, cv })); onStep?.(++k / all.length); }
  if (!cells.length) return { shots: [], looked: 0, why: "failed" };
  const sheets = Array.from({ length: Math.ceil(cells.length / PER) }, (_v, s) => cells.slice(s * PER, (s + 1) * PER));
  const found: { n: number; sure: number; why: string }[] = []; let bad = 0;
  await Promise.all(sheets.map(async (list, s) => {
    const cv = document.createElement("canvas"); cv.width = 6 * 204; cv.height = Math.ceil(list.length / 6) * (FH + 8); const x = cv.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); x.font = "bold 22px sans-serif";
    list.forEach((c, i) => { const px = (i % 6) * 204 + 2, py = Math.floor(i / 6) * (FH + 8) + 4; x.drawImage(c.cv, px, py); const n = String(s * PER + i + 1); x.fillStyle = "#000"; x.fillRect(px, py, 16 + n.length * 13, 28); x.fillStyle = "#fff"; x.fillText(n, px + 7, py + 21); });
    const prompt = `The picture is a sheet of small numbered frames (the number is in each frame's top-left corner) taken from someone's video footage. Which frames show: "${q.slice(0, 200).replace(/"/g, "'")}"? Answer only with JSON {"found":[{"n":<number>,"sure":<0-100>,"why":"<what is seen, at most 8 words, in ${/[\u0600-\u06ff]/.test(q) ? "Arabic" : "English"}>"}]}, best first, at most 8. Only frames that really show it; an empty list if none do.`;
    try { const r = (await api.req("/v1/llm/json", { json: { prompt, images: [cv.toDataURL("image/jpeg", 0.8)], tier: "quick", task: "find a shot" } })) as { found?: unknown };
      for (const f of Array.isArray(r?.found) ? (r.found as { n?: unknown; sure?: unknown; why?: unknown }[]) : []) { const n = Number(f?.n), sure = Number(f?.sure ?? 60); if (n >= 1 && n <= cells.length && sure >= 40) found.push({ n, sure, why: String(f?.why || "").slice(0, 80) }); }
    } catch { bad++; }
  }));
  if (bad === sheets.length) return { shots: [], looked: cells.length, why: "failed" };
  // one moment per place: frames next to each other in the same video are the same shot
  const out: Shot377[] = []; for (const f of found.sort((a, b) => b.sure - a.sure)) { const c = cells[f.n - 1]; if (out.some((o) => o.asset === c.asset && Math.abs(o.t - c.t) < 2.5)) continue; out.push({ asset: c.asset, t: c.t, pic: c.cv.toDataURL("image/jpeg", 0.75), why: f.why }); if (out.length >= 8) break; }
  return { shots: out, looked: cells.length };
}
