// Requests to addresses that people give (webhooks). The address is checked at the moment of connecting — on the very addresses the
// connection is made to — so a name that first points outside and then inside (DNS rebinding) gets nowhere. Redirects aren't followed.
import dns from "node:dns"; import http from "node:http"; import https from "node:https"; import net from "node:net"; import { HttpError } from "./errors.ts";
const inner = new net.BlockList();
for (const [a, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]] as const) inner.addSubnet(a, n, "ipv4");
// only 2000::/3 is the public IPv6; inside it, the ranges that carry an IPv4 address or are for documents
const outer6 = new net.BlockList(); outer6.addSubnet("2000::", 3, "ipv6"); const odd6 = new net.BlockList(); for (const [a, n] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) odd6.addSubnet(a, n, "ipv6");
export function isPublicIp(ip: string) { const v = net.isIP(ip); return v === 4 ? !inner.check(ip, "ipv4") : v === 6 ? outer6.check(ip, "ipv6") && !odd6.check(ip, "ipv6") : false; }
/** Never, also with WEBHOOK_ALLOW_PRIVATE: the clouds' own "who am I" address hands out keys. */
const isLinkLocal = (ip: string) => /^(::ffff:)?169\.254\./i.test(ip) || /^fe[89ab]/i.test(ip) || /^fd00:ec2::254$/i.test(ip) || /^::ffff:a9fe:/i.test(ip);
const fine = (ip: string, priv: boolean) => (priv ? net.isIP(ip) > 0 && !isLinkLocal(ip) : isPublicIp(ip));

export function checkUrl(s: string, allowPrivate: boolean): URL {
  const no = (m: string) => new HttpError(400, "bad_webhook_url", m); let u: URL; try { u = new URL(s); } catch { throw no("This isn't an address."); }
  if (u.protocol !== "https:" && !(allowPrivate && u.protocol === "http:")) throw no("The webhook's address must start with https://"); if (u.username || u.password) throw no("The address can't carry a name or a password."); if (s.length > 500) throw no("The address is too long.");
  const h = u.hostname.replace(/^\[|\]$/g, ""); if (net.isIP(h) ? !fine(h, allowPrivate) : !allowPrivate && (!h.includes(".") || /(^|\.)(localhost|local|internal|intranet|lan|home|corp|arpa)\.?$/i.test(h))) throw no("This address is inside a private network."); return u;
}
export function post(url: string, body: string, headers: Record<string, string>, o: { allowPrivate: boolean; timeoutMs: number; ca?: string }): Promise<number> {
  const u = checkUrl(url, o.allowPrivate);
  const lookup: net.LookupFunction = (host, opt, cb) => dns.lookup(host, { ...opt, all: true }, (e, list) => { if (e) return cb(e, "", 0); const bad = list.find((a) => !fine(a.address, o.allowPrivate)); if (bad || !list.length) return cb(Object.assign(new Error("the address leads into a private network"), { code: "EPRIVATE" }), "", 0); if (opt.all) return (cb as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list); cb(null, list[0]!.address, list[0]!.family); });
  return new Promise((ok, no) => {
    const rq = (u.protocol === "https:" ? https : http).request(u, { method: "POST", lookup, agent: false, ca: o.ca, headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body), "user-agent": "SceneForge-Webhook/1", ...headers } }, (r) => { r.resume(); r.on("error", () => {}); ok(r.statusCode ?? 0); setTimeout(() => rq.destroy(), 1000).unref(); });
    const all = setTimeout(() => rq.destroy(new Error("no answer in time")), o.timeoutMs); rq.on("close", () => clearTimeout(all)); rq.on("error", no); rq.end(body);
  });
}
