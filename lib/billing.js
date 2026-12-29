// Credits ledger + checkout (Moyasar · Tap · Stripe). Server is the source of truth for balances.
import { user, save, uid, allUsers, col, journal, saveNow } from "./store.js";
import { cfg, configured, S as settings, price as priceOverride } from "./settings.js";
import { PLANS } from "./plans.js";
import { tokenCharged } from "./tokens.js";
import { hiRes161 } from "./kling161.js";
import { resMult365, imgMult366 } from "./models.js";
// v200: a hook the spending cap (lib/guard200.js) sets — called before a hold or a charge; it throws a 402 with the reason
export const hooks200 = { cap: null };
export const FREE_CREDITS = +(process.env.FREE_CREDITS || 100);
// One price table for every tool (credits). Keep in sync with the studio UI.
const VIDEO = { ltxfast: 5, wan22: 12, wan30: 14, hunyuan: 18, ltx23: 28, seedance: 16, kling: 20, qwenwan: 10, hailuo: 15, kling40: 30, kling30: 24, seedance25: 22, seedance20: 16, hailuoh3: 20, veo31: 40, veo31f: 20, grok: 14, pixverse6: 12, kling26: 18, wan27: 12 };
const DUR = (d) => ({ 3: .6, 5: 1, 8: 1.6, 10: 2, 15: 3 }[d] || (d || 5) / 5);
const IMAGE = { sdxl: 1, dotimg: 2, flux: 3 };
const FIXED = { world: 40, voiceclone: 20, voiceconvert: 6, look: 2, sheet: 6, edit: 10, bg: 6, mocap: 20, voice: 3, lipsync: 12, music: 4, sfx: 1, transcribe: 2, dub: 9, "3d": 12, track3d: 8, view3d: 10, place3d: 12, finish: 8 };
const IMG_PRICE = { nano: 2, nanopro: 4, img20: 2, img25: 3, qwen2: 2, mj: 6, seedream5: 3, imagen4: 4, ideogram3: 3, grokimg: 2, flux2: 3 };
const EL_PRICE = { el_flash: 3, el_turbo: 3, el_multi: 4, el_v3: 6 };
// ---- prices follow what each model costs on the AI engine
// Older studio model ids now run as aliases of the engine model they always used.
export const ALIAS = { ltxfast: "seedance", wan22: "wan27", qwenwan: "wan27", hunyuan: "wan27", ltx23: "veo31f", hailuo: "hailuo", sdxl: "img25", flux: "flux2", qwen2: "qwen" };
// What one run costs on the engine in USD — 5 s of 720p video, one image, or one audio/tool job. These are
// estimates: put the real numbers from the engine dashboard in Admin → AI providers → Pricing and prices follow.
export const ENGINE_COST = {
  // engine cost in USD per 5 s of video / per picture / per run, from the engine's published price list (1 engine credit = $0.005):
  // Veo 3.1 Quality $1.275 per 8 s · Veo 3.1 Fast $0.325 per 8 s · Seedance 2.5 $0.085/s · Kling 3.0 $0.07/s · Seedance 2.0 $0.057/s
  // Kling 2.6 $0.28 per 5 s · Hailuo $0.15 per 6 s · Grok Imagine 720p $0.0225/s · Nano Banana Pro $0.09 · GPT Image 2 (2K) $0.05
  // Seedream 5.0 $0.035 · Suno $0.06 · MiniMax image-01 $0.0035 (v183, on the owner's MiniMax key). The rest are estimates — admins can type the real cost in Admin → AI providers.
  // v83 (estimates on the high side until the engine dashboard's real numbers are typed in Admin → AI providers → Pricing):
  // Kling 3.0 Turbo, Seedance 2.0 Mini, Gemini Omni Video, Grok Imagine 1.5, HappyHorse, Motion Control 2.6 / 3.0 (per 5 s of the movement video)
  // v93 Character Swap (the person in a video replaced): v105 on MiniMax H3 at 2K — $0.065/s for the clip it makes plus the same for
  // the video it reads ($0.13 per second of the video → $0.65 per 5 s)
  // v161 Kling 4.0 (its own model now, no longer Kling 3.0 under its name): 28.5 engine credits a second at 720p ($0.1425/s → $0.7125
  // per 5 s), 42.5 at 1080p (×1.5, hiRes161) — the engine's own audio, voices and lip-sync are in that price
  // v375 WAN 2.7 Edit / HappyHorse Edit (videos of real people changed): the second read and the second made are both paid — $0.24 and
  // $0.31 a second of the clip at most (estimates on the high side; the real numbers go in Admin → Pricing)
  video: { vedit375: 1.2, vedit375h: 1.55, kling40: 0.7125, swaplips: 0.3, swaplipspro: 0.5, mcswapfal: 0.75, mcswap: 0.65, mc30: 0.5, gemomni: 0.5, kling30t: 0.35, mc26: 0.325, happyhorse: 0.3, grok15: 0.15, seedance2mini: 0.08, nvcosmos: 0.25, veo31: 0.8, seedance25: 0.425, kling30: 0.35, wan30: 0.3, seedance20: 0.285, kling: 0.28, kling26: 0.28, hailuoh3: 0.25, veo31f: 0.2, wan27: 0.2, pixverse6: 0.2, hailuo: 0.4 /* v271: MiniMax H3 on the owner's key, $0.08/s at 768P (Hailuo 2.3 was $0.125) */, grok: 0.1125, seedance: 0.08 },
  image: { mmimage: 0.0035, nano2lite: 0.035, seedream5lite: 0.035, zimage: 0.01, nvkontext: 0.03, nvsd35: 0.03, nvflux: 0.02, nanopro: 0.09, imagen4: 0.06, mj: 0.05, img20: 0.05, ideogram3: 0.045, seedream5: 0.035, flux2: 0.035, img25: 0.025, nano: 0.02, dotimg: 0.02, qwen: 0.02, grokimg: 0.02 },
  fixed: { lipsync: 0.38, finish: 0.07, music: 0.06, voice: 0.03, sfx: 0.02, bg: 0.01, worldlabs: 0.15, isolate: 0.05 },   // worldlabs: a Marble world (the draft model; set the real cost in Admin → Pricing)
  // (v144 isolate: the voice of a clip alone, per started minute of its sound — an estimate on the high side)
  // content localization, per minute of video (each language separately): speech-to-text · translation · natural voices ·
  // ElevenLabs Dubbing · CAMB.AI · an NVIDIA Content Localization server (GPU time)
  loc: { locstt: 0.007, loctr: 0.004, loctts: 0.15, locclone: 1.5 /* v379: a speaker's own voice kept (MiniMax, once a voice) */, locel: 0.45, loccamb: 0.3, locnv: 0.25 }
};
// the cheapest credit we sell (Studio plan: $53 for 10,000 credits); margin = how many times the engine cost we charge (1.25 = 25% profit)
export const CREDIT_FLOOR_USD = 0.0053;
export const priceFactor = () => +(settings().priceFactor || 1.25);
export const engineCost = (group, id) => { const c = (settings().costs || {})[id]; return c != null ? +c : ENGINE_COST[group][id]; };
export function basePrice(group, id) { id = ALIAS[id] || id; const c = engineCost(group, id); if (c == null) return null; return priceOverride(id, Math.max(1, Math.ceil((c * priceFactor()) / CREDIT_FLOOR_USD))); }
export function priceTable() { const out = { video: {}, image: {}, fixed: {}, loc: {} }; for (const g of Object.keys(out)) { for (const id of Object.keys(ENGINE_COST[g])) out[g][id] = basePrice(g, id); }
  for (const [a, t] of Object.entries(ALIAS)) { if (ENGINE_COST.video[t]) out.video[a] = out.video[t]; if (ENGINE_COST.image[t]) out.image[a] = out.image[t]; }
  out.video.mcswap = basePrice("video", swapCostId()); out.video.swaplips = basePrice("video", lipsCostId()); return out; }
