// Outgoing webhooks. A delivery is written down in the same transaction that ends the job, and sent from here until it is taken or given up.
// Headers: x-forge-event · x-forge-delivery (the same for every try) · x-forge-timestamp (seconds) · x-forge-signature v1=HMAC-SHA256(secret, timestamp.body)
import type { Config } from "./config.ts"; import { messageOf } from "./errors.ts"; import { sleep } from "./ids.ts"; import type { Log } from "./log.ts"; import { post } from "./net.ts"; import { signWebhook, unseal } from "./sign.ts"; import type { Delivery, Store } from "./store.ts";
export class Webhooks {
  private stopped = new AbortController(); private loop: Promise<void> | null = null; private wake = new AbortController();
  constructor(private cfg: Config, private store: Store, private key: Buffer, private bodyOf: (d: Delivery) => Promise<unknown>, private log: Log) {}
  start() { this.loop ??= (async () => { while (!this.stopped.signal.aborted) { let n = 0; try { n = await this.round(); } catch (e) { this.log.error("webhooks can't be sent", { error: e }); } if (!n) { this.wake = new AbortController(); await sleep(Math.max(500, this.cfg.worker.pollMs), AbortSignal.any([this.stopped.signal, this.wake.signal])); } } })(); return this; }
  nudge() { this.wake.abort(); }
  async stop() { this.stopped.abort(); await this.loop; }
  /** Sends what is due. */
  async round(): Promise<number> { const now = await Promise.all(Array.from({ length: 4 }, () => this.store.takeDelivery(this.cfg.webhook.timeoutMs + 30_000))); const due = now.filter((d) => d !== null); await Promise.all(due.map((d) => this.send(d))); return due.length; }
  private async send(d: Delivery) {
    const w = this.cfg.webhook; let code: number | null = null, error: string | null = null;
    try {
      const hook = await this.store.hook(d.account); if (!hook) { await this.store.deliveryDone(d.id, d.attempts, { status: "dead", code: null, error: "the webhook was removed" }); return; }
      const body = JSON.stringify({ event: d.event, deliveryId: d.id, ...((await this.bodyOf(d)) as object) }), ts = Math.floor(Date.now() / 1000);
      code = await post(d.url, body, { "x-forge-event": d.event, "x-forge-delivery": d.id, "x-forge-timestamp": String(ts), "x-forge-signature": signWebhook(unseal(this.key, hook.secret), ts, body) }, { allowPrivate: w.allowPrivate, timeoutMs: w.timeoutMs }); if (code < 200 || code > 299) error = `answered ${code}`;
    } catch (e) { error = messageOf(e); }
    if (!error) { await this.store.deliveryDone(d.id, d.attempts, { status: "delivered", code, error: null }); return; }
    const over = code === 410 || d.attempts >= w.attempts, wait = Math.min(6 * 3_600_000, w.backoffMs * 3 ** (d.attempts - 1)) * (0.75 + Math.random() / 2);   // 10 s, 30 s, 90 s … about four hours in all
    this.log.warn(over ? "webhook given up" : "webhook not taken, again later", { delivery: d.id, attempt: d.attempts, error }); await this.store.deliveryDone(d.id, d.attempts, { status: over ? "dead" : "pending", code, error, nextAt: Date.now() + Math.round(wait) });
  }
}
