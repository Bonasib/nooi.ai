// The film hears its own music: the sound is measured here, once, and kept in the project as numbers.
import { analyseRhythm } from "@forge/motion-engine"; import { editTimeline, get } from "./store.ts"; import { heardAs } from "./ears.ts";
/** the sounds long enough to be music, the longest first */
export const musics = () => { const t = get().timeline, fps = t.comps.find((c) => c.id === t.main)!.fps, n = (id: string) => (/^(mus|trk)_/.test(id) ? 2 : id.startsWith("sfx_") ? 0 : 1); void fps; return [...new Map(t.audio.map((a) => [a.asset, a])).values()].filter((a) => n(a.asset)).sort((a, b) => n(b.asset) - n(a.asset)); };
/** Listens to a sound of the project. False: there is nothing to hear. */
export async function listenTo(asset: string): Promise<boolean> { const pid = get().id, a = get().timeline.assets.find((x) => x.id === asset) as { src: string } | undefined, x = a ? await heardAs(a.src) : null; if (!x || get().id !== pid) return false; const r = analyseRhythm(x, asset, asset.startsWith("mus_") ? +asset.split("_")[2]! || 0 : 0); return editTimeline((t) => { t.rhythm = r; }, "rhythm") !== false; }
/** The rhythm of the sound that is there now: read again only when it is another one. */
export async function freshRhythm(): Promise<boolean> { const t = get().timeline, l = musics(); if (t.rhythm && t.audio.some((a) => a.asset === t.rhythm!.asset)) return true; for (const a of l) if (await listenTo(a.asset)) return true; return false; }
