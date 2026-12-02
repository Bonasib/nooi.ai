// nooi Motion (v318): animated maps — the explainer's paper map. Real country shapes (Natural Earth, public domain, through the
// world-atlas package, ISC — turned into /studio/map318.json: outer rings in tenths of a degree), drawn frame by frame on the
// device: the camera flies from the wide view to the places, the borders draw in as dashed ink lines, the route grows along a
// great circle with a dot riding its tip, a hand-drawn circle lands on the destination and the names get a marker highlight.
// The same picture in the preview and the export (the export waits for the map — mapReady318()).
import { AR, BG, T, cl, ease, measure, outK, text, type MCtx, type Template } from "./kit";

interface Poly { n: number; xs: Float32Array; ys: Float32Array; b: [number, number, number, number] }
interface Country { name: string; polys: Poly[]; c: [number, number] }
let DATA: Country[] | null = null, LOADING: Promise<void> | null = null;
/** the map's shapes (fetched once, about 60 KB compressed); the preview draws again when they arrive */
export function mapReady318(): Promise<void> {
  if (DATA) return Promise.resolve();
  if (!LOADING) LOADING = (async () => {
    const base = (import.meta.env.BASE_URL || "/studio/");
    const r = await fetch(base + "map318.json"); const raw = (await r.json()) as { n: string; p: number[][] }[];
    DATA = raw.map((c) => {
      let A = 0, sx = 0, sy = 0;
      const polys = c.p.map((d) => { const n = d.length / 2, xs = new Float32Array(n), ys = new Float32Array(n); let x = 0, y = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let i = 0; i < n; i++) { x += d[i * 2]; y += d[i * 2 + 1]; let lx = x / 10; if (i) { while (lx - xs[i - 1] > 180) lx -= 360; while (lx - xs[i - 1] < -180) lx += 360; } xs[i] = lx; ys[i] = y / 10;   // (a shape across the date line stays whole)
           x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i]); y0 = Math.min(y0, ys[i]); y1 = Math.max(y1, ys[i]); }
        const a = (x1 - x0) * (y1 - y0); A += a; sx += (x0 + x1) / 2 * a; sy += (y0 + y1) / 2 * a; return { n, xs, ys, b: [x0, y0, x1, y1] as [number, number, number, number] }; });
      return { name: c.n, polys, c: [A ? sx / A : 0, A ? sy / A : 0] as [number, number] };
    });
    if (typeof window !== "undefined") window.dispatchEvent(new Event("nooi-font"));   // the player draws again (as when a font arrives)
  })().catch(() => { LOADING = null; });
  return LOADING || Promise.resolve();
}