// v115: lips that follow the voice after Replace the person — the engine's video lip sync for the whole video (an estimate:
// swaplips per 5 s; the real cost goes in Admin → AI providers → Pricing)
// (v117: Sync Lipsync 2 Pro on fal.ai, when the owner picks it, has its own cost line — an estimate: swaplipspro per 5 s)
const lipsCostId = () => (String(settings().lipsEngine || process.env.LIPS_ENGINE || "").toLowerCase() === "sync" ? "swaplipspro" : "swaplips");
export const lipsPrice = (b) => (b && b.model === "mcswap" && b.meta?.lips115 ? Math.round((basePrice("video", lipsCostId()) || 0) * DUR(+b.meta?.durVideo || +b.dur || 5)) : 0);
// v116: Replace the person on fal.ai costs the engine more (Seedance 2.0 Fast reference-to-video $0.2419/s × 0.6 with a video):
// its own cost line, used while the owner has fal.ai picked; the page reads the same price (priceTable's mcswap)
const swapCostId = () => (String(settings().swapEngine || process.env.SWAP_ENGINE || "").toLowerCase() === "fal" ? "mcswapfal" : "mcswap");
export function priceOf(kind, b) {
  b = b || {};
  if (kind === "image") { const p = basePrice("image", b.model || "dotimg"); if (p != null) return Math.max(1, Math.round(p * imgMult366(b.model, b.meta))); }
  // nooi Studio 2.0: each part priced with its own model
  if (kind === "video" && +b.meta?.parts > 1 && Array.isArray(b.meta?.partModels) && b.meta.partModels.length) { const n = Math.min(16, +b.meta.parts), per = Math.ceil((+b.dur || 5) / n);
    return Array.from({ length: n }, (_, i) => b.meta.partModels[i] || b.model).reduce((s, m) => s + Math.round((basePrice("video", m) ?? basePrice("video", "seedance")) * DUR(per) * (b.meta?.q365 ? resMult365(m, b.meta?.res) : 1)), 0); }
  if (kind === "video" && Array.isArray(b.meta?.vref395) && b.meta.vref395.length) { const { vref395, ...m } = b.meta, s = vref395.reduce((a, v) => a + Math.max(0, Math.min(15, +v.dur || 0)), 0);   // v395: the engine bills the reference clips' seconds too
    return priceOf(kind, { ...b, meta: m }) + Math.round((basePrice("video", b.model) || 0) * DUR(s)); }
  const vm = b.model === "mcswap" ? swapCostId() : b.model || "seedance";
  if ((kind === "video" || kind === "chapter") && basePrice("video", vm) != null) return Math.round(basePrice("video", vm) * DUR(b.dur) * ((/^mc(26|30)$/.test(b.model) && /1080/.test(b.meta?.res || "")) || hiRes161(b) ? 1.5 : b.meta?.q365 ? resMult365(b.model, b.meta?.res) : 1)) + lipsPrice(b);   // Motion Control and Kling 4.0 in 1080p cost more
  // a character's real face, looks and sheet made with a chosen picture engine cost what that engine's pictures cost (v87)
  if ((kind === "look" || kind === "sheet") && b.model) { const p = basePrice("image", b.model); if (p != null) return Math.max(p, FIXED[kind]); }
  if (kind === "isolate") return (basePrice("fixed", "isolate") || 1) * Math.max(1, Math.ceil((+b.meta?.secs144 || +b.dur || 60) / 60));   // v144: per started minute
  if (ENGINE_COST.fixed[kind] != null && !(kind === "voice" && b.meta?.engine === "elevenlabs")) return basePrice("fixed", kind);
  if (kind === "image" && IMG_PRICE[b.model]) return priceOverride(b.model, IMG_PRICE[b.model]);
  if (kind === "voice" && b.meta?.engine === "elevenlabs") return priceOverride(b.meta.elModel || "el_multi", EL_PRICE[b.meta.elModel] || 4);
  if (kind === "video" || kind === "chapter") return Math.round(priceOverride(b.model, VIDEO[b.model] || 12) * DUR(b.dur));
  if (kind === "image") return IMAGE[b.model] || 2;
  if (kind === "3d") return ({ objects: 12, body: 15, scene: 25 })[b.meta?.mode] || 12;
  if (kind === "world" && (b.meta?.engine === "worldlabs" || (b.meta?.engine === "auto" && configured("worldlabs")))) return basePrice("fixed", "worldlabs") ?? FIXED.world;   // the same choice as gen3dRoute
  return FIXED[kind] ?? 5;
}
export const TEXT_PRICE = { quick: 0, default: 1, complex: 2 };
function acct(uidv) { const u = user(uidv); if (u.credits == null) { u.credits = FREE_CREDITS; u.ledger = [{ id: uid(), t: Date.now(), delta: FREE_CREDITS, reason: "Welcome credits" }]; } u.ledger = u.ledger || []; return u; }
export function balance(uidv) { return acct(uidv).credits; }
// Free period (default on): nothing is charged, prices still show. Admin → Features → "Free period" off (or FREE_PERIOD=false) charges again.
export const freeCredits = () => { const v = (settings().features || {}).freePeriod; return v === undefined ? process.env.FREE_PERIOD !== "false" : v !== false; };
export function charge(uidv, amount, reason, ref) {
  const u = acct(uidv); amount = Math.max(0, Math.round(amount)); if (hooks200.cap && amount && !freeCredits()) hooks200.cap(uidv, amount);
  if (amount && freeCredits()) { u.ledger.unshift({ id: uid(), t: Date.now(), delta: 0, free: amount, reason: reason + " (free period)", ref }); trim387(u); tokenCharged(uidv, amount); save(); return u.credits; }
  if (u.credits < amount) throw Object.assign(new Error("Not enough credits"), { code: 402 });
  u.credits -= amount; u.ledger.unshift({ id: uid(), t: Date.now(), delta: -amount, reason, ref }); journal(uidv, u.ledger[0]); trim387(u); tokenCharged(uidv, amount); save(); return u.credits;
}
// A job's credits are HELD when it starts, CHARGED when it finishes and RELEASED (given back) if it fails: one ledger row that
// changes state (held → charged / released) instead of a charge plus a separate refund. In the free period nothing is held.
export function hold(uidv, amount, reason, ref) {
  const u = acct(uidv); amount = Math.max(0, Math.round(amount)); if (hooks200.cap && amount && !freeCredits()) hooks200.cap(uidv, amount);
  if (amount && freeCredits()) { u.ledger.unshift({ id: uid(), t: Date.now(), delta: 0, free: amount, reason: reason + " (free period)", ref, hold: "free" }); trim387(u); save(); return u.credits; }
  if (u.credits < amount) throw Object.assign(new Error("Not enough credits"), { code: 402 });
  u.credits -= amount; u.ledger.unshift({ id: uid(), t: Date.now(), delta: -amount, reason, ref, hold: "held" }); journal(uidv, u.ledger[0]); trim387(u); save(); return u.credits;
}
// v387: the list keeps 500 rows — and every row still held, however old: a held row that fell off the end could never be given back
function trim387(u) { if (u.ledger.length > 500) u.ledger = [...u.ledger.slice(0, 500), ...u.ledger.slice(500).filter((r) => r.hold === "held")]; }
// v387: held credits whose job is gone or already over (the server stopped in between) — given back, or charged when it was made
export function reconcileHolds387(before) {
  let n = 0; for (const [id, u] of allUsers()) for (const row of u.ledger || []) {
    if (row.hold !== "held" || !row.ref || row.t >= before) continue;
    const jobs = u.jobs || {}, j = jobs[row.ref]; if (j && ["queued", "rendering"].includes(j.status)) continue;
    if (Object.values(jobs).some((x) => x.again136 && x.again136.ref === row.ref)) continue;
    n++; if (j && j.status === "done") settle(id, row.ref); else release(id, row.ref); }
  return n; }
