// One JSON line per event. Keys, signatures and secrets never reach it: by the name of the field, and by their look inside text.
export type Fields = Record<string, unknown>;
export interface Log { info(msg: string, f?: Fields): void; warn(msg: string, f?: Fields): void; error(msg: string, f?: Fields): void; child(f: Fields): Log }
const SECRET = /secret|token|password|authorization|signature|api[-_]?key|cookie/i;
export const redact = (v: unknown, d = 0): unknown => {
  if (typeof v === "string") return v.replace(/\bfk_[A-Za-z0-9_-]{8,}/g, "fk_…").replace(/\b(Bearer|Basic)\s+\S+/gi, "$1 …").replace(/([?&](?:sig|token|key)=)[^&\s"]+/gi, "$1…").replace(/:\/\/([^/\s:@]+):[^/\s@]+@/g, "://$1:…@").slice(0, 4000);
  if (v instanceof Error) return { name: v.name, message: redact(v.message), stack: redact(v.stack ?? ""), ...("code" in v ? { code: v.code } : {}) };
  if (Array.isArray(v)) return d > 5 ? "…" : v.slice(0, 50).map((x) => redact(x, d + 1));
  if (v && typeof v === "object") return d > 5 ? "…" : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SECRET.test(k) && x ? "…" : redact(x, d + 1)]));
  return v;
};
export function makeLog(base: Fields = {}, write: (line: string) => void = (l) => void process.stdout.write(l + "\n")): Log {
  const say = (level: string) => (msg: string, f: Fields = {}) => write(JSON.stringify({ at: new Date().toISOString(), level, msg: redact(msg), ...(redact({ ...base, ...f }) as Fields) }));
  return { info: say("info"), warn: say("warn"), error: say("error"), child: (f) => makeLog({ ...base, ...f }, write) };
}
export const quiet: Log = { info() {}, warn() {}, error() {}, child: () => quiet };
