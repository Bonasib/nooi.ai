// v328: voices that sound like a native speaker of an Arabic dialect. The voice engines' library voices are general (MiniMax's
// Arabic voices speak with a Modern Standard / news accent, the English voices with a foreign one), so even a script written in
// Najdi words came out sounding read, not spoken. Each voice here is designed once from a description with MiniMax Voice Design
// (a native Riyadh man speaking everyday Najdi…), spoken once right away so MiniMax keeps it, and then used like any other voice:
// picked in the editor's voice-over, or by itself when a dialect is chosen and no voice was. Designed on the owner's MiniMax
// balance once for everyone; a voice MiniMax no longer has is designed again on its next use.
import { mmOn183, mmState183, mmDesign328 } from "../providers/minimax183.js";
import path from "path";
import { save } from "./store.js";

const NAJDI = "everyday Saudi Najdi Arabic as spoken in Riyadh, with a genuine Najdi accent, rhythm and intonation";
const NOT = "Not Modern Standard Arabic, not a news anchor or a narrator reading, not Egyptian, not Levantine. Close microphone, natural breathing, relaxed pace, small natural pauses.";
// key → [name EN, name AR, gender, age, dialect, description, a line it says in its dialect]
export const D328 = {
  najdi_m: ["Fahad", "فهد", "male", "middle", "najdi", `A native Saudi man in his thirties from Riyadh. He speaks ${NAJDI} — warm, confident and conversational, like talking to friends in a social video. ${NOT}`, "هلا والله، وش أخباركم؟ اليوم بسولف معكم عن شي مره حلو، خلونا نبدأ على طول."],
  najdi_my: ["Saad", "سعد", "male", "young", "najdi", `A young Saudi man in his early twenties from Riyadh, energetic and friendly, a content creator. He speaks ${NAJDI}, casual and lively. ${NOT}`, "يا جماعة الخير، ترى هالمكان يجنن! تعالوا أوريكم وش فيه، والله ما راح تندمون."],
  najdi_f: ["Noura", "نورة", "female", "middle", "najdi", `A native Saudi woman in her thirties from Riyadh. She speaks ${NAJDI} — warm, natural and confident, like a friendly host. ${NOT}`, "أهلين فيكم، اليوم بعطيكم نصايح بسيطة بس تفرق مره، خلكم معي للأخير."],
  najdi_fy: ["Reem", "ريم", "female", "young", "najdi", `A young Saudi woman in her early twenties from Riyadh, cheerful and expressive, a lifestyle creator. She speaks ${NAJDI}, light and playful. ${NOT}`, "هلا هلا! شفتوا وش لقيت اليوم؟ صراحة انبسطت مره، لازم تجربونه."],
  hijazi_m: ["Hassan", "حسن", "male", "middle", "hijazi", "A native Saudi man in his thirties from Jeddah. He speaks everyday Hijazi Arabic with a genuine Jeddawi accent and easy, friendly rhythm. Not Modern Standard Arabic, not Egyptian, not Najdi. Close microphone, natural pauses.", "أهلاً يا جماعة، إيش أخباركم؟ دحين حنوريكم حاجة مرة حلوة، تعالوا معانا."],
  hijazi_f: ["Lama", "لمى", "female", "middle", "hijazi", "A native Saudi woman in her thirties from Jeddah. She speaks everyday Hijazi Arabic with a genuine Jeddawi accent, warm and easy-going. Not Modern Standard Arabic, not Egyptian, not Najdi. Close microphone, natural pauses.", "هلا والله، كيفكم؟ اليوم حنتكلم عن حاجة كدا تفرق معاكم كتير."],
  gulf_m: ["Khalid", "خالد", "male", "middle", "gulf", "A native Emirati-Kuwaiti Gulf man in his thirties. He speaks everyday Gulf (Khaleeji) Arabic with a genuine Gulf accent, calm and friendly. Not Modern Standard Arabic, not Egyptian, not Levantine. Close microphone, natural pauses.", "شلونكم؟ اليوم بنسولف عن شي وايد حلو، خلكم ويانا."],
  gulf_f: ["Maryam", "مريم", "female", "middle", "gulf", "A native Gulf (Khaleeji) woman in her thirties. She speaks everyday Gulf Arabic with a genuine accent, warm and elegant. Not Modern Standard Arabic, not Egyptian, not Levantine. Close microphone, natural pauses.", "هلا والله فيكم، اليوم عندي لكم سالفة وايد حلوة."],
  egy_m: ["Karim", "كريم", "male", "middle", "egy", "A native Egyptian man in his thirties from Cairo. He speaks everyday Egyptian Arabic with a genuine Cairene accent, friendly and expressive. Not Modern Standard Arabic. Close microphone, natural pauses.", "إزيكم يا جماعة؟ النهارده هوريكم حاجة حلوة أوي، خليكوا معايا."],
  egy_f: ["Mona", "منى", "female", "middle", "egy", "A native Egyptian woman in her thirties from Cairo. She speaks everyday Egyptian Arabic with a genuine Cairene accent, warm and lively. Not Modern Standard Arabic. Close microphone, natural pauses.", "أهلاً بيكم، النهارده عندي ليكم حاجة هتعجبكم أوي."],
  lev_m: ["Tarek", "طارق", "male", "middle", "lev", "A native Levantine man in his thirties from Amman or Beirut. He speaks everyday Levantine Arabic with a genuine accent, relaxed and friendly. Not Modern Standard Arabic, not Egyptian, not Gulf. Close microphone, natural pauses.", "أهلين فيكن، اليوم رح فرجيكن شي كتير حلو، خليكن معي."],
  lev_f: ["Lina", "لينا", "female", "middle", "lev", "A native Levantine woman in her thirties from Beirut. She speaks everyday Levantine Arabic with a genuine accent, warm and bright. Not Modern Standard Arabic, not Egyptian, not Gulf. Close microphone, natural pauses.", "مرحبا يا حلوين، اليوم عندي إلكن شي بيجنن."],
};
export const dialectVoicesOn328 = () => mmOn183("voice");
const st = () => { const m = mmState183(); return (m.d328 = m.d328 || {}); };
export const view328 = (dialect) => Object.entries(D328).filter(([, v]) => !dialect || v[4] === dialect)
  .map(([k, v]) => ({ id: "dz:" + k, name: v[0], nameAr: v[1], gender: v[2], age: v[3], dialect: v[4], sample: st()[k]?.sample || null }));
