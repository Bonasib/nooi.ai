// The AI worker (workers/ai-vfx-worker): masks made by free models on our own computer. Both see the same folder (its DATA_DIR = our AI_VFX_DATA_DIR);
// it is told paths relative to that.
//   POST /v1/masks {job_id, input, method, points, box, feather, out_dir} → {status, frames, fps, pattern}
//   GET /v1/masks/{id} · POST /v1/masks/{id}/cancel · GET /health
import fs from "node:fs"; import path from "node:path"; import { z } from "zod"; import type { MaskRequest } from "@forge/contracts"; import type { Config } from "../config.ts"; import { StageError, messageOf } from "../errors.ts"; import { sleep } from "../ids.ts";
export interface LocalAIProvider { readonly name: string; readonly configured: boolean; /** null: ready. Otherwise why not. */ check(): Promise<string | null> }
export interface MaskTask { id: string; traceId: string; request: MaskRequest; /** absolute */ input: string; /** absolute */ outDir: string; /** how many frames the timeline shows */ want: number; signal: AbortSignal; onProgress(part: number): void }
/** `pattern`: a file name in outDir with %05d in it. */
export interface MaskFrames { frames: number; fps: number | null; pattern: string; /** the worker says that it only drew something */ mocked?: boolean }
export interface RotoscopeProvider extends LocalAIProvider { mask(t: MaskTask): Promise<MaskFrames> }
const Answer = z.object({ status: z.string(), frames: z.number().int().min(0).nullish(), fps: z.number().nullish(), pattern: z.string().max(300).nullish(), progress: z.number().nullish(), mocked: z.boolean().nullish(), error: z.unknown().optional(), message: z.unknown().optional() });
const words = (a: { error?: unknown; message?: unknown; detail?: unknown }) => { const e = a.error ?? a.message ?? a.detail, s = typeof e === "string" ? e : e && typeof e === "object" && "message" in e ? String(e.message) : ""; return s.replace(/\/[\w./-]{3,}/g, "…").slice(0, 300); };

export class HttpRotoscope implements RotoscopeProvider {
  readonly name = "ai-vfx-worker"; readonly configured: boolean; constructor(private c: Config["vfx"], private pollMs = 1000) { this.configured = !!c.url; }
  private async ask(method: string, route: string, o: { body?: unknown; signal?: AbortSignal; trace?: string; ms?: number } = {}) {
    const limit = AbortSignal.timeout(o.ms ?? 30_000), signal = o.signal ? AbortSignal.any([o.signal, limit]) : limit; let r: Response;
    try { r = await fetch(this.c.url + route, { method, signal, redirect: "error", headers: { ...(o.body ? { "content-type": "application/json" } : {}), ...(this.c.token ? { authorization: "Bearer " + this.c.token } : {}), ...(o.trace ? { "x-trace-id": o.trace } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined }); }
    catch (e) { o.signal?.throwIfAborted(); throw new StageError("ai_worker_away", "The AI worker doesn't answer", true, { cause: e }); }
    const text = (await r.text().catch(() => "")).slice(0, 100_000); let j: Record<string, unknown> = {}; try { j = JSON.parse(text); } catch { /* not JSON */ }
    if (!r.ok) { const again = r.status >= 500 || r.status === 429 || r.status === 408; throw new StageError(again ? "ai_worker_error" : "mask_refused", `The AI worker ${again ? "failed" : "refused this clip"}${words(j) ? ": " + words(j) : ` (${r.status})`}`, again, { cause: Object.assign(new Error("HTTP " + r.status), { status: r.status }) }); } return j;
  }
  async check() { if (!this.configured) return "AI_VFX_URL is empty"; try { await this.ask("GET", "/health", { ms: 3000 }).then((h) => { if (h.ok === false) throw new Error("the AI worker runs, but its models aren't there yet"); }); return null; } catch (e) { return messageOf(e); } }
  async mask(t: MaskTask): Promise<MaskFrames> {
    if (!this.configured) throw new StageError("ai_worker_not_configured", "AI masks can't be made here yet: the AI worker isn't set up"); const q = t.request, at = "/v1/masks/" + encodeURIComponent(t.id), base = fs.realpathSync(this.c.dataDir), rel = (p: string) => { const r = path.relative(base, fs.realpathSync(p)).split(path.sep).join("/"); if (!r || r.startsWith("..")) throw new StageError("ai_worker_not_configured", "The AI worker doesn't see this server's work folder (AI_VFX_DATA_DIR)"); return r; };
    let told: Promise<unknown> | null = null; const stop = () => { told = this.ask("POST", at + "/cancel", { ms: 5000 }).catch(() => {}); }; t.signal.addEventListener("abort", stop, { once: true });
    try {
      // (it may answer when all is done, or at once and be asked again)
      let a = Answer.parse(await this.ask("POST", "/v1/masks", { signal: t.signal, trace: t.traceId, ms: 6 * 3_600_000, body: { job_id: t.id, input: rel(t.input), method: q.method, points: q.points, box: q.box ?? null, feather: q.feather, out_dir: rel(t.outDir) } })), lost = 0;
      for (;;) {
        const s = a.status.toLowerCase(); if (["completed", "done", "succeeded", "ok"].includes(s)) break;
        if (["failed", "error"].includes(s)) throw new StageError("mask_failed", `The mask couldn't be made${words(a) ? ": " + words(a) : ""}`); if (["cancelled", "canceled"].includes(s)) throw new StageError("mask_failed", "The AI worker stopped this mask", true);
        if (typeof a.progress === "number") t.onProgress(Math.max(0, Math.min(1, a.progress))); await sleep(this.pollMs, t.signal); t.signal.throwIfAborted();
        try { a = Answer.parse(await this.ask("GET", at, { signal: t.signal, trace: t.traceId })); lost = 0; } catch (e) { t.signal.throwIfAborted(); if (e instanceof StageError && (e.cause as { status?: number } | undefined)?.status === 404) throw new StageError("ai_worker_error", "The AI worker was restarted and forgot this mask", true); if (e instanceof StageError && e.retryable && ++lost < 10) continue; throw e; }
      }
      if (!a.frames || !a.pattern) throw new StageError("mask_failed", "The AI worker finished without giving frames", true); return { frames: a.frames, fps: a.fps ?? null, pattern: a.pattern, mocked: !!a.mocked };
    } catch (e) { if (e instanceof z.ZodError) throw new StageError("ai_worker_error", "The AI worker gave an answer the studio doesn't understand", true, { cause: e }); throw e; }
    finally { t.signal.removeEventListener("abort", stop); await told; }
  }
}
