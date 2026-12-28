import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path";
/** Every id that becomes a folder or a file's name is made here, never taken from a request. */
export const newId = (prefix: string) => `${prefix}_${crypto.randomBytes(12).toString("hex")}`;
export const sha256 = (s: string | Buffer) => crypto.createHash("sha256").update(s).digest("hex");
/** The same thing always gives the same text, whatever the order of its keys. */
export const canonical = (v: unknown): string => (Array.isArray(v) ? `[${v.map(canonical).join(",")}]` : v && typeof v === "object" ? `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => JSON.stringify(k) + ":" + canonical(x)).join(",")}}` : JSON.stringify(v ?? null));
export const sameText = (a: string, b: string) => crypto.timingSafeEqual(crypto.createHash("sha256").update(a).digest(), crypto.createHash("sha256").update(b).digest());
/** A file is whole or not there: written beside, flushed, then renamed. */
export function writeAtomic(file: string, data: string | Buffer, mode = 0o600) {
  fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = `${file}.${crypto.randomBytes(6).toString("hex")}.part`;
  try { const fd = fs.openSync(tmp, "wx", mode); try { fs.writeFileSync(fd, data); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } fs.renameSync(tmp, file); } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
}
/** `rel` inside `root`, links followed: null when it isn't there or leads out. */
export function inside(root: string, rel: string): string | null {
  if (!rel || path.isAbsolute(rel) || rel.includes("\0") || rel.split(/[\\/]/).includes("..")) return null;
  try { const base = fs.realpathSync(root), real = fs.realpathSync(path.join(base, rel)); return real === base || real.startsWith(base + path.sep) ? real : null; } catch { return null; }
}
export const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((ok) => { if (signal?.aborted) return ok(); const done = () => { clearTimeout(t); signal?.removeEventListener("abort", done); ok(); }; const t = setTimeout(done, ms); signal?.addEventListener("abort", done, { once: true }); });
