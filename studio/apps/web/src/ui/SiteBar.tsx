// (v231, v282, v383) The studio inside the site: what the site's own menu holds — its sections, their tools, icons, colours and lines —
// read from localStorage ("nooi.nav282", same origin), where nooi.ai's bar writes it; before a first visit there, nav383.json (the
// same list, written out by the site: `python3 tests/v383.py nav`). The row itself is ui/SiteNav.tsx.
import FALLBACK from "./nav383.json";
import { at } from "../site";

export type Tool = { v: string; en: string; ar: string; svg?: string; d?: [string, string] | null };
export type Sec = { id: string; go: string; en: string; ar: string; svg?: string; hub?: string; d?: [string, string] | null; tools: Tool[] };

export function navSecs(): Sec[] {
  try { const j = JSON.parse(localStorage.getItem("nooi.nav282") || "null"); if (j && Array.isArray(j.secs) && j.secs.length) return j.secs as Sec[]; } catch { /* a private window: the fixed copy */ }
  return FALLBACK as unknown as Sec[];
}
export const SITE_PAGES: [string, string, string][] = (FALLBACK as unknown as Sec[]).map((s) => [s.go, s.en, s.ar]);   // (kept for older callers)
export const pageHref = (id: string) => (id === "studio" || id === "edit" ? at("/studio/") : id === "editroom" ? at("/edit-room") : at("/?view=" + id));   // (v232: home too — "/" alone could reopen the page the site remembered)

export const TILE = <svg viewBox="120 576 1760 848" aria-hidden="true"><path d="M205 1367V861A200.5 200.5 0 0 1 606 861V1138A199 199 0 0 0 1004 1138V1056A197.5 197.5 0 0 1 1399 1056V1114A198.5 198.5 0 0 0 1796 1114V889" fill="none" stroke="#C1FF72" strokeWidth="153" /></svg>;