const heldRow = (u, ref) => ref && u.ledger.find((x) => x.ref === ref && x.hold === "held");
export function settle(uidv, ref) { const u = acct(uidv), row = heldRow(u, ref); if (!row) return false; row.hold = "charged"; row.settled = Date.now(); journal(uidv, row); save(); return true; }
// v108: a held amount made smaller once the job knows what it really makes (a swap whose person isn't in every part)
export function lowerHold(uidv, ref, amount) {
  const u = acct(uidv), row = heldRow(u, ref); amount = Math.max(0, Math.round(amount)); if (!row || -row.delta <= amount) return false;
  u.credits += -row.delta - amount; row.lowered = -row.delta - amount; row.delta = -amount; journal(uidv, row); save(); return true;
}
// (and made bigger when the video turns out longer than the page said — refused when the credits aren't there)
export function raiseHold(uidv, ref, amount) {
  const u = acct(uidv), row = heldRow(u, ref); amount = Math.max(0, Math.round(amount)); if (!row || -row.delta >= amount) return true;
  const more = amount + row.delta; if (u.credits < more) throw Object.assign(new Error("Not enough credits"), { code: 402 });
  u.credits -= more; row.delta = -amount; journal(uidv, row); save(); return true;
}
export function release(uidv, ref) {
  const u = acct(uidv), row = heldRow(u, ref); if (!row) return false;
  u.credits += -row.delta; row.held = -row.delta; row.delta = 0; row.hold = "released"; row.released = Date.now(); journal(uidv, row); save(); return true;
}
export function credit(uidv, amount, reason, ref) { const u = acct(uidv); if (/^Refund/.test(reason || "") && freeCredits() && !u.ledger.some((x) => x.delta < 0 && ref && x.ref === ref)) return u.credits; /* nothing was charged in the free period */ u.credits += Math.round(amount); u.ledger.unshift({ id: uid(), t: Date.now(), delta: Math.round(amount), reason, ref }); const p = ref && u.payments?.[ref]; journal(uidv, u.ledger[0], p ? { ref, p, key: p.status === "paid" && p.providerId ? (p.provider || providerName()) + ":" + p.providerId : undefined } : undefined); trim387(u); save(); return u.credits; }