const BUSY = new Map();
// the key's MiniMax voice id, designed (and spoken once, so MiniMax keeps it) when it isn't yet; again = design it anew
export async function designed328(key, again = false) {
  const v = D328[key]; if (!v) throw Object.assign(new Error("Unknown voice"), { code: 404 });
  if (!dialectVoicesOn328()) throw Object.assign(new Error("Dialect voices need MiniMax voices on (Admin → AI providers → MiniMax)"), { code: 501 });
  const have = st()[key]; if (have && have.id && !again) return have;
  if (BUSY.has(key)) return BUSY.get(key);
  const p = (async () => {
    const d = await mmDesign328(v[5], v[6]);
    st()[key] = { id: d.id, sample: d.sample, at: Date.now() }; save();
    try { const { speak } = await import("./voice.js"); const r = await speak(v[6], { lang: "ar", voice: { id: d.id, name: v[0], gender: v[2], mm: true }, emotion: "warm" });   // spoken once — MiniMax keeps a designed voice that was used
      if (r && r.file && !r.temp) { st()[key].sample = "/media/" + path.basename(r.file); save(); } } catch {}
    return st()[key];
  })().finally(() => BUSY.delete(key));
  BUSY.set(key, p); return p;
}
// a speaker → the dialect voice to use when none was picked (one per speaker: the first man Fahad, the second Saad…)
export function autoKey328(dialect, gender, n = 0) {
  const keys = Object.keys(D328).filter((k) => D328[k][4] === dialect && (gender === "female" ? D328[k][2] === "female" : gender === "male" ? D328[k][2] === "male" : true));
  return keys.length ? keys[n % keys.length] : null;
}
export const voiceOf328 = async (key) => { const v = D328[key], d = await designed328(key); return { id: d.id, name: v[0], gender: v[2], mm: true, d328: key }; };
// (v328) words a model sometimes takes from a neighbouring dialect — put back into the dialect asked for (a safety net after the rewrite)
const FIX = {
  najdi: [["بنحكي", "بنتكلم"], ["نحكي", "نتكلم"], ["يحكي", "يتكلم"], ["كتير", "مره"], ["هلق", "الحين"], ["هلأ", "الحين"], ["دلوقتي", "الحين"], ["دحين", "الحين"], ["منيح", "زين"], ["كويس", "زين"], ["هيك", "كذا"], ["كده", "كذا"], ["كدا", "كذا"], ["بدّي", "أبي"], ["بدي", "أبي"], ["عايز", "أبي"], ["عاوز", "أبي"], ["ازاي", "كيف"], ["إزاي", "كيف"], ["إيش", "وش"], ["ايش", "وش"], ["شو", "وش"], ["أوي", "مره"], ["اوي", "مره"]],
  gulf: [["كتير", "وايد"], ["هلق", "الحين"], ["دلوقتي", "الحين"], ["منيح", "زين"], ["كويس", "زين"], ["هيك", "جذي"], ["كده", "جذي"], ["بدي", "أبي"], ["عايز", "أبي"], ["ازاي", "شلون"], ["شو", "شنو"]],
};
export function dialectFix328(text, dialect) {
  const list = FIX[dialect]; if (!list) return text; let t = String(text || "");
  for (const [a, b] of list) t = t.replace(new RegExp("(^|[\\s،,.!؟?«\"(])(و|ف)?" + a + "(?=$|[\\s،,.!؟?»\")…])", "g"), (_, p, w) => p + (w || "") + b);
  return t;
}
