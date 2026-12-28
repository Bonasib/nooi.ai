// Who is asking. Three ways, by the server's settings:
//  · an API key: Authorization: Bearer <key> — from FORGE_API_KEYS, or made with POST /v1/keys; only its hash is kept
//  · the site in front (nooi.ai) signs its signed-in user: x-forge-user, x-forge-timestamp, x-forge-role, x-forge-signature (sign.ts)
//  · neither is set: this computer only (the start refuses any other address), one account called "local"
import crypto from "node:crypto"; import type { FastifyRequest } from "fastify"; import type { Config } from "./config.ts"; import { HttpError } from "./errors.ts"; import { newId, sha256 } from "./ids.ts"; import { verifyProxy } from "./sign.ts"; import type { Store } from "./store.ts";
export interface Who { account: string; admin: boolean; by: "key" | "proxy" | "local" }
const no = () => new HttpError(401, "sign_in", "Sign in first."), eq = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b)), one = (v: string | string[] | undefined) => (Array.isArray(v) ? "" : v ?? "");
const LOCAL = /^(localhost|127(\.\d+){3}|\[::1\])(:\d+)?$/i;
export function makeAuth(cfg: Pick<Config, "auth">, store: Store) {
  const wrong = new Map<string, { n: number; until: number }>();
  const miss = (ip: string) => { const now = Date.now(), w = wrong.get(ip); if (wrong.size > 50_000) wrong.clear(); wrong.set(ip, w && w.until > now ? { n: w.n + 1, until: w.until } : { n: 1, until: now + 60_000 }); throw no(); };
  return async (req: FastifyRequest): Promise<Who> => {
    const h = req.headers, w = wrong.get(req.ip); if (w && w.until > Date.now() && w.n >= 30) throw new HttpError(429, "too_many_tries", "Too many wrong sign-ins. Wait a minute.");
    // signed headers that are wrong are never read as "someone else": refused at once
    if (h["x-forge-user"] !== undefined || h["x-forge-signature"] !== undefined) { const user = one(h["x-forge-user"]), role = one(h["x-forge-role"]);
      if (!cfg.auth.proxySecret || !/^[A-Za-z0-9_.@:-]{1,128}$/.test(user) || !["", "admin"].includes(role) || !verifyProxy(cfg.auth.proxySecret, user, one(h["x-forge-timestamp"]), role, one(h["x-forge-signature"]), cfg.auth.skewMs)) return miss(req.ip);
      const account = "site:" + user; await store.account(account); return { account, admin: role === "admin", by: "proxy" }; }
    const token = /^Bearer\s+(\S{1,300})$/i.exec(one(h.authorization))?.[1];
    if (token) { const mine = sha256(token); let hit: { account: string; admin: boolean } | null = null; for (const k of cfg.auth.keys) if (eq(k.hash, mine)) hit = k;   // (all are compared, always)
      const id = /^fk_([0-9a-f]{12})_[A-Za-z0-9_-]{43}$/.exec(token)?.[1]; if (!hit && id) { const k = await store.key(id); if (eq(k?.hash ?? "0".repeat(64), mine) && k) hit = k; }
      if (!hit) return miss(req.ip); await store.account(hit.account); return { account: hit.account, admin: hit.admin, by: "key" }; }
    if (cfg.auth.mode !== "local") throw no();
    // no sign-in at all: a page of another site, or a name that was pointed here, must not reach it
    const from = one(h.origin); let origin = ""; try { origin = from ? new URL(from).host : ""; } catch { origin = "?"; } if (!LOCAL.test(one(h.host)) || (from && !LOCAL.test(origin))) throw new HttpError(403, "local_only", "Without a sign-in this server answers only to this computer."); await store.account("local"); return { account: "local", admin: true, by: "local" };
  };
}
export async function createKey(store: Store, account: string, admin: boolean, name: string) { const id = newId("k").slice(2, 14), key = `fk_${id}_${crypto.randomBytes(32).toString("base64url")}`; await store.account(account); await store.addKey({ id, account, hash: sha256(key), admin, name }); return { id, key, account, admin }; }
