// The motion engine's renderer (@forge/motion-engine/server): the timeline → files, in this process (it drives a browser and FFmpeg).
import fs from "node:fs"; import type { TimelineGraph } from "@forge/contracts"; import { StageError } from "../errors.ts";
export interface CompositeOptions { timeline: TimelineGraph; comp?: string; assetsDir: string; out: string; format: "mp4" | "webm" | "mov" | "png"; scale?: number; crf?: number; fromFrame?: number; toFrame?: number; alpha?: boolean; motionBlur?: boolean; signal?: AbortSignal; onProgress?: (p: { stage: "motion_composite" | "audio_mix"; done: number; of: number }) => void; workDir: string }
export interface CompositeResult { files: string[]; width: number; height: number; fps: number; frames: number; seconds: number; loudness: number | null }
export interface Compositor { readonly name: string; check(): Promise<string | null>; render(o: CompositeOptions): Promise<CompositeResult> }
type Render = (o: CompositeOptions) => Promise<CompositeResult>;
export class MotionEngineCompositor implements Compositor {
  readonly name = "motion-engine"; private fn: Promise<Render> | null = null;
  private load() { return (this.fn ??= import("@forge/motion-engine/server").then((m): Render => m.renderTimeline).catch((e) => { this.fn = null; throw new StageError("compositor_missing", "The studio's renderer isn't installed on this server", false, { cause: e }); })); }
  async check() { try { await this.load(); const { chromiumPath } = await import("@forge/motion-engine/server"); if (chromiumPath()) return null; const { chromium } = await import("playwright-core"); return fs.existsSync(chromium.executablePath()) ? null : "there is no Chromium (CHROMIUM_PATH)"; } catch (e) { return (e as Error).message; } }
  async render(o: CompositeOptions) { return (await this.load())(o); }
}
/** A part of the studio that another package gives; asked for when it is needed, so the server also starts without it and says what is missing. */
export const loadPart = <T>(name: string): Promise<T> => import(/* @vite-ignore */ name) as Promise<T>;
