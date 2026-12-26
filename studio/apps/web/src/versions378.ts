// (v378) Versions: one finished edit → copies in other shapes and languages. The words (titles, captions, the words inside motion
// graphics) are translated once per language by the site's text AI; pictures that don't fill the new shape get a blurred background.
// The voice-over stays in its own language. The edit that is open is never changed.
import * as C from "@nooi/editor-core";
import type { Project } from "@nooi/editor-core";
import { api } from "./api";
import { templateOf } from "./motion/templates";
export const LANGS378: [string, string, string][] = [["ar", "Arabic", "العربية"], ["en", "English", "الإنجليزية"], ["es", "Spanish", "الإسبانية"], ["fr", "French", "الفرنسية"], ["de", "German", "الألمانية"], ["tr", "Turkish", "التركية"], ["ur", "Urdu", "الأردية"], ["hi", "Hindi", "الهندية"], ["id", "Indonesian", "الإندونيسية"], ["zh", "Chinese", "الصينية"]];
export const SHAPES378: C.Aspect[] = ["9:16", "1:1", "4:5", "16:9"];
export interface Version378 { lang: string | null; aspect: C.Aspect }
const LETTERS = /\p{L}/u, copy = (p: Project): Project => JSON.parse(JSON.stringify(p));
/** every place in a project that holds words to read: get and set */
export function words378(p: Project): { get: string; set: (s: string) => void }[] {
  const out: { get: string; set: (s: string) => void }[] = [], add = (get: unknown, set: (s: string) => void) => { if (typeof get === "string" && LETTERS.test(get) && !/^https?:|^[@#][\w.]+$/.test(get.trim())) out.push({ get, set }); };
  for (const tr of p.tracks) for (const c of tr.clips) { if (c.type !== "text") continue;
    if (!c.motion) { add(c.text, (s) => { c.text = s; }); continue; }
    const tpl = templateOf(c.motion.tpl), props = c.motion.props as Record<string, unknown>; if (!tpl || tpl.id === "code" || tpl.id === "scene3d") continue;
    for (const f of tpl.fields) if ((f.type === "text" || f.type === "list") && !/^(from|to|place|handle|url|user)$/.test(f.k)) add(props[f.k], (s) => { props[f.k] = s; }); }
  return out;
}
export async function translate378(p0: Project, to: string): Promise<Project> {
  const p = copy(p0), W = words378(p); if (!W.length) return p; const uniq = [...new Set(W.map((w) => w.get))];
  const lines = uniq.flatMap((s) => s.split("\n")), r = await api.req<{ lines: string[] }>("/v1/translate149", { json: { lines, to } }); let i = 0; const map = new Map<string, string>();
  for (const s of uniq) { const n = s.split("\n").length; map.set(s, s.split("\n").map((l, k) => (l.trim() ? r.lines[i + k] || l : l)).join("\n")); i += n; } for (const w of W) w.set(map.get(w.get) || w.get); return p;
}
export function shape378(p0: Project, aspect: C.Aspect): Project {
  const p = copy(p0); if (C.aspectOf(p.width, p.height) === aspect) return p; const was = p.width / p.height, f = C.frameSize(aspect, "1080p"); p.width = f.w; p.height = f.h; const now = f.w / f.h, vids = p.tracks.filter((t) => t.kind === "video"), main = vids[vids.length - 1];
  // the main pictures fill the new frame when that keeps most of them, otherwise they are shown whole over their own blurred picture
  for (const tr of p.tracks) for (const c of tr.clips) { if (c.type !== "media") continue; const a = p.assets[c.asset]; if (!a || a.kind === "audio" || !a.w || !a.h) continue; const k = a.w / a.h, full = tr === main || (Math.abs(c.transform.x) < 0.02 && Math.abs(c.transform.y) < 0.02 && c.transform.scale >= 0.98); if (!full) continue;
    const need = Math.max(k / now, now / k); if (c.keyframes.scale?.length || c.keyframes.x?.length || c.keyframes.y?.length) { c.fillBg = "blur"; continue; } if (need < 1.35) { c.transform = { ...c.transform, x: 0, y: 0, scale: Math.round(need * 1000) / 1000 }; } else { c.transform = { ...c.transform, x: 0, y: 0, scale: 1 }; c.fillBg = "blur"; } }
  // words: a size is a share of the frame's height, so a taller frame would make them bigger than its width holds
  const g = Math.min(1, now / was); if (g < 1) for (const tr of p.tracks) for (const c of tr.clips) if (c.type === "text" && !c.motion) c.style.size = Math.round(Math.max(c.style.size * Math.max(0.55, g), 0.024) * 10000) / 10000; return p;
}
export function newProject378(p: Project, v: Version378, label: string): Project { const q = copy(p); q.id = C.uid(); q.name = `${p.name} · ${label}`.slice(0, 80); q.createdAt = q.updatedAt = Date.now(); void v; return q; }