// ---- places: countries (their map name, Arabic, other names) and cities (lon, lat)
const COUNTRIES: [string, string, string?][] = [
  ["Saudi Arabia", "السعودية", "ksa|saudi|المملكة|المملكة العربية السعودية"], ["United Arab Emirates", "الإمارات", "uae|emirates|الامارات"], ["Qatar", "قطر"], ["Kuwait", "الكويت"], ["Bahrain", "البحرين"], ["Oman", "عمان", "عُمان"],
  ["Yemen", "اليمن"], ["Iraq", "العراق"], ["Syria", "سوريا"], ["Jordan", "الأردن", "الاردن"], ["Lebanon", "لبنان"], ["Palestine", "فلسطين"], ["Egypt", "مصر"], ["Sudan", "السودان"], ["Libya", "ليبيا"],
  ["Tunisia", "تونس"], ["Algeria", "الجزائر"], ["Morocco", "المغرب"], ["Mauritania", "موريتانيا"], ["Somalia", "الصومال"], ["Iran", "إيران", "ايران"], ["Turkey", "تركيا", "türkiye"], ["Israel", "إسرائيل"],
  ["United States of America", "أمريكا", "usa|us|united states|america|الولايات المتحدة|امريكا"], ["Canada", "كندا"], ["Mexico", "المكسيك"], ["Brazil", "البرازيل"], ["Argentina", "الأرجنتين"], ["Chile", "تشيلي"], ["Peru", "بيرو"], ["Colombia", "كولومبيا"],
  ["United Kingdom", "بريطانيا", "uk|britain|england|المملكة المتحدة|انجلترا|إنجلترا"], ["France", "فرنسا"], ["Germany", "ألمانيا", "المانيا"], ["Italy", "إيطاليا", "ايطاليا"], ["Spain", "إسبانيا", "اسبانيا"], ["Portugal", "البرتغال"],
  ["Netherlands", "هولندا"], ["Belgium", "بلجيكا"], ["Switzerland", "سويسرا"], ["Sweden", "السويد"], ["Norway", "النرويج"], ["Finland", "فنلندا"], ["Poland", "بولندا"], ["Ukraine", "أوكرانيا", "اوكرانيا"], ["Russia", "روسيا"], ["Greece", "اليونان"],
  ["China", "الصين"], ["Japan", "اليابان"], ["South Korea", "كوريا الجنوبية", "korea"], ["North Korea", "كوريا الشمالية"], ["India", "الهند"], ["Pakistan", "باكستان"], ["Bangladesh", "بنغلاديش"], ["Afghanistan", "أفغانستان"],
  ["Indonesia", "إندونيسيا", "اندونيسيا"], ["Malaysia", "ماليزيا"], ["Thailand", "تايلاند"], ["Vietnam", "فيتنام"], ["Philippines", "الفلبين"], ["Taiwan", "تايوان"], ["Kazakhstan", "كازاخستان"], ["Mongolia", "منغوليا"],
  ["Australia", "أستراليا", "استراليا"], ["New Zealand", "نيوزيلندا"], ["South Africa", "جنوب أفريقيا", "جنوب افريقيا"], ["Nigeria", "نيجيريا"], ["Kenya", "كينيا"], ["Ethiopia", "إثيوبيا", "اثيوبيا"], ["Dem. Rep. Congo", "الكونغو", "congo|drc"],
  ["Tanzania", "تنزانيا"], ["Ghana", "غانا"], ["Chile", "تشيلي"], ["Greenland", "جرينلاند", "غرينلاند"], ["Antarctica", "أنتاركتيكا", "القارة القطبية"],
];
const CITIES: [string, string, string, number, number, string?][] = [   // en, ar, country, lon, lat, other names
  ["Riyadh", "الرياض", "Saudi Arabia", 46.72, 24.71], ["Jeddah", "جدة", "Saudi Arabia", 39.19, 21.49, "jiddah"], ["Mecca", "مكة", "Saudi Arabia", 39.83, 21.42, "makkah|مكة المكرمة"], ["Medina", "المدينة", "Saudi Arabia", 39.61, 24.47, "madinah|المدينة المنورة"],
  ["Dammam", "الدمام", "Saudi Arabia", 50.1, 26.43], ["NEOM", "نيوم", "Saudi Arabia", 35.3, 28.0], ["AlUla", "العلا", "Saudi Arabia", 37.92, 26.62], ["Abha", "أبها", "Saudi Arabia", 42.5, 18.22],
  ["Dubai", "دبي", "United Arab Emirates", 55.27, 25.2], ["Abu Dhabi", "أبوظبي", "United Arab Emirates", 54.37, 24.45, "ابو ظبي|أبو ظبي"], ["Doha", "الدوحة", "Qatar", 51.53, 25.29], ["Kuwait City", "الكويت العاصمة", "Kuwait", 47.98, 29.37],
  ["Manama", "المنامة", "Bahrain", 50.58, 26.22], ["Muscat", "مسقط", "Oman", 58.4, 23.59], ["Sanaa", "صنعاء", "Yemen", 44.21, 15.37], ["Baghdad", "بغداد", "Iraq", 44.36, 33.31], ["Damascus", "دمشق", "Syria", 36.29, 33.51],
  ["Amman", "عمّان", "Jordan", 35.93, 31.95, "عمان العاصمة"], ["Beirut", "بيروت", "Lebanon", 35.5, 33.89], ["Jerusalem", "القدس", "Palestine", 35.21, 31.77], ["Gaza", "غزة", "Palestine", 34.47, 31.5], ["Cairo", "القاهرة", "Egypt", 31.24, 30.04],
  ["Alexandria", "الإسكندرية", "Egypt", 29.92, 31.2, "الاسكندرية"], ["Suez", "السويس", "Egypt", 32.55, 29.97, "suez canal|قناة السويس"], ["Khartoum", "الخرطوم", "Sudan", 32.53, 15.5], ["Tripoli", "طرابلس", "Libya", 13.19, 32.89],
  ["Tunis", "تونس العاصمة", "Tunisia", 10.18, 36.81], ["Algiers", "الجزائر العاصمة", "Algeria", 3.06, 36.75], ["Casablanca", "الدار البيضاء", "Morocco", -7.59, 33.57], ["Rabat", "الرباط", "Morocco", -6.85, 34.02], ["Marrakesh", "مراكش", "Morocco", -7.99, 31.63],
  ["Tehran", "طهران", "Iran", 51.39, 35.69], ["Istanbul", "إسطنبول", "Turkey", 28.98, 41.01, "اسطنبول"], ["Ankara", "أنقرة", "Turkey", 32.85, 39.93], ["Strait of Hormuz", "مضيق هرمز", "Iran", 56.4, 26.6, "hormuz|هرمز"],
  ["London", "لندن", "United Kingdom", -0.13, 51.51], ["Paris", "باريس", "France", 2.35, 48.86], ["Berlin", "برلين", "Germany", 13.4, 52.52], ["Rome", "روما", "Italy", 12.5, 41.9], ["Madrid", "مدريد", "Spain", -3.7, 40.42],
  ["Lisbon", "لشبونة", "Portugal", -9.14, 38.72], ["Amsterdam", "أمستردام", "Netherlands", 4.9, 52.37], ["Brussels", "بروكسل", "Belgium", 4.35, 50.85], ["Geneva", "جنيف", "Switzerland", 6.14, 46.2], ["Zurich", "زيورخ", "Switzerland", 8.54, 47.38],
  ["Stockholm", "ستوكهولم", "Sweden", 18.07, 59.33], ["Oslo", "أوسلو", "Norway", 10.75, 59.91], ["Warsaw", "وارسو", "Poland", 21.01, 52.23], ["Kyiv", "كييف", "Ukraine", 30.52, 50.45, "kiev"], ["Moscow", "موسكو", "Russia", 37.62, 55.76],
  ["Athens", "أثينا", "Greece", 23.73, 37.98], ["New York", "نيويورك", "United States of America", -74.01, 40.71, "nyc"], ["Washington", "واشنطن", "United States of America", -77.04, 38.91], ["Los Angeles", "لوس أنجلوس", "United States of America", -118.24, 34.05],
  ["San Francisco", "سان فرانسيسكو", "United States of America", -122.42, 37.77, "silicon valley|وادي السيليكون"], ["Chicago", "شيكاغو", "United States of America", -87.63, 41.88], ["Houston", "هيوستن", "United States of America", -95.37, 29.76], ["Miami", "ميامي", "United States of America", -80.19, 25.76],
  ["Toronto", "تورنتو", "Canada", -79.38, 43.65], ["Mexico City", "مكسيكو سيتي", "Mexico", -99.13, 19.43], ["São Paulo", "ساو باولو", "Brazil", -46.63, -23.55, "sao paulo"], ["Rio de Janeiro", "ريو دي جانيرو", "Brazil", -43.17, -22.91, "rio"],
  ["Buenos Aires", "بوينس آيرس", "Argentina", -58.38, -34.6], ["Lima", "ليما", "Peru", -77.04, -12.05], ["Panama Canal", "قناة بنما", "Panama", -79.68, 9.08, "panama"], ["Beijing", "بكين", "China", 116.4, 39.9], ["Shanghai", "شنغهاي", "China", 121.47, 31.23],
  ["Shenzhen", "شنتشن", "China", 114.06, 22.54], ["Hong Kong", "هونغ كونغ", "China", 114.17, 22.32], ["Guangzhou", "قوانغتشو", "China", 113.26, 23.13, "canton"], ["Yiwu", "ييوو", "China", 120.07, 29.31], ["Tokyo", "طوكيو", "Japan", 139.69, 35.69],
  ["Seoul", "سيول", "South Korea", 126.98, 37.57], ["Taipei", "تايبيه", "Taiwan", 121.56, 25.03], ["Delhi", "دلهي", "India", 77.21, 28.61, "new delhi|نيودلهي"], ["Mumbai", "مومباي", "India", 72.88, 19.08], ["Karachi", "كراتشي", "Pakistan", 67.01, 24.86],
  ["Islamabad", "إسلام آباد", "Pakistan", 73.05, 33.68], ["Dhaka", "دكا", "Bangladesh", 90.41, 23.81], ["Singapore", "سنغافورة", "Malaysia", 103.82, 1.35], ["Kuala Lumpur", "كوالالمبور", "Malaysia", 101.69, 3.14], ["Jakarta", "جاكرتا", "Indonesia", 106.85, -6.21],
  ["Bangkok", "بانكوك", "Thailand", 100.5, 13.76], ["Hanoi", "هانوي", "Vietnam", 105.83, 21.03], ["Manila", "مانيلا", "Philippines", 120.98, 14.6], ["Sydney", "سيدني", "Australia", 151.21, -33.87], ["Melbourne", "ملبورن", "Australia", 144.96, -37.81],
  ["Auckland", "أوكلاند", "New Zealand", 174.76, -36.85], ["Johannesburg", "جوهانسبرغ", "South Africa", 28.05, -26.2], ["Cape Town", "كيب تاون", "South Africa", 18.42, -33.92], ["Lagos", "لاغوس", "Nigeria", 3.38, 6.52], ["Nairobi", "نيروبي", "Kenya", 36.82, -1.29],
  ["Addis Ababa", "أديس أبابا", "Ethiopia", 38.74, 9.03], ["Kinshasa", "كينشاسا", "Dem. Rep. Congo", 15.27, -4.44], ["Mogadishu", "مقديشو", "Somalia", 45.32, 2.05], ["Bab el-Mandeb", "باب المندب", "Yemen", 43.33, 12.58, "bab al-mandab"],
];
export interface Place318 { en: string; ar: string; lon: number; lat: number; country: string; kind: "city" | "country" }
const norm = (s: string) => String(s || "").toLowerCase().normalize("NFKD").replace(/[ً-ٰٟ]/g, "").replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
/** a city or a country by any of its names (English or Arabic); null when the map doesn't know it */
export function place318(q: string): Place318 | null {
  const k = norm(q).replace(/^(?:ال)(?=\S{3,})/, ""); if (!k) return null; const eq = (n: string) => { const a = norm(n); return a === k || a.replace(/^ال/, "") === k; };
  for (const [en, ar, country, lon, lat, other] of CITIES) if ([en, ar, ...(other ? other.split("|") : [])].some(eq)) return { en, ar, lon, lat, country, kind: "city" };
  for (const [name, ar, other] of COUNTRIES) if ([name, ar, ...(other ? other.split("|") : [])].some(eq)) { const c = DATA?.find((d) => d.name === name); const big = cOf(name);
    return { en: name === "United States of America" ? "USA" : name, ar, lon: c ? c.c[0] : big[0], lat: c ? c.c[1] : big[1], country: name, kind: "country" }; }
  return null;
}
/** every place named in a sentence, in order (for the agents) */
export function placesIn318(s: string): Place318[] {
  const out: Place318[] = [], text = " " + norm(s) + " ";
  const all: [string, string][] = []; for (const c of CITIES) for (const n of [c[0], c[1], ...(c[5] ? c[5].split("|") : [])]) all.push([n, c[0]]); for (const c of COUNTRIES) for (const n of [c[0], c[1], ...(c[2] ? c[2].split("|") : [])]) all.push([n, c[0]]);
  const hits: [number, string][] = [];
  for (const [n, key] of all.sort((a, b) => b[0].length - a[0].length)) { const a = norm(n); if (a.length < 2) continue; const re = new RegExp("(?<=[\\s]|^)(?:ال|و|من|الى|إلى|ب|ل)?" + a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?=[\\s]|$)", "u");
    const m = re.exec(text); if (m && !hits.some(([i]) => Math.abs(i - m.index) < a.length)) hits.push([m.index, key]); }
  for (const [, key] of hits.sort((a, b) => a[0] - b[0])) { const p = place318(key); if (p && !out.some((o) => o.en === p.en)) out.push(p); }
  return out;
}
// a country's rough middle before the map arrives (only for the few the agents might name first)
function cOf(name: string): [number, number] { const c = CITIES.find((x) => x[2] === name); return c ? [c[3], c[4]] : [0, 20]; }

