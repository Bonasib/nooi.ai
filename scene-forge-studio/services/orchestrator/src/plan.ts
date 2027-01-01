// What a request needs and what it costs — worked out before anything is reserved, so what can't work is said at once and costs nothing.
import { filesOfLayer, type RenderRequest, type TimelineGraph } from "@forge/contracts"; import type { Config, Mockable } from "./config.ts"; import { HttpError } from "./errors.ts"; import type { Store } from "./store.ts";
type Seq = { src: string; first: number; frames: number; fps: number };
export const sequenceOf = (r: RenderRequest, id: string): Seq => { const a = r.timeline.assets.find((x) => x.id === id); if (a?.kind !== "sequence") throw new HttpError(400, "bad_request", `${id} isn't a sequence`); return a; };
export function size(r: RenderRequest) { const c = r.timeline.comps.find((k) => k.id === (r.comp ?? r.timeline.main))!, from = r.output.fromFrame ?? 0, to = Math.min(r.output.toFrame ?? c.durationFrames, c.durationFrames), s = r.output.scale; return { from, frames: to - from, fps: c.fps, seconds: (to - from) / c.fps, width: Math.round(c.width * s), height: Math.round(c.height * s) }; }
/** The project's files it uses (by their names in the project); sequences are made by its scenes and masks. */
export function filesOf(r: RenderRequest): string[] {
  const need = new Set<string>(), used = new Set(r.timeline.audio.map((a) => a.asset)); for (const c of r.timeline.comps) for (const l of c.layers) for (const a of filesOfLayer(l)) used.add(a);
  for (const a of r.timeline.assets) if (a.kind !== "sequence" && (used.has(a.id) || a.kind === "font")) need.add(a.src);
  for (const s of r.scenes) { if (s.scene.background.hdri) need.add(s.scene.background.hdri); for (const n of s.scene.nodes) { if (n.asset) need.add(n.asset); if (n.text?.font) need.add(n.text.font); } } for (const m of r.masks) need.add(m.input); return [...need];
}
/** The timeline without the files nothing uses: the renderer opens every file that is listed. */
export const pruned = (t: TimelineGraph): TimelineGraph => { const used = new Set([...t.audio.map((a) => a.asset), ...t.comps.flatMap((c) => c.layers.flatMap(filesOfLayer))]); return { ...t, assets: t.assets.filter((a) => a.kind === "font" || used.has(a.id)) }; };
/** Sequences that a layer shows but nothing in this request makes. */
export const unmade = (r: Pick<RenderRequest, "timeline" | "scenes" | "masks">) => { const made = new Set([...r.scenes, ...r.masks].map((x) => x.assetId)), used = new Set(r.timeline.comps.flatMap((c) => c.layers.flatMap((l) => ("asset" in l ? [l.asset] : [])))); return r.timeline.assets.filter((a) => a.kind === "sequence" && used.has(a.id) && !made.has(a.id)).map((a) => a.id); };

export interface Done { composite: number; scenes: number[]; masks: number[] }
/** In thousandths of a credit. `done`: what was really made (frames); without it, everything that is asked. A stand-in costs nothing. */
export function price(cfg: Pick<Config, "prices" | "mocked">, r: RenderRequest, done?: Done): number {
  const p = cfg.prices, z = size(r), real = (s: Mockable) => !cfg.mocked.has(s); let c = p.base;
  if (real("motion_composite")) c += p.composite * ((z.width * z.height) / 1e6) * ((done?.composite ?? z.frames) / z.fps);
  if (real("blender_render")) r.scenes.forEach((s, i) => { c += p.blender * ((s.scene.resolution.width * s.scene.resolution.height) / 1e6) * (s.samples / 64) * (done?.scenes[i] ?? sequenceOf(r, s.assetId).frames); });
  if (real("ai_mask")) r.masks.forEach((m, i) => { const a = sequenceOf(r, m.assetId); c += p.mask * ((done?.masks[i] ?? a.frames) / a.fps); });
  return Math.ceil(c * 1000);
}
/** asking = only the price is asked: the project and its files needn't be on the server yet (the page sends them when the render starts) */
export async function checkRequest(cfg: Config, store: Store, account: string, r: RenderRequest, ready: { gpu: boolean; vfx: boolean }, asking = false) {
  const bad = (m: string, more = {}) => new HttpError(400, "bad_request", m, more), z = size(r); if (!asking && !(await store.project(r.projectId, account))) throw new HttpError(404, "not_found", "No such project.");
  if (z.frames < 1) throw bad("There is nothing to render between these frames."); if (z.seconds > cfg.maxSeconds) throw bad(`A render can be ${cfg.maxSeconds} seconds long at most.`); if (z.width * z.height > cfg.maxPixels) throw bad(`${z.width}×${z.height} is larger than this server renders.`);
  const ids = [...r.scenes, ...r.masks].map((x) => x.assetId); if (new Set(ids).size !== ids.length) throw bad("Two scenes or masks make the same sequence."); const srcs = ids.map((id) => sequenceOf(r, id).src); if (new Set(srcs).size !== srcs.length) throw bad("Two sequences have the same file name.");
  const u = unmade(r); if (u.length) throw bad(`Nothing in this request makes the sequence ${u.join(", ")}.`, { sequences: u });
  for (const s of r.scenes) { const a = sequenceOf(r, s.assetId), has = Math.max(1, Math.round((s.scene.durationFrames * a.fps) / s.scene.fps)); if (a.frames > has) throw bad(`${s.assetId} wants ${a.frames} frames, but its scene has ${has} at ${a.fps} fps.`); if (s.scene.resolution.width * s.scene.resolution.height > cfg.maxPixels) throw bad(`The scene ${s.scene.id} is larger than this server renders.`); }
  if (!asking) { const have = new Set((await store.assets(r.projectId, account)).map((a) => a.file)), gone = filesOf(r).filter((f) => !have.has(f)); if (gone.length) throw bad(`These files aren't in the project: ${gone.slice(0, 5).join(", ")}`, { files: gone.slice(0, 50) }); }
  if (r.scenes.length && !ready.gpu && !cfg.mocked.has("blender_render")) throw new HttpError(503, "blender_not_configured", "3D scenes can't be rendered on this server yet: no Blender is set up.");
  if (r.masks.length && !ready.vfx && !cfg.mocked.has("ai_mask")) throw new HttpError(503, "ai_worker_not_configured", "AI masks can't be made on this server yet: the AI worker isn't set up.");
}
