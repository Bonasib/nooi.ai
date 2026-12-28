// The client of workers/ai-vfx-worker: masks and depth maps as numbered pictures in the shared data folder.
import { type Asset, type MaskRequest, RelPath } from "@forge/contracts"; import { z } from "zod";
import { AdapterError, baseUrl, callJson, type Fetch, sleep } from "./errors.ts"; import type { Env } from "./director.ts";
const Status = z.object({ id: z.string(), kind: z.enum(["mask", "depth"]), status: z.enum(["queued", "running", "completed", "failed", "cancelled"]), progress: z.number(), stage: z.string().nullable(), out_dir: z.string(), pattern: z.string(), first: z.number().int(), frames: z.number().int().nullable(), fps: z.number().nullable(), width: z.number().int().nullable(), height: z.number().int().nullable(), model: z.string().nullable(), device: z.string().nullable(), mocked: z.boolean(), uncertain: z.array(z.number().int()), error: z.object({ code: z.string(), message: z.string() }).nullable() });
export type MaskStatus = z.infer<typeof Status>;
export type MaskOptions = { jobId?: string; outDir: string; model?: "auto" | "birefnet" | "u2net" | "modnet" | "efficientsam" | "sam2"; output?: "grey" | "rgba"; decontaminate?: boolean; smooth?: boolean; refine?: boolean; every?: number };
export type WaitOptions = { signal?: AbortSignal; timeoutMs?: number; onProgress?: (s: MaskStatus) => void };
export class RotoscopeMaskAdapter {
  private readonly url: string; private readonly token: string | undefined; private readonly fetch: Fetch | undefined; private readonly pollMs: number;
  constructor(o: { url: string; token?: string | undefined; fetch?: Fetch; pollMs?: number }) { this.url = baseUrl(o.url, "AI_VFX_URL"); this.token = o.token; this.fetch = o.fetch; this.pollMs = o.pollMs ?? 700; }
  static from(env: Env, o: { fetch?: Fetch } = {}): RotoscopeMaskAdapter | null { return env.AI_VFX_URL ? new RotoscopeMaskAdapter({ url: env.AI_VFX_URL, token: env.AI_VFX_TOKEN || undefined, ...o }) : null; }
  private async status(path: string, signal?: AbortSignal, body?: unknown): Promise<MaskStatus> { const v = await callJson(this.url + path, { what: "the AI VFX worker", timeoutMs: 90_000, fetch: this.fetch, signal, body, headers: this.token ? { authorization: `Bearer ${this.token}` } : undefined }), r = Status.safeParse(v); if (!r.success) throw new AdapterError("bad_answer", "the AI VFX worker's answer has another shape"); return r.data; }
  health(signal?: AbortSignal): Promise<{ ok: boolean; device: string; models: Record<string, { label: string; licence: string; present: boolean }>; mocked: boolean }> { return callJson(`${this.url}/health`, { what: "the AI VFX worker", timeoutMs: 10_000, fetch: this.fetch, signal }); }
  /** Asks for a mask; the same jobId with the same request is the same job. */
  start(r: MaskRequest, o: MaskOptions, signal?: AbortSignal): Promise<MaskStatus> { const { jobId, outDir, ...more } = o; return this.status("/v1/masks", signal, { ...(jobId ? { job_id: jobId } : {}), input: r.input, out_dir: RelPath.parse(outDir), method: r.method, points: r.points, ...(r.box ? { box: r.box } : {}), feather: r.feather, ...more }); }
  startDepth(r: { input: string; outDir: string; jobId?: string; bits?: 8 | 16 }, signal?: AbortSignal): Promise<MaskStatus> { return this.status("/v1/depth", signal, { ...(r.jobId ? { job_id: r.jobId } : {}), input: RelPath.parse(r.input), out_dir: RelPath.parse(r.outDir), bits: r.bits ?? 8 }); }
  get(id: string, signal?: AbortSignal): Promise<MaskStatus> { return this.status(`/v1/masks/${encodeURIComponent(id)}`, signal); }
  cancel(id: string): Promise<MaskStatus> { return this.status(`/v1/masks/${encodeURIComponent(id)}/cancel`, undefined, {}); }
  /** Until it is made. Stopping the wait (signal, time limit) cancels the job; a short outage of the worker doesn't. */
  async wait(id: string, o: WaitOptions = {}): Promise<MaskStatus> {
    const end = Date.now() + (o.timeoutMs ?? 4 * 3600_000); let lost = 0;
    try { for (;;) {
      let s: MaskStatus; try { s = await this.get(id, o.signal); lost = 0; } catch (e) { if (e instanceof AdapterError && e.retry && ++lost < 6) { await sleep(this.pollMs * 2 ** lost, o.signal); continue; } throw e; }
      o.onProgress?.(s); if (s.status === "completed") return s; if (s.status === "failed") throw new AdapterError("failed", s.error?.message ?? "the mask failed", { detail: s.error ? [s.error.code] : [] }); if (s.status === "cancelled") throw new AdapterError("aborted", "the job was cancelled");
      if (Date.now() > end) throw new AdapterError("timeout", "the mask took too long"); await sleep(this.pollMs, o.signal);
    } } catch (e) { if (e instanceof AdapterError && (e.code === "timeout" || o.signal?.aborted)) await this.cancel(id).catch(() => undefined); throw e; }
  }
  async mask(r: MaskRequest, o: MaskOptions & WaitOptions): Promise<MaskStatus> { const { signal, timeoutMs, onProgress, ...m } = o, s = await this.start(r, m, signal); return this.wait(s.id, { ...(signal ? { signal } : {}), ...(timeoutMs ? { timeoutMs } : {}), ...(onProgress ? { onProgress } : {}) }); }
  /** The finished job as a file of a timeline. Grey masks have no alpha: use them as a mask layer with mode "luma". */
  static asset(assetId: string, s: MaskStatus): Asset { if (s.status !== "completed" || !s.frames || !s.fps) throw new AdapterError("config", "the job isn't finished"); return { id: assetId, kind: "sequence", src: `${s.out_dir}/${s.pattern}`, first: s.first, frames: s.frames, fps: s.fps, alpha: s.kind === "mask" ? "straight" : "ignore" }; }
}