// ---- drawing
const STYLES: Record<string, { sea: string; land: string; ink: string; hi: string; grid: string; label: string; tag: string }> = {
  paper: { sea: "#efe6d1", land: "#dccba2", ink: "#4a3b28", hi: "#e9b44c", grid: "rgba(74,59,40,.10)", label: "#2b2116", tag: "#fff8e6" },
  dark: { sea: "#0e141b", land: "#1f2a35", ink: "#7d8b99", hi: "#3a5068", grid: "rgba(255,255,255,.05)", label: "#f4f1ea", tag: "#141c24" },
  blue: { sea: "#0c3b66", land: "#11507f", ink: "#9fd0ff", hi: "#1f6aa5", grid: "rgba(159,208,255,.14)", label: "#ffffff", tag: "#0a2e50" },
};
let GRAIN: HTMLCanvasElement | OffscreenCanvas | null = null;
function grain(): CanvasImageSource | null {
  if (GRAIN) return GRAIN as CanvasImageSource; try {
    const c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(128, 128) : Object.assign(document.createElement("canvas"), { width: 128, height: 128 });
    const g = c.getContext("2d") as CanvasRenderingContext2D; const d = g.createImageData(128, 128); let s = 7;
    for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = (s % 255); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 22; }
    g.putImageData(d, 0, 0); GRAIN = c; } catch { GRAIN = null; }
  return GRAIN as CanvasImageSource;
}
const rad = Math.PI / 180;
/** points along the great circle from a to b (lon/lat), t 0..1 */
function arc(a: [number, number], b: [number, number], n: number): [number, number][] {
  const v = (p: [number, number]) => [Math.cos(p[1] * rad) * Math.cos(p[0] * rad), Math.cos(p[1] * rad) * Math.sin(p[0] * rad), Math.sin(p[1] * rad)];
  const A = v(a), B = v(b), d = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]))) || 1e-6; const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, s1 = Math.sin((1 - t) * d) / Math.sin(d), s2 = Math.sin(t * d) / Math.sin(d); const x = s1 * A[0] + s2 * B[0], y = s1 * A[1] + s2 * B[1], z = s1 * A[2] + s2 * B[2];
    let lon = Math.atan2(y, x) / rad; const lat = Math.atan2(z, Math.hypot(x, y)) / rad; if (out.length) { const pl = out[out.length - 1][0]; while (lon - pl > 180) lon -= 360; while (lon - pl < -180) lon += 360; } out.push([lon, lat]); }
  return out;
}
const smooth = (t: number) => t * t * (3 - 2 * t);
/** one frame of the map: camera from `wide` (lon, lat, span°) to `near`; `then` draws the route, the circles and the names */
function drawMap(m: MCtx, view: (t: number) => [number, number, number], marks: (P: (lon: number, lat: number) => [number, number], S: typeof STYLES.paper, k: number) => void, hiCountries: string[]) {
  const x = m.ctx, u = m.u, S = STYLES[String(m.p.style)] || STYLES.paper, k = 1 - outK(m);
  let [cLon, cLat, span] = view(m.t);
  // a hand-held camera: a slow drift that never stops
  cLon += Math.sin(m.t * 0.9) * span * 0.004; cLat += Math.cos(m.t * 0.7) * span * 0.003;
  const kx = Math.cos(Math.max(-70, Math.min(70, cLat)) * rad), ppd = Math.max(m.W, m.H) / span;
  const P = (lon: number, lat: number): [number, number] => [m.W / 2 + (lon - cLon) * kx * ppd, m.H / 2 - (lat - cLat) * ppd];
  x.save(); x.globalAlpha = k; x.fillStyle = S.sea; x.fillRect(0, 0, m.W, m.H);
  // graticule
  x.strokeStyle = S.grid; x.lineWidth = Math.max(1, u * 0.0015); const step = span > 120 ? 30 : span > 40 ? 10 : span > 12 ? 5 : 1;
  x.beginPath(); for (let lo = Math.floor((cLon - span) / step) * step; lo <= cLon + span; lo += step) { const a = P(lo, 85), b = P(lo, -85); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); }
  for (let la = -80; la <= 80; la += step) { const a = P(cLon - span * 1.5, la), b = P(cLon + span * 1.5, la); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); } x.stroke();
  if (!DATA) void mapReady318();
  else {
    const lon0 = cLon - (m.W / 2) / (kx * ppd) - 2, lon1 = cLon + (m.W / 2) / (kx * ppd) + 2, lat0 = cLat - (m.H / 2) / ppd - 2, lat1 = cLat + (m.H / 2) / ppd + 2;
    const borders = ease.easeOut(cl((m.t - 0.15) / 1.2));
    for (const c of DATA) {
      const hi = hiCountries.includes(c.name); x.fillStyle = hi ? S.hi : S.land;
      // (v319) the world repeats across the date line: a view over the Pacific shows Asia on its left and the Americas on its right
      for (const pl of c.polys) for (const o of [-360, 0, 360]) { if (pl.b[2] + o < lon0 || pl.b[0] + o > lon1 || pl.b[3] < lat0 || pl.b[1] > lat1) continue;
        x.beginPath(); for (let i = 0; i < pl.n; i++) { const q = P(pl.xs[i] + o, pl.ys[i]); if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); } x.closePath(); x.fill();
        if (borders > 0) { x.save(); x.globalAlpha = k * borders * (hi ? 1 : 0.75); x.strokeStyle = S.ink; x.lineWidth = Math.max(1, u * (hi ? 0.0035 : 0.002)); x.setLineDash(hi ? [] : [u * 0.008, u * 0.006]); x.stroke(); x.restore(); } }
    }
  }
  marks(P, S, k);
  // paper grain and a soft vignette
  const g = grain(); if (g && m.p.style !== "blue") { x.globalAlpha = k; const pat = x.createPattern(g, "repeat"); if (pat) { x.fillStyle = pat; x.fillRect(0, 0, m.W, m.H); } }
  const vg = x.createRadialGradient(m.W / 2, m.H / 2, u * 0.3, m.W / 2, m.H / 2, Math.hypot(m.W, m.H) * 0.62); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(30,18,5,.32)"); x.globalAlpha = k; x.fillStyle = vg; x.fillRect(0, 0, m.W, m.H);
  x.restore();
}
/** a name on a paper tag, its highlight sweeping in behind it */
function tag(m: MCtx, s: string, X: number, Y: number, S: typeof STYLES.paper, accent: string, d: number) {
  if (!s || d <= 0) return; const x = m.ctx, u = m.u, px = u * 0.045, w = measure(m, s, px, 800) + u * 0.04, h = px * 1.5, rtl = AR.test(s);
  const bx = Math.max(u * 0.02, Math.min(m.W - w - u * 0.02, X - w / 2)), by = Y - h - u * 0.035; x.save(); x.globalAlpha *= cl(d * 3);
  x.fillStyle = S.tag; x.shadowColor = "rgba(0,0,0,.25)"; x.shadowBlur = u * 0.012; x.shadowOffsetY = u * 0.004; x.fillRect(bx, by, w, h); x.shadowColor = "transparent";
  const hw = (w - u * 0.016) * ease.easeOut(cl((d - 0.15) * 2.2)); x.globalAlpha *= 0.85; x.fillStyle = accent; x.fillRect(rtl ? bx + w - u * 0.008 - hw : bx + u * 0.008, by + h * 0.52, hw, h * 0.34); x.globalAlpha /= 0.85;
  text(m, s, bx + w / 2, by + h / 2, { px, weight: 800, color: S.label, align: "center" }); x.restore();
}
function ring(m: MCtx, X: number, Y: number, r: number, color: string, d: number) {
  if (d <= 0) return; const x = m.ctx, pts: [number, number][] = []; for (let i = 0; i <= 64; i++) { const a = -1.2 + (i / 56) * Math.PI * 2, w = 1 + 0.07 * Math.sin(i * 0.7 + 1.3); pts.push([X + Math.cos(a) * r * 1.25 * w, Y + Math.sin(a) * r * w]); }
  const n = Math.max(2, Math.round(pts.length * ease.easeOut(cl(d)))); x.save(); x.strokeStyle = color; x.lineWidth = m.u * 0.008; x.lineCap = "round"; x.beginPath(); pts.slice(0, n).forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); x.restore();
}
/** a map over a short clip plays its whole story in that time */
const fit318 = (m: MCtx, full: number): MCtx => (m.dur > 0 && m.dur < full ? { ...m, t: m.t * full / m.dur, dur: full } : m);
const STYLE_F = () => T("style", "select", "Map look", "شكل الخريطة", "paper", { options: [["paper", "Paper map", "خريطة ورقية"], ["dark", "Dark", "داكن"], ["blue", "Blueprint", "مخطط أزرق"]] });
const nameOf = (s: unknown, p: Place318 | null) => String(s || "") || (p ? p.en : "");

