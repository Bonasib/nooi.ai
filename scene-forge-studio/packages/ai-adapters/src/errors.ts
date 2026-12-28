// Every failure of a service has a code; `retry` says if asking again later may help.
export type AdapterCode = "timeout" | "aborted" | "unreachable" | "http" | "refused" | "bad_answer" | "failed" | "config";
export class AdapterError extends Error {
  override name = "AdapterError"; readonly code: AdapterCode; readonly status: number | undefined; readonly detail: string[]; readonly retry: boolean;
  constructor(code: AdapterCode, message: string, o: { status?: number; detail?: string[]; retry?: boolean; cause?: unknown } = {}) {
    super(message, { cause: o.cause }); this.code = code; this.status = o.status; this.detail = o.detail ?? [];
    this.retry = o.retry ?? (code === "timeout" || code === "unreachable" || (code === "http" && (o.status === 429 || (o.status ?? 0) >= 500)));
  }
}
export type Fetch = typeof fetch;
export type Call = { fetch?: Fetch | undefined; timeoutMs: number; signal?: AbortSignal | undefined; headers?: Record<string, string> | undefined; body?: unknown; method?: string; maxBytes?: number; what: string };
/** A base address without its last slash; http and https only. */
export function baseUrl(v: string, name: string): string { let u: URL; try { u = new URL(v); } catch { throw new AdapterError("config", `${name} isn't an address: ${v}`); } if (!/^https?:$/.test(u.protocol)) throw new AdapterError("config", `${name} must be http or https`); return u.href.replace(/[?#].*$/, "").replace(/\/+$/, ""); }
/** One request with an end: the time limit covers the whole answer, the caller's signal stops it, the body has a size limit. */
export async function call(url: string, o: Call): Promise<{ bytes: Uint8Array; type: string }> {
  const limit = AbortSignal.timeout(o.timeoutMs), signal = o.signal ? AbortSignal.any([o.signal, limit]) : limit, max = o.maxBytes ?? 32 * 1024 * 1024;
  try {
    const r = await (o.fetch ?? fetch)(url, { method: o.method ?? (o.body === undefined ? "GET" : "POST"), headers: { ...(o.body === undefined ? {} : { "content-type": "application/json" }), ...o.headers }, ...(o.body === undefined ? {} : { body: JSON.stringify(o.body) }), signal, redirect: "error" });
    const parts: Uint8Array[] = []; let n = 0;
    if (r.body) for await (const c of r.body as unknown as AsyncIterable<Uint8Array>) { n += c.length; if (n > max) throw new AdapterError("bad_answer", `${o.what} sent more than ${Math.round(max / 1e6)} MB`); parts.push(c); }
    const bytes = new Uint8Array(n); let at = 0; for (const p of parts) { bytes.set(p, at); at += p.length; }
    if (!r.ok) throw new AdapterError(r.status >= 400 && r.status < 500 && ![408, 429].includes(r.status) ? "refused" : "http", `${o.what} answered ${r.status}: ${words(bytes)}`, { status: r.status });
    return { bytes, type: r.headers.get("content-type") ?? "" };
  } catch (e) {
    if (e instanceof AdapterError) throw e;
    if (o.signal?.aborted) throw new AdapterError("aborted", `${o.what}: stopped`, { cause: e });
    const cause = (e as { cause?: { code?: string } }).cause?.code ?? "";
    if (limit.aborted || /TIMEOUT/.test(cause)) throw new AdapterError("timeout", `${o.what} didn't answer in ${Math.round(o.timeoutMs / 1000)} seconds`, { cause: e });
    throw new AdapterError("unreachable", `${o.what} can't be reached${cause ? ` (${cause})` : ""}`, { cause: e });
  }
}
const words = (b: Uint8Array): string => { const t = new TextDecoder().decode(b.subarray(0, 4000)); try { const j = JSON.parse(t) as { error?: unknown; message?: unknown }; const e = j.error ?? j.message ?? j; return (typeof e === "string" ? e : typeof (e as { message?: unknown })?.message === "string" ? (e as { message: string }).message : JSON.stringify(e)).slice(0, 400); } catch { return t.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200) || "no words"; } };
export async function callJson<T = unknown>(url: string, o: Call): Promise<T> { const { bytes } = await call(url, o); try { return JSON.parse(new TextDecoder().decode(bytes)) as T; } catch (e) { throw new AdapterError("bad_answer", `${o.what} didn't answer with JSON`, { cause: e }); } }
export const sleep = (ms: number, signal?: AbortSignal): Promise<void> => new Promise((ok, no) => { const stop = () => { clearTimeout(t); no(new AdapterError("aborted", "stopped")); }; if (signal?.aborted) return no(new AdapterError("aborted", "stopped")); const t = setTimeout(() => { signal?.removeEventListener("abort", stop); ok(); }, ms); signal?.addEventListener("abort", stop, { once: true }); });
