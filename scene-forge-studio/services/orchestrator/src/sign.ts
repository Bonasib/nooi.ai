// Signatures: outgoing webhooks, the sign-in passed by a trusted proxy, and links to files. All HMAC-SHA256, all compared in constant time.
import crypto from "node:crypto";
const mac = (secret: string, s: string) => crypto.createHmac("sha256", secret).update(s).digest("hex");
const same = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const signWebhook = (secret: string, timestamp: number, body: string) => "v1=" + mac(secret, `${timestamp}.${body}`);
/** For whoever receives: is it ours, is it new? `seen` keeps the delivery ids already taken — a delivery that is retried has the same id. */
export function verifyWebhook(o: { secret: string; timestamp: string | undefined; signature: string | undefined; body: string; deliveryId?: string; seen?: { has(id: string): boolean; add(id: string): unknown }; toleranceSeconds?: number; now?: number }): { ok: true } | { ok: false; why: "malformed" | "signature" | "old" | "seen" } {
  const t = Number(o.timestamp); if (!o.signature || !/^\d{10}$/.test(o.timestamp ?? "")) return { ok: false, why: "malformed" };
  if (!same(o.signature, signWebhook(o.secret, t, o.body))) return { ok: false, why: "signature" };
  if (Math.abs((o.now ?? Date.now()) / 1000 - t) > (o.toleranceSeconds ?? 300)) return { ok: false, why: "old" };
  if (o.seen) { const id = o.deliveryId ?? o.signature; if (o.seen.has(id)) return { ok: false, why: "seen" }; o.seen.add(id); }
  return { ok: true };
}

/** What the site in front sends for its signed-in user: x-forge-user, x-forge-timestamp (seconds), x-forge-role ("admin" or none), x-forge-signature. */
export const signProxy = (secret: string, user: string, timestamp: number, role = "") => mac(secret, `forge-proxy-v1\n${user}\n${timestamp}\n${role}`);
export const verifyProxy = (secret: string, user: string, timestamp: string, role: string, signature: string, skewMs: number, now = Date.now()) => /^\d{10}$/.test(timestamp) && Math.abs(now - Number(timestamp) * 1000) <= skewMs && same(signature, signProxy(secret, user, Number(timestamp), role));

export const signLink = (secret: string, what: string, until: number) => mac(secret, `forge-link-v1\n${what}\n${until}`);
export const verifyLink = (secret: string, what: string, until: string, sig: string, now = Date.now()) => /^\d{13}$/.test(until) && Number(until) > now && same(sig, signLink(secret, what, Number(until)));

/** The webhooks' secrets at rest: AES-256-GCM. */
export function seal(key: Buffer, s: string) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv), d = Buffer.concat([c.update(s, "utf8"), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString("base64"); }
export function unseal(key: Buffer, s: string) { const b = Buffer.from(s, "base64"), d = crypto.createDecipheriv("aes-256-gcm", key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"); }