export const MAPS318: Template[] = [
  { id: "mp-route", en: "Map · route between places", ar: "خريطة · مسار بين مكانين", group: "maps", dur: 6, fields: [T("from", "text", "From", "من", ["Shanghai", "شنغهاي"]), T("to", "text", "To", "إلى", ["Riyadh", "الرياض"]), T("note", "text", "Note", "ملاحظة", ["", ""]), STYLE_F(), BG({ def: "#d7261e" })], draw(m0) {
    const m = fit318(m0, 6), A = place318(m.p.from) || { en: "?", ar: "", lon: 0, lat: 20, country: "", kind: "city" as const }, B = place318(m.p.to) || { en: "?", ar: "", lon: 40, lat: 25, country: "", kind: "city" as const };
    const path = arc([A.lon, A.lat], [B.lon, B.lat], 96), lons = path.map((p) => p[0]), lats = path.map((p) => p[1]);
    const cx = (Math.min(...lons) + Math.max(...lons)) / 2, cy = (Math.min(...lats) + Math.max(...lats)) / 2;
    // (v319) the camera ends with the whole route in the frame, in a tall frame too: the span that fits its width and its height, with room for the names
    const kx0 = Math.cos(Math.max(-70, Math.min(70, cy)) * rad), L = Math.max(m.W, m.H), dLon = Math.max(...lons) - Math.min(...lons), dLat = Math.max(...lats) - Math.min(...lats);
    const near = Math.max(8, (dLon * kx0 * L) / (m.W * 0.72), (dLat * L) / (m.H * 0.55));
    const view = (t: number): [number, number, number] => { const a = smooth(cl(t / 1.4)), z = near * (0.92 - 0.06 * cl((t - 1.4) / (m.dur - 1.4))); return [cx, cy, Math.exp(Math.log(Math.min(360, Math.max(near * 1.05, near * 3.2))) * (1 - a) + Math.log(z) * a)]; };
    drawMap(m, view, (P, S, k) => {
      const x = m.ctx, u = m.u, grow = ease.easeInOut(cl((m.t - 1.1) / 1.9)), n = Math.max(1, Math.round(grow * (path.length - 1)));
      const pa = P(path[0][0], path[0][1]), pb = P(path[path.length - 1][0], path[path.length - 1][1]);   // (v319) the route's own ends (past the date line too)
      x.save(); x.globalAlpha = k; x.fillStyle = m.p.accent; for (const p of [pa]) { x.beginPath(); x.arc(p[0], p[1], u * 0.011, 0, 7); x.fill(); }
      if (m.t > 1.1) { x.strokeStyle = m.p.accent; x.lineWidth = u * 0.0075; x.lineCap = "round"; x.setLineDash([u * 0.022, u * 0.014]); x.lineDashOffset = -m.t * u * 0.04; x.beginPath();
        for (let i = 0; i <= n; i++) { const q = P(path[i][0], path[i][1]); if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); } x.stroke(); x.setLineDash([]);
        const tip = P(path[n][0], path[n][1]); x.beginPath(); x.arc(tip[0], tip[1], u * 0.014, 0, 7); x.fillStyle = "#fff"; x.fill(); x.lineWidth = u * 0.005; x.stroke(); }
      if (grow >= 1) { x.fillStyle = m.p.accent; x.beginPath(); x.arc(pb[0], pb[1], u * 0.011, 0, 7); x.fill(); }
      ring(m, pb[0], pb[1], u * 0.05, m.p.accent, (m.t - 3.0) / 0.7);
      tag(m, nameOf(m.p.from, A), pa[0], pa[1], S, "#ffe14d", (m.t - 0.9) / 0.6); tag(m, nameOf(m.p.to, B), pb[0], pb[1], S, "#ffe14d", (m.t - 3.0) / 0.6);
      if (m.p.note) { x.globalAlpha = k * cl((m.t - 3.4) / 0.5); text(m, String(m.p.note), m.W / 2, m.H * 0.88, { px: u * 0.05, weight: 800, color: S.label, align: "center", maxW: m.W * 0.86 }); }
      x.restore();
    }, [A.country, B.country].filter((c, i, a) => c && a.indexOf(c) === i && (A.kind === "country" || B.kind === "country" || true)));
  } },
  { id: "mp-place", en: "Map · zoom to a place", ar: "خريطة · تقريب إلى مكان", group: "maps", dur: 5, fields: [T("place", "text", "Place", "المكان", ["Riyadh", "الرياض"]), T("title", "text", "Title", "العنوان", ["", ""]), STYLE_F(), BG({ def: "#d7261e" })], draw(m0) {
    const m = fit318(m0, 5), A = place318(m.p.place) || { en: String(m.p.place || "?"), ar: "", lon: 45, lat: 25, country: "", kind: "city" as const };
    const near = A.kind === "country" ? 28 : 9;
    const view = (t: number): [number, number, number] => { const a = smooth(cl(t / 2.0)); return [A.lon, A.lat, Math.exp(Math.log(150) * (1 - a) + Math.log(near * (0.95 - 0.05 * cl((t - 2) / 3))) * a)]; };
    drawMap(m, view, (P, S, k) => {
      const x = m.ctx, u = m.u, pa = P(A.lon, A.lat); x.save(); x.globalAlpha = k;
      if (A.kind === "city") { x.fillStyle = m.p.accent; x.beginPath(); x.arc(pa[0], pa[1], u * 0.012, 0, 7); x.fill(); }
      ring(m, pa[0], pa[1], u * (A.kind === "country" ? 0.16 : 0.05), m.p.accent, (m.t - 2.0) / 0.7);
      tag(m, nameOf(m.p.place, A), pa[0], pa[1] - (A.kind === "country" ? u * 0.12 : 0), S, "#ffe14d", (m.t - 2.2) / 0.6);
      if (m.p.title) tag(m, String(m.p.title), m.W / 2, m.H * 0.16, S, m.p.accent, (m.t - 0.3) / 0.6);
      x.restore();
    }, [A.country]);
  } },
];