// ---- catalogue (VAT-inclusive prices; amounts in the smallest unit: halalas / cents)
export const CATALOG = {
  p1000: { credits: 1000, SAR: 3500, USD: 900, label: "1,000 credits" },
  p5000: { credits: 5000, SAR: 14900, USD: 3900, label: "5,000 credits" },
  p15000: { credits: 15000, SAR: 37500, USD: 9900, label: "15,000 credits" },
  ...Object.fromEntries(Object.entries(PLANS).filter(([k]) => k !== "free").flatMap(([k, p]) => [
    [k, { credits: p.credits, SAR: p.sar, USD: p.usd, label: k[0].toUpperCase() + k.slice(1) + " plan · 1 month", plan: k, months: 1 }],
    [k + "_y", { credits: p.credits, SAR: Math.round(p.sar * 12 * 0.8), USD: Math.round(p.usd * 12 * 0.8), label: k[0].toUpperCase() + k.slice(1) + " plan · 12 months (−20%)", plan: k, months: 12 }]
  ]))
};
// ---- top-ups & gift cards (prices in halalas / cents, VAT included)
export const TOPUPS = [200, 500, 800, 1200];
export const GIFT_CREDITS = [200, 500, 1200, 5000];
export const GIFT_MONTHS = { 1: 1, 3: 0.95, 6: 0.9, 12: 0.8 };   // price factor per month count
export const CUSTOM_MIN = 50, CUSTOM_MAX = 100000;
// fewer credits cost a little more each; the big fixed packs keep their own prices
export function creditPrice(n) { const rate = n < 500 ? 4.5 : n < 1000 ? 4 : n < 5000 ? 3.5 : 3; const SAR = Math.max(100, Math.round((n * rate) / 10) * 10); return { SAR, USD: Math.max(100, Math.round(SAR / 3.75 / 10) * 10) }; }
const planLabel = (k) => k[0].toUpperCase() + k.slice(1);
export function itemInfo(item) {
  item = String(item || "");
  if (CATALOG[item]) return CATALOG[item];
  let m = /^cr:?(\d{2,6})$/.exec(item);
  if (m) { const n = +m[1]; if (n < CUSTOM_MIN || n > CUSTOM_MAX) return null; return { credits: n, ...creditPrice(n), label: n.toLocaleString("en") + " credits" }; }
  m = /^gift:cr:(\d{2,6})$/.exec(item);
  if (m) { const n = +m[1]; if (n < CUSTOM_MIN || n > CUSTOM_MAX) return null; return { credits: n, ...creditPrice(n), label: "Gift card · " + n.toLocaleString("en") + " credits", gift: { kind: "credits", credits: n } }; }
  m = /^gift:plan:(basic|pro|studio):(1|3|6|12)$/.exec(item);
  if (m) { const p = PLANS[m[1]], mo = +m[2], f = GIFT_MONTHS[mo]; return { credits: 0, SAR: Math.round(p.sar * mo * f), USD: Math.round(p.usd * mo * f), label: `Gift card · ${planLabel(m[1])} plan · ${mo === 12 ? "1 year" : mo + (mo === 1 ? " month" : " months")}`, gift: { kind: "plan", plan: m[1], months: mo, credits: p.credits } }; }
  return null;
}
const base = () => (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
const basic = (k) => "Basic " + Buffer.from(k + ":").toString("base64");
const MOY = () => (process.env.MOYASAR_API || "https://api.moyasar.com").replace(/\/$/, "");   // v189: a stand-in Moyasar for the tests
const form = (o) => new URLSearchParams(o).toString();
export const PROVIDERS = {
  moyasar: {
    configured: () => !!cfg("moyasar").secretKey,
    async create({ amount, currency, description, ref }) {
      const r = await fetch(MOY() + "/v1/invoices", { method: "POST", headers: { Authorization: basic(cfg("moyasar").secretKey), "Content-Type": "application/json" },
        body: JSON.stringify({ amount, currency, description, callback_url: `${base()}/v1/billing/return?provider=moyasar&ref=${ref}`, success_url: `${base()}/v1/billing/return?provider=moyasar&ref=${ref}`, back_url: `${base()}/#account`, metadata: { ref } }) });
      const d = await r.json(); if (!d.url) throw new Error("Moyasar: " + JSON.stringify(d).slice(0, 200)); return { id: d.id, url: d.url };
    },
    async verify(id) { const d = await (await fetch(MOY() + "/v1/invoices/" + encodeURIComponent(id), { headers: { Authorization: basic(cfg("moyasar").secretKey) } })).json();
      const ps = Array.isArray(d.payments) ? d.payments : [], back = (x) => ["refunded", "voided"].includes(x.status);   // the invoice, or every payment on it, given back
      return { paid: d.status === "paid", refunded: back(d) || (ps.some(back) && !ps.some((x) => x.status === "paid" || x.status === "captured")), amount: d.amount, currency: d.currency, ref: d.metadata?.ref, id: d.id }; }
  },
  tap: {
    configured: () => !!cfg("tap").secretKey,
    async create({ amount, currency, description, ref, email }) {
      const r = await fetch("https://api.tap.company/v2/charges", { method: "POST", headers: { Authorization: "Bearer " + cfg("tap").secretKey, "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amount / 100, currency, description, threeDSecure: true, customer: { first_name: "nooi", email: email || "customer@nooi.ai" }, source: { id: "src_all" }, reference: { transaction: ref }, redirect: { url: `${base()}/v1/billing/return?provider=tap&ref=${ref}` }, post: { url: `${base()}/v1/billing/webhook/tap` } }) });
      const d = await r.json(); if (!d.transaction?.url) throw new Error("Tap: " + JSON.stringify(d.errors || d).slice(0, 200)); return { id: d.id, url: d.transaction.url };
    },
    async verify(id) { const d = await (await fetch("https://api.tap.company/v2/charges/" + encodeURIComponent(id), { headers: { Authorization: "Bearer " + cfg("tap").secretKey } })).json(); return { paid: d.status === "CAPTURED", refunded: d.status === "REFUNDED", amount: Math.round((d.amount || 0) * 100), currency: d.currency, ref: d.reference?.transaction }; }
  },
  stripe: {
    configured: () => !!cfg("stripe").secretKey,
    async create({ amount, currency, description, ref }) {
      const r = await fetch("https://api.stripe.com/v1/checkout/sessions", { method: "POST", headers: { Authorization: "Bearer " + cfg("stripe").secretKey, "Content-Type": "application/x-www-form-urlencoded" },
        body: form({ mode: "payment", "line_items[0][quantity]": 1, "line_items[0][price_data][currency]": currency.toLowerCase(), "line_items[0][price_data][unit_amount]": amount, "line_items[0][price_data][product_data][name]": description, client_reference_id: ref, success_url: `${base()}/v1/billing/return?provider=stripe&ref=${ref}&id={CHECKOUT_SESSION_ID}`, cancel_url: `${base()}/#account` }) });
      const d = await r.json(); if (!d.url) throw new Error("Stripe: " + (d.error?.message || "error")); return { id: d.id, url: d.url };
    },
    async verify(id) { const d = await (await fetch("https://api.stripe.com/v1/checkout/sessions/" + id, { headers: { Authorization: "Bearer " + cfg("stripe").secretKey } })).json(); return { paid: d.payment_status === "paid", amount: d.amount_total, currency: String(d.currency || "").toUpperCase(), ref: d.client_reference_id }; }
  }
};
// ---- PayPal (Orders v2). PayPal does not settle SAR, so PayPal checkouts are charged in USD.
PROVIDERS.paypal = {
  configured: () => { const c = cfg("paypal"); return !!(c.clientId && c.secret); },
  api: () => process.env.PAYPAL_API || (cfg("paypal").mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com"),   // (v191: PAYPAL_API — a stand-in PayPal for the tests)
  async token() { const c = cfg("paypal"); const r = await fetch(this.api() + "/v1/oauth2/token", { method: "POST", headers: { Authorization: "Basic " + Buffer.from(c.clientId + ":" + c.secret).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" }); const d = await r.json(); if (!d.access_token) throw new Error("PayPal auth failed"); return d.access_token; },
  async create({ amount, currency, description, ref }) {
    const t = await this.token(); const r = await fetch(this.api() + "/v2/checkout/orders", { method: "POST", headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify({ intent: "CAPTURE", purchase_units: [{ reference_id: ref, custom_id: ref, description, amount: { currency_code: currency, value: (amount / 100).toFixed(2) } }], application_context: { brand_name: "nooi.ai", user_action: "PAY_NOW", return_url: `${base()}/v1/billing/return?provider=paypal&ref=${ref}`, cancel_url: `${base()}/#account` } }) });
    const d = await r.json(); const link = (d.links || []).find((l) => l.rel === "approve" || l.rel === "payer-action"); if (!link) throw new Error("PayPal: " + JSON.stringify(d).slice(0, 200)); return { id: d.id, url: link.href };
  },
  async verify(id) { const t = await this.token(); let d = await (await fetch(this.api() + "/v2/checkout/orders/" + id, { headers: { Authorization: "Bearer " + t } })).json();
    if (d.status === "APPROVED") d = await (await fetch(this.api() + "/v2/checkout/orders/" + id + "/capture", { method: "POST", headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" } })).json();
    const pu = (d.purchase_units || [])[0] || {}; const amt = pu.payments?.captures?.[0]?.amount || pu.amount || {}; return { paid: d.status === "COMPLETED", amount: Math.round(parseFloat(amt.value || 0) * 100), currency: amt.currency_code, ref: pu.custom_id || pu.reference_id }; }
};
// ---- Airwallex (Payment Intents + hosted checkout via their JS SDK)
PROVIDERS.airwallex = {
  configured: () => { const c = cfg("airwallex"); return !!(c.clientId && c.apiKey); },
  api: () => cfg("airwallex").env === "prod" ? "https://api.airwallex.com" : "https://api-demo.airwallex.com",
  async token() { const c = cfg("airwallex"); const d = await (await fetch(this.api() + "/api/v1/authentication/login", { method: "POST", headers: { "x-client-id": c.clientId, "x-api-key": c.apiKey, "Content-Type": "application/json" } })).json(); if (!d.token) throw new Error("Airwallex auth failed"); return d.token; },
  async create({ amount, currency, ref }) { const t = await this.token(); const d = await (await fetch(this.api() + "/api/v1/pa/payment_intents/create", { method: "POST", headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify({ request_id: ref, amount: amount / 100, currency, merchant_order_id: ref, descriptor: "NOOI.AI", return_url: `${base()}/v1/billing/return?provider=airwallex&ref=${ref}`, metadata: { ref } }) })).json();
    if (!d.id) throw new Error("Airwallex: " + JSON.stringify(d).slice(0, 200)); return { id: d.id, airwallex: { intent_id: d.id, client_secret: d.client_secret, currency, env: cfg("airwallex").env === "prod" ? "prod" : "demo", successUrl: `${base()}/v1/billing/return?provider=airwallex&ref=${ref}` } }; },
  async verify(id) { const t = await this.token(); const d = await (await fetch(this.api() + "/api/v1/pa/payment_intents/" + id, { headers: { Authorization: "Bearer " + t } })).json(); return { paid: d.status === "SUCCEEDED", amount: Math.round((d.amount || 0) * 100), currency: d.currency, ref: d.merchant_order_id || d.metadata?.ref }; }
};
if (process.env.PAYMENT_TEST === "1") PROVIDERS.test = {
  configured: () => true,
  async create({ amount, currency, ref }) { return { id: `test_${amount}_${currency}_${ref}`, url: `${base()}/v1/billing/return?provider=test&ref=${ref}&id=test_${amount}_${currency}_${ref}` }; },
  async verify(id) { const [, a, c, ...r] = String(id).split("_"); return { paid: true, amount: +a, currency: c, ref: r.join("_") }; }
};
Object.keys(PROVIDERS).forEach((k) => { const c = PROVIDERS[k].configured; if (typeof c === "function") PROVIDERS[k].configured = c.bind(PROVIDERS[k]); });
// a preview copy of the site (deploy/stage.sh, NOOI_STAGE=1) never takes real payments
export const enabledPayments = () => process.env.NOOI_STAGE === "1" ? [] : Object.keys(PROVIDERS).filter((k) => (settings().payments[k]?.enabled ?? (process.env.PAYMENT_PROVIDER === k)) && PROVIDERS[k].configured());
export const provider = (k) => { const list = enabledPayments(); return PROVIDERS[k && list.includes(k) ? k : list[0]] || null; };
export const providerName = (k) => { const list = enabledPayments(); return k && list.includes(k) ? k : list[0]; };
// pending checkouts: ref -> {uid, item, id, amount, currency, done}
export function startCheckout(uidv, item, currency, coupon, extra = {}) {
  const c = itemInfo(item); if (!c) throw Object.assign(new Error("Unknown item"), { code: 400 });
  const cur = currency === "USD" ? "USD" : "SAR"; const u = acct(uidv); u.payments = u.payments || {};
  let amount = c[cur], applied = null;
  if (coupon) { const k = col("coupons", {})[String(coupon).trim().toUpperCase()]; const ok = k && k.expires > Date.now() && (!k.allow?.length || k.allow.includes(uidv)) && !k.used.includes(uidv) && (k.scope === "all" || (k.scope === "plans") === !!c.plan);
    if (!ok) throw Object.assign(new Error("This discount code isn't valid for this purchase"), { code: 400 }); amount = Math.round(amount * (100 - k.pct) / 100); applied = k.code; }
  const g = c.gift && extra.gift ? Object.fromEntries(["toName", "toEmail", "fromName", "message", "design", "lang"].map((k) => [k, String(extra.gift[k] || "").slice(0, k === "message" ? 300 : 120)])) : null;
  if (g && g.toEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(g.toEmail)) throw Object.assign(new Error("Enter a valid email for the gift"), { code: 400 });
  const ref = uid(); u.payments[ref] = { ref, item, amount, currency: cur, coupon: applied, status: "pending", created: Date.now(), snap: c, gift: g, email: extra.email || null }; save();
  return { ref, amount, currency: cur, description: "nooi.ai · " + c.label + (applied ? ` (${applied})` : "") };
}
const finishing = new Map();   // ref → promise: the return page and the webhook can arrive together
export function finishCheckout(uidv, ref, providerId) {
  if (finishing.has(ref)) return finishing.get(ref);
  const pr = finishOnce(uidv, ref, providerId).finally(() => finishing.delete(ref)); finishing.set(ref, pr); return pr;
}
// v189: payments that can't be faked or used twice. Before, the return page and the webhook could name WHICH payment to check
// (?id= / the webhook's body): a customer could pay once and show that same paid invoice for any number of new orders of the same
// price. Now the payment checked is always the one this server made for the order (kept when the checkout started); the provider
// must say it belongs to this order (its metadata / reference); and one provider payment can pay one order only (paid189).
async function finishOnce(uidv, ref, providerId) {
  const u = acct(uidv); const p = u.payments?.[ref]; if (!p) throw new Error("Unknown payment");
  if (p.status === "paid") return p;                      // idempotent
  const id = p.providerId || providerId, name = p.provider || providerName(); if (!id || !PROVIDERS[name]) return p;
  const v = await PROVIDERS[name].verify(id);
  if (!v.paid) { if (!p.checked) p.checked = 0; p.checked++; p.lastCheck = Date.now(); return p; }
  if (v.ref != null && String(v.ref) !== ref) throw new Error("This payment belongs to another order");
  if (v.amount !== p.amount || String(v.currency).toUpperCase() !== p.currency) throw new Error("Amount mismatch");
  const used = col("paid189", {}), key = name + ":" + id;
  if (used[key] && used[key] !== ref) throw new Error("This payment was already used for another order");
  used[key] = ref; p.status = "paid"; p.paidAt = Date.now(); if (name === "moyasar") p.live = !/^sk_test_/.test(String(cfg("moyasar").secretKey || ""));   // (v190: Admin's "a test payment went through")
   const c = p.snap || itemInfo(p.item); if (p.coupon) { const k = col("coupons", {})[p.coupon]; if (k && !k.used.includes(uidv)) k.used.push(uidv); }
  if (c.gift) { const { createGift } = await import("./gifts.js"); p.giftCode = (await createGift(uidv, c, p.gift || {}, ref)).code; }
  else {
    if (!c.gift && c.plan) { u.plan = c.plan; u.planUntil = Date.now() + (c.months || 1) * 30 * 864e5; u.planRefill = Date.now(); u.planYearly = (c.months || 1) > 1; }
    credit(uidv, c.credits, "Purchase · " + c.label, ref); }
  try { const { makeInvoice } = await import("./invoices.js"); p.invoice = await makeInvoice(uidv, p, c); } catch (e) { console.warn("invoice", e.message); }
  if (!c.gift && c.plan) { try { (await import("./refer173.js")).subscribed173(uidv); } catch (e) { console.warn("invite", e.message); } }   // (v173: a friend invited by a member subscribed)
  save(); saveNow(); return p;   // (v387: a payment is on the disk before anything else goes on)
}
export function findPayment(ref) { for (const [id, u] of allUsers()) if (u.payments?.[ref]) return id; return null; }
// v189: the order a provider's payment id belongs to (a webhook that only names the invoice) → [user, ref]
export function findByProviderId(pid) { pid = String(pid || ""); if (!pid) return null; for (const [id, u] of allUsers()) for (const [ref, p] of Object.entries(u.payments || {})) if (p.providerId === pid) return [id, ref]; return null; }
// v189: a paid order the provider later refunded (or voided): marked, and the credits it bought taken back (as many as are left)
export async function checkRefund189(uidv, ref) {
  const u = acct(uidv), p = u.payments?.[ref]; if (!p || p.status !== "paid" || p.refunded) return p || null;
  const v = await PROVIDERS[p.provider || providerName()].verify(p.providerId); if (!v.refunded) return p;
  p.refunded = Date.now(); const c = p.snap || itemInfo(p.item) || {};
  const back = Math.min(Math.max(0, u.credits), c.gift ? 0 : c.credits || 0);
  if (back) { u.credits -= back; u.ledger.unshift({ id: uid(), t: Date.now(), delta: -back, reason: "Payment refunded · " + (c.label || p.item), ref }); journal(uidv, u.ledger[0], { ref, p }); trim387(u); }
  save(); saveNow(); return p;
}
// v189: a paid checkout whose customer closed the page before coming back and whose webhook didn't arrive is still credited:
// every 10 minutes the open checkouts of the last 2 days (2 minutes old at least) are checked with the provider
export async function reconcile189(now = Date.now()) {
  if (process.env.NOOI_STAGE === "1") return 0; let n = 0;
  for (const [id, u] of allUsers()) for (const [ref, p] of Object.entries(u.payments || {})) {
    if (p.status !== "pending" || !p.providerId || now - (p.created || 0) > 48 * 3600e3 || now - (p.created || 0) < 120e3) continue;
    if (p.lastCheck && now - p.lastCheck < 9 * 60e3) continue;
    try { const r = await finishCheckout(id, ref); if (r && r.status === "paid") n++; } catch (e) { p.lastCheck = now; console.warn("payment check", ref, e.message); }
  }
  if (n) console.log("payments: " + n + " paid checkout(s) credited by the check"); return n;
}
const check189 = () => reconcile189().catch((e) => console.warn("payment check", e.message));
setTimeout(check189, +process.env.PAY_CHECK_FIRST_MS || 60e3).unref(); setInterval(check189, 10 * 60e3).unref();   // a minute after a start too (an update's restart)

// Yearly plans: add the monthly credits every 30 days while the plan is active
export function refillPlans() { const now = Date.now(); for (const [id, u] of allUsers()) { if (!u.planYearly || !u.plan || (u.planUntil || 0) < now) continue; if (now - (u.planRefill || 0) >= 30 * 864e5) { const c = PLANS[u.plan]; if (c) credit(id, c.credits, "Monthly credits · " + u.plan + " (yearly)"); u.planRefill = now; save(); } } }
