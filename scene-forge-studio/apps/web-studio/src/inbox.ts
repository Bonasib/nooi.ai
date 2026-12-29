// What the site's prompt box sent along: the words, the length, the shape and the pictures (left in this browser by nooi.ai, same address).
import { put, urlOf } from "./files.ts"; import { type Brief, set } from "./store.ts";
export const BOX = "nooi-forge-in"; const OLD = 30 * 60_000, EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };
interface Sent { words?: unknown; seconds?: unknown; aspect?: unknown; pics?: unknown; at?: unknown }
const read = () => new Promise<Sent | undefined>((ok, no) => { const r = indexedDB.open(BOX, 1); r.onupgradeneeded = () => r.result.createObjectStore("in"); r.onerror = () => no(r.error); r.onsuccess = () => { const d = r.result, t = d.transaction("in", "readwrite"), o = t.objectStore("in"), g = o.get("now"); g.onsuccess = () => { if (g.result) o.delete("now"); }; t.oncomplete = () => { d.close(); ok(g.result as Sent | undefined); }; t.onerror = () => { d.close(); no(t.error); }; }; });
/** Read once and taken away, so a reload doesn't do it again. */
export async function takeIn() { try {
  const s = await read(); if (!s || typeof s.at !== "number" || Date.now() - s.at > OLD) return;
  const words = typeof s.words === "string" ? s.words.trim().slice(0, 4000) : "", pics: Brief["pics"] = [];
  for (const p of (Array.isArray(s.pics) ? s.pics : []).slice(0, 8) as { name?: unknown; blob?: unknown }[]) if (p?.blob instanceof Blob && EXT[p.blob.type] && p.blob.size < 40e6) { const src = await put(p.blob, EXT[p.blob.type]!); pics.push({ src, url: urlOf(src), name: String(p.name ?? "").slice(0, 60) }); }
  if (words || pics.length) set({ tab: "director", brief: { words, pics, go: !!words, ...(typeof s.seconds === "number" && s.seconds >= 3 && s.seconds <= 90 ? { seconds: Math.round(s.seconds) } : {}), ...(typeof s.aspect === "string" && /^(9:16|1:1|16:9|4:5)$/.test(s.aspect) ? { aspect: s.aspect } : {}) } });
} catch { /* nothing was sent, or this browser keeps nothing */ } }
