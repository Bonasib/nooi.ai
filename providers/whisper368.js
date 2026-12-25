// v368: speech to text on our own server (deploy/whisper.sh → deploy/whisper-server.py on 127.0.0.1): the words and when each is said.
// Free — nothing is paid to anyone. Used when no ElevenLabs / OpenAI key is saved, and when theirs fails.
import fs from "fs";
import { cfg } from "../lib/settings.js";
const base = () => String(cfg("whisper").baseUrl || "").replace(/\/$/, "");
export const localStt = () => /^https?:\/\//.test(base());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ask(p, o = {}) { const r = await fetch(base() + p, { ...o, signal: AbortSignal.timeout(o.ms || 20000) }), j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error("Speech-to-text on this server: " + (j.error || r.status)), { status: r.status }); return j; }
// wav = a 16 kHz, one-channel, 16-bit file → {lang, words: [{s, e, text, spk}], by}
export async function hear368(wav, lang, onProgress) {
  const { id } = await ask("/?lang=" + encodeURIComponent(lang || ""), { method: "POST", body: fs.readFileSync(wav), headers: { "content-type": "audio/wav" }, ms: 120000 });
  let miss = 0;
  for (;;) { await sleep(700); let j; try { j = await ask("/j/" + id); miss = 0; } catch (e) { if (e.status === 404 || ++miss > 5) throw e; continue; }
    if (j.state === "failed") throw new Error("Speech-to-text on this server: " + (j.error || "failed"));
    if (j.state === "done") return { lang: j.lang || lang || null, words: (j.words || []).map((w) => ({ s: +w.s || 0, e: +w.e || 0, text: String(w.text || "").trim(), spk: 0 })).filter((w) => w.text), by: "whisper" };
    if (onProgress) onProgress(+j.progress || 0); }
}
export const health368 = () => ask("/health", { ms: 4000 });
