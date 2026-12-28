// (v383) How a video is watched on a slow connection. A page can't assume the film arrives as fast as it plays: it starts on the light
// copy when the browser says the connection is slow, moves to it after a real stop, tries a broken download again by itself, and says
// so meanwhile. Used by Edit Room's player; the full editor uses `mend` for its own video elements.
interface Conn { effectiveType?: string; downlink?: number; saveData?: boolean }
const K = "nooi.slow383"; let felt = (() => { try { return sessionStorage.getItem(K) === "1"; } catch { return false; } })();
/** (v386) the example films play at 5.3 Mbit/s: at 2.65 the player took the full film and stood still, so "slow" is under 5. */
/** what the browser says about the connection, or what this visit has already felt */
export const slow383 = () => { const c = (navigator as Navigator & { connection?: Conn }).connection; return felt || !!c && (!!c.saveData || /2g|3g/.test(c.effectiveType || "") || (c.downlink != null && c.downlink > 0 && c.downlink < 5)); };
export const feltSlow = () => { felt = true; try { sessionStorage.setItem(K, "1"); } catch { /* */ } };
const LITE = new Map<string, string>(), ASK = new Map<string, Promise<string | null>>();
export const setLite = (url: string, lite?: string | null) => { if (lite) LITE.set(url, lite); };
export const liteOf = (url: string) => LITE.get(url) || null;
/** (v384) the light copy, waiting a little for one being made now (for the small pictures of the timeline: they never take the original's megabytes from the player) */
export async function liteSoon(url: string, ms = 30000): Promise<string | null> { await new Promise((r) => setTimeout(r, 0)); const have = LITE.get(url), p = ASK.get(url); return have || !p ? have || null : Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]); }
/** asks the server for the light copy of one's own video and waits for it (it is made in the background) */
export function askLite(url: string, ask: () => Promise<{ url?: string; busy?: boolean }>): Promise<string | null> {
  const have = LITE.get(url); if (have) return Promise.resolve(have); let p = ASK.get(url);
  if (!p) { p = (async () => { for (let i = 0; i < 90; i++) { const j = await ask().catch(() => null); if (!j) return null; if (j.url) { LITE.set(url, j.url); return j.url; } if (!j.busy) return null; await new Promise((r) => setTimeout(r, 4000)); } return null; })(); ASK.set(url, p); void p.then((u) => { if (!u) ASK.delete(url); }); }
  return p;
}
/** a video or sound whose download breaks starts again where it was: 0.5 s, 1.5 s, 4 s, 8 s, 15 s later, or as soon as the device is online */
export function mend(el: HTMLMediaElement, on?: (state: "again" | "gone") => void) {
  let n = 0, t = 0; const go = () => { clearTimeout(t); removeEventListener("online", go); if (!el.error || !el.getAttribute("src")) return; const at = el.currentTime, was = !el.paused, src = el.getAttribute("src")!; el.addEventListener("loadedmetadata", () => { if (at > 0.05) el.currentTime = at; }, { once: true }); el.src = src; el.load(); if (was) void el.play().catch(() => undefined); };
  el.addEventListener("error", () => { if (!el.getAttribute("src")) return; if (n >= 5) { on?.("gone"); return; } on?.("again"); t = window.setTimeout(go, [500, 1500, 4000, 8000, 15000][n++]); addEventListener("online", go); });
  el.addEventListener("timeupdate", () => { if (el.readyState >= 3) n = 0; });
}
