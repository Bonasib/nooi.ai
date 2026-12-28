// v387: a request that starts a PAID task at an engine is sent once. Before, a lost answer (502/504 from a gateway, a dropped
// connection, no answer in time) was treated like "the engine refused" and the same task was sent up to three times — and the
// engine may have taken each one. Now such an answer is "unsure": it isn't sent again by itself. When the engine calls us back
// (Kie, with the task's id) the job goes on with that task; when no call comes in time, the job is asked once more (lib/jobs.js).
// An answer that says no (400, 422, 429, an error in the engine's own JSON) is certain, and is handled as before.
import { JOBCTX } from "./line124.js";
import { save, STOP387, journalJob } from "./store.js";
const NOT_SENT = /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT_TIMEOUT/;   // the connection was never made
export const UNSURE_MSG = { en: "The engine's answer was lost on the way, so we didn't send it twice — nothing was charged. Try again.",
  ar: "ضاع ردّ المحرّك في الطريق فلم نرسله مرتين — لم يُخصم شيء. حاول مجدداً." };
const unsure = (msg, status) => Object.assign(new Error(msg), { type: "provider", status, retryable: false, unsure: true, noFallback: true, userMsg: UNSURE_MSG.en, userMsgAr: UNSURE_MSG.ar });

// fetch() for a request that starts a task. mark: the task id's prefix in remoteId ("m:", "veo:"…); job: whose task it is
export async function sendOnce(url, init = {}, { ms = +process.env.SEND_TIMEOUT_MS || 180000, mark = "", job = JOBCTX.getStore() } = {}) {
  if (STOP387.on) await new Promise(() => {});   // the server is stopping: it isn't sent now — the job is picked up after the restart
  STOP387.sends++; try { return await send(url, init, ms, mark, job); } finally { STOP387.sends--; }
}
async function send(url, init, ms, mark, job) {
  if (job) { job.sending387 = { t: Date.now(), mark }; journalJob(job); save(); }
  const over = () => { if (job) delete job.sending387; };
  let r, text;
  try { r = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) }); text = await r.text(); }
  catch (e) { const why = [e.message, e.code, e.cause && e.cause.code, e.cause && e.cause.message].filter(Boolean).join(" ");
    if (NOT_SENT.test(why)) { over(); throw Object.assign(new Error("fetch failed: " + why), { type: "network", retryable: true }); }
    throw unsure(e.name === "TimeoutError" ? `No answer from the engine in ${Math.round(ms / 1000)} s` : "The connection to the engine dropped: " + why); }
  let json = false; try { json = !!JSON.parse(text); } catch {}
  if ([502, 504].includes(r.status) || (r.status >= 500 && !json)) throw unsure(`The engine's gateway answered ${r.status}`, r.status);
  over();   // the engine answered: yes or no
  return { ok: r.ok, status: r.status, headers: r.headers, text: async () => text, json: async () => JSON.parse(text) };
}
// reading (a task's state) may be asked again freely — it only needs an end
export const readFetch = (url, init = {}, ms = +process.env.READ_TIMEOUT_MS || 60000) => fetch(url, { signal: AbortSignal.timeout(ms), ...init });
