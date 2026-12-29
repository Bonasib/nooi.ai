// Programs a job starts. Each leads its own process group, so stopping it stops everything it started; and each is written down in the
// job's folder, so that what a killed worker left running is stopped by the next one.
import { spawn } from "node:child_process"; import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path"; import { sleep, writeAtomic } from "./ids.ts";
/** Linux: when a process began. A number that was given to another process since doesn't match. */
const born = (pid: number) => { try { const s = fs.readFileSync(`/proc/${pid}/stat`, "utf8"); return s.slice(s.lastIndexOf(")") + 2).split(" ")[19] ?? null; } catch { return null; } };
const alive = (pgid: number) => { try { process.kill(-pgid, 0); return true; } catch (e) { return (e as { code?: string }).code === "EPERM"; } };
const hit = (pgid: number, s: NodeJS.Signals) => { try { process.kill(-pgid, s); } catch { /* gone */ } };
async function stop(pgid: number, graceMs: number) { hit(pgid, "SIGTERM"); const until = Date.now() + graceMs; while (alive(pgid) && Date.now() < until) await sleep(50); hit(pgid, "SIGKILL"); }

export interface Ran { code: number | null; signal: NodeJS.Signals | null; stderr: string }
export async function runProgram(o: { cmd: string; args: string[]; cwd?: string; env?: NodeJS.ProcessEnv; signal: AbortSignal; pidDir?: string; graceMs?: number; onLine?: (line: string) => void }): Promise<Ran> {
  o.signal.throwIfAborted();
  const p = spawn(o.cmd, o.args, { cwd: o.cwd, env: o.env, detached: true, stdio: ["ignore", "pipe", "pipe"] }); let err = "", rest = "", note: string | null = null, stopping: Promise<void> | null = null;
  const ended = new Promise<Ran>((ok, no) => { p.once("error", no); p.once("close", (code, signal) => { if (rest.trim()) o.onLine?.(rest); ok({ code, signal, stderr: err }); }); });
  if (p.pid && o.pidDir) { note = path.join(o.pidDir, `pid-${crypto.randomBytes(6).toString("hex")}.json`); writeAtomic(note, JSON.stringify({ pid: p.pid, born: born(p.pid) })); }
  const abort = () => { if (p.pid) stopping ??= stop(p.pid, o.graceMs ?? 5000); }; o.signal.addEventListener("abort", abort, { once: true }); if (o.signal.aborted) abort();
  p.stdout.setEncoding("utf8").on("data", (x: string) => { rest += x; let i; while ((i = rest.indexOf("\n")) >= 0) { const l = rest.slice(0, i); rest = rest.slice(i + 1); if (l.trim()) o.onLine?.(l); } if (rest.length > 1e6) rest = ""; });
  p.stderr.setEncoding("utf8").on("data", (x: string) => { err = (err + x).slice(-8000); });
  try { const r = await ended; if (p.pid && alive(p.pid)) await stop(p.pid, 1000); return r; }
  finally { o.signal.removeEventListener("abort", abort); await stopping; if (note) fs.rmSync(note, { force: true }); }
}
/** What was left running for a job's folder by a worker that isn't there any more. */
export async function stopLeftovers(dir: string): Promise<number> {
  let n = 0; let names: string[]; try { names = fs.readdirSync(dir); } catch { return 0; }
  for (const f of names.filter((x) => /^pid-[0-9a-f]+\.json$/.test(x))) { try { const { pid, born: b } = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as { pid: number; born: string | null }; if (Number.isInteger(pid) && pid > 1 && alive(pid) && (b === null || born(pid) === b || born(pid) === null)) { await stop(pid, 1000); n++; } } catch { /* half written: its worker died before the program began */ } fs.rmSync(path.join(dir, f), { force: true }); }
  return n;
}
