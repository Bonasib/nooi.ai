// (v368) nooi's library of real sounds: recordings with no conditions on their use (CC0 / public domain — public/sfx368/SOURCES.md),
// plus a group made by code for titles and graphics. Files are fetched when heard or added; a bed (rain, a highway, a fireplace…)
// loops without a seam, so it can lie under a whole video.
import { at } from "../site";
import { encodeWav } from "../engine/wav";

export type Snd = { id: string; g: string; en: string; ar: string; d: number; h?: number; loop?: 1; t: string; syn?: 1 };
export const LIB_GROUPS = ["nature", "city", "steps", "doors", "home", "kitchen", "people", "animals", "desk", "cloth", "break", "action", "machine", "motion"];
let list: Snd[] = [], asked: Promise<Snd[]> | null = null;
export const libList = () => list;
export const loadLib = (): Promise<Snd[]> => (asked ||= fetch(at("/sfx368/index.json")).then((r) => { if (!r.ok) throw new Error("sounds " + r.status); return r.json() as Promise<Snd[]>; }).then((l) => (list = l)).catch(() => { asked = null; return []; }));
export const libUrl = (id: string) => at("/sfx368/" + id + ".mp3");
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u064B-\u065F\u0670]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
const STOP = new Set("the and with for add put some sound sounds effect effects real realistic very then its under over على في من مع عند تحت فوق صوت اصوات موثر موثرات صوتي اضف ضع واقعي حقيقي كل".split(" ").map(norm));
const stem = (w: string) => { let x = w.replace(/^(?:و|ب|ل|ك|ف)?ال(?=.{3,})/, ""); if (/^[a-z]/.test(x)) x = x.replace(/(?:ing|es|s)$/, (m) => (x.length - m.length >= 3 ? "" : m)); return x; };
const words = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w)).map(stem);
/** the library's sounds for some words, best first (English or Arabic); `strict`: a word of the sound's own name or search words must be said */
export function libFind(q: string, strict = false): Snd[] {
  const ws = words(q); if (!ws.length) return [];
  return list.map((s, i) => { const nm = words(s.en + " " + s.ar), tg = words(s.t); let k = 0;
    for (const w of ws) k += nm.includes(w) ? 5 : tg.includes(w) ? 3 : !strict && [...nm, ...tg].some((x) => x.startsWith(w) || (w.length > 4 && x.length > 3 && w.startsWith(x))) ? 1 : 0;
    return { s, k: k && k - nm.length * 0.1 - (s.syn ? 0.6 : 0) - i * 0.0001 }; }).filter((x) => x.k > 0).sort((a, b) => b.k - a.k).map((x) => x.s);
}
const buf = new Map<string, Promise<ArrayBuffer>>();
const bytes = (id: string) => { let b = buf.get(id); if (!b) { b = fetch(libUrl(id)).then((r) => { if (!r.ok) throw new Error("sound " + r.status); return r.arrayBuffer(); }); b.catch(() => buf.delete(id)); buf.set(id, b); if (buf.size > 24) buf.delete(buf.keys().next().value as string); } return b; };
/** the sound as a file for the timeline: as it is, or `secs` long (a bed repeated, anything else cut), faded where it was cut */
export async function libFile(id: string, secs?: number, name = "snd-" + id): Promise<File | null> {
  try {
    const b = await bytes(id); if (!secs) return new File([b], name + ".mp3", { type: "audio/mpeg" });
    const c = new OfflineAudioContext(2, 48000, 48000), a = await c.decodeAudioData(b.slice(0)), n = Math.round(secs * 48000), loop = !!list.find((s) => s.id === id)?.loop;
    const o = new OfflineAudioContext(2, n, 48000), s = o.createBufferSource(), g = o.createGain(); s.buffer = a; s.loop = loop; s.connect(g).connect(o.destination);
    const end = loop ? secs : Math.min(secs, a.duration), f = Math.min(0.6, end / 6); g.gain.setValueAtTime(1, 0); if (loop || a.duration > secs) { g.gain.setValueAtTime(1, end - f); g.gain.linearRampToValueAtTime(0, end); } s.start();
    return new File([encodeWav(await o.startRendering())], name + ".wav", { type: "audio/wav" });
  } catch { return null; }
}
// one sound is heard at a time; a second tap stops it
let el: HTMLAudioElement | null = null, now = "", tell: (id: string) => void = () => {};
export const onLibPlay = (f: (id: string) => void) => { tell = f; };
export function playLib(id: string) {
  const was = now; el?.pause(); el = null; now = ""; tell(""); if (was === id) return;
  const a = el = new Audio(libUrl(id)); now = id; tell(id); const off = () => { if (el === a) { now = ""; tell(""); } }; a.onended = a.onerror = off; void a.play().catch(off);
}
export const stopLib = () => { el?.pause(); el = null; if (now) { now = ""; tell(""); } };
