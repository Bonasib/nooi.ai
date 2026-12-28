// ComfyUI on our own machine (optional): a workflow the owner made and exported with "Save (API format)" is queued, followed, and its files are fetched.
import { AdapterError, baseUrl, call, callJson, type Fetch, sleep } from "./errors.ts"; import type { Env } from "./director.ts";
export type ComfyWorkflow = Record<string, { class_type: string; inputs: Record<string, unknown>; [k: string]: unknown }>;
export type ComfyFile = { node: string; name: string; type: string; bytes: Uint8Array };
export type ComfyRun = { workflow: unknown; /** "6.text": "…" puts a value into node 6's input `text` */ set?: Record<string, unknown>; signal?: AbortSignal; timeoutMs?: number; onState?: (s: "queued" | "running") => void; maxFileBytes?: number };
type Entry = { status?: { status_str?: string; completed?: boolean; messages?: [string, Record<string, unknown>][] }; outputs?: Record<string, Record<string, unknown>> };
export class ComfyUIAdapter {
  private readonly url: string; private readonly fetch: Fetch | undefined; private readonly pollMs: number; readonly client = crypto.randomUUID();
  constructor(o: { url: string; fetch?: Fetch; pollMs?: number }) { this.url = baseUrl(o.url, "COMFYUI_URL"); this.fetch = o.fetch; this.pollMs = o.pollMs ?? 1000; }
  static from(env: Env, o: { fetch?: Fetch } = {}): ComfyUIAdapter | null { return env.COMFYUI_URL ? new ComfyUIAdapter({ url: env.COMFYUI_URL, ...o }) : null; }
  private json<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> { return callJson<T>(this.url + path, { what: "ComfyUI", timeoutMs: 30_000, fetch: this.fetch, body, signal }); }
  async health(): Promise<boolean> { try { await this.json("/system_stats"); return true; } catch { return false; } }
  async run(o: ComfyRun): Promise<{ id: string; files: ComfyFile[] }> {
    if (o.signal?.aborted) throw new AdapterError("aborted", "stopped"); const graph = prepare(o.workflow, o.set ?? {}), end = Date.now() + (o.timeoutMs ?? 30 * 60_000);
    const q = await this.json<{ prompt_id?: string; node_errors?: Record<string, { errors?: { message?: string; details?: string }[] }> }>("/prompt", { prompt: graph, client_id: this.client }), wrong = Object.entries(q.node_errors ?? {}).flatMap(([n, e]) => (e.errors ?? []).map((x) => `node ${n}: ${[x.message, x.details].filter(Boolean).join(" — ")}`));
    if (!q.prompt_id) throw new AdapterError("refused", "ComfyUI didn't take the workflow", { detail: wrong }); const id = q.prompt_id; let done: Entry | undefined, state = "", lost = 0;
    try {   // (the queueing itself isn't stopped half-way: a job nobody knows the number of would go on)
      while (!done) {
        if (Date.now() > end) throw new AdapterError("timeout", "the ComfyUI workflow took too long"); await sleep(this.pollMs, o.signal);
        let h: Record<string, Entry>; try { h = await this.json(`/history/${encodeURIComponent(id)}`, undefined, o.signal); lost = 0; } catch (e) { if (e instanceof AdapterError && e.retry && ++lost < 5) continue; throw e; }
        const e = h[id]; if (e?.status?.status_str === "error") { const m = e.status.messages?.find(([k]) => k === "execution_error")?.[1]; throw new AdapterError("failed", `ComfyUI failed${m ? ` in node ${String(m.node_id)} (${String(m.node_type)}): ${String(m.exception_message).trim().slice(0, 300)}` : ""}`); }
        if (e && (e.status?.completed !== false)) { done = e; break; }
        if (o.onState) { const now = await this.json<{ queue_running?: unknown[][] }>("/queue", undefined, o.signal).then((x) => (x.queue_running?.some((r) => r.includes(id)) ? "running" : "queued"), () => state); if (now && now !== state) { state = now; o.onState(now as "queued" | "running"); } }
      }
    } catch (e) { if (e instanceof AdapterError && (e.code === "aborted" || e.code === "timeout")) await this.cancel(id); throw e; }
    const files: ComfyFile[] = [];
    for (const [node, out] of Object.entries(done.outputs ?? {})) for (const v of Object.values(out)) for (const f of Array.isArray(v) ? v as Record<string, unknown>[] : []) if (f && typeof f.filename === "string" && f.type === "output") {
      const u = new URLSearchParams({ filename: f.filename, subfolder: String(f.subfolder ?? ""), type: "output" }), r = await call(`${this.url}/view?${u}`, { what: "ComfyUI", timeoutMs: 10 * 60_000, fetch: this.fetch, signal: o.signal, maxBytes: o.maxFileBytes ?? 1024 ** 3 }); files.push({ node, name: f.filename.split(/[\\/]/).at(-1)!, type: r.type, bytes: r.bytes }); }
    if (!files.length) throw new AdapterError("bad_answer", "the workflow ended without a saved file (does it have a Save node?)"); return { id, files };
  }
  /** Out of the queue, and stopped if it is the one being made. */
  async cancel(id: string): Promise<void> { for (const [p, b] of [["/queue", { delete: [id] }], ["/interrupt", { prompt_id: id }]] as const) await call(this.url + p, { what: "ComfyUI", timeoutMs: 5000, fetch: this.fetch, body: b }).catch(() => undefined); }
}
function prepare(w: unknown, set: Record<string, unknown>): ComfyWorkflow {
  const bad = (m: string) => new AdapterError("config", m); if (!w || typeof w !== "object" || Array.isArray(w)) throw bad("the workflow isn't a JSON object"); if ("nodes" in w && "links" in w) throw bad("this is the editor's own file — export it from ComfyUI with “Save (API format)”");
  const g = structuredClone(w) as ComfyWorkflow; if (!Object.keys(g).length) throw bad("the workflow is empty"); for (const [k, n] of Object.entries(g)) if (!n || typeof n.class_type !== "string" || !n.inputs || typeof n.inputs !== "object") throw bad(`node ${k} has no class_type / inputs`);
  for (const [k, v] of Object.entries(set)) { const i = k.indexOf("."), n = Object.hasOwn(g, k.slice(0, i)) ? g[k.slice(0, i)] : undefined, f = k.slice(i + 1); if (i < 1 || !n || !Object.hasOwn(n.inputs, f)) throw bad(`the workflow has no input ${k}`); n.inputs[f] = v; } return g;
}
