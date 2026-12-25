// (v372) Product shots in 3D: nooi's watch — or the visitor's own 3D file — filmed like a product film (scene3d/shots.ts draws
// them, on the visitor's graphics chip), and a scene written by hand. The tiles play a strip of ten frames made by the shots themselves.
import { T, type Template } from "./kit";

const none = () => undefined;
const F = (o: { bg?: string; paper?: boolean; colors?: boolean } = {}) => [
  T("file", "glb", "Your product (3D file .glb)", "منتجك (ملف ثلاثي الأبعاد glb)", ""),
  ...(o.colors ? [T("colors", "text", "Colours, one after another", "الألوان بالتتابع", "#8fb9d6, #0f5b3a, #7a1830, #101216")] : [T("color", "color", "Dial colour", "لون الميناء", "#8fb9d6"), T("stone", "color", "Stones", "الأحجار", "#a9d6f0")]),
  T("metal", "select", "Metal", "المعدن", "steel", { options: [["steel", "Steel", "فولاذ"], ["gold", "Gold", "ذهب"], ["rose", "Rose gold", "ذهب وردي"], ["black", "Black", "أسود"], ["twotone", "Steel and gold", "فولاذ وذهب"]] }),
  T("strap", "select", "Strap", "السوار", "bracelet", { options: [["bracelet", "Bracelet", "سوار معدني"], ["leather", "Leather", "جلد"], ["none", "None", "بدون"]] }),
  T("numerals", "select", "Numerals", "الأرقام", "ar", { options: [["ar", "Arabic ١٢٣", "عربية ١٢٣"], ["en", "123", "123"], ["none", "None", "بدون"]] }),
  T("brand", "text", "Name on the dial", "الاسم على الميناء", "NOOI"), T("line", "text", "Small line on the dial", "السطر الصغير", "صُنعت باليد"),
  T(o.paper ? "paper" : "bg", "color", o.paper ? "Paper" : "Background", o.paper ? "الورق" : "الخلفية", o.bg || "#050608"),
];
export const SCENE_EXAMPLE = `// Build the scene once, then return how each moment is shot.
// K: nooi's 3D kit (shapes, materials, stones, the watch, camera, light) · T: three.js · M: nooi Motion
K.env("dark"); K.size(1.6);
const bottle = K.mesh(K.lathe([[0.001,-1.1],[0.62,-1.1],[0.7,-1.02],[0.7,0.45],[0.55,0.7],[0.24,0.8],[0.24,1.0],[0.001,1.0]], 128), new T.MeshPhysicalMaterial({ color: "#1b2a4a", roughness: 0.05, clearcoat: 1 }));
const cap = K.mesh(K.lathe([[0.001,1.0],[0.34,1.0],[0.36,1.03],[0.36,1.5],[0.33,1.54],[0.001,1.54]], 96), K.gold());
const ring = K.mesh(K.ring(0.66, 0.74, -0.35, -0.25, 0.02), K.gold());
K.add(bottle, cap, ring);
return (m) => {
  const a = -0.6 + m.k * 1.2;
  K.cam([Math.sin(a) * 6, 1.2, Math.cos(a) * 6], [0, 0.15, 0], 60);
  return { look: "wire", to: "real", mix: M.interpolate(m.t, [0.8, 2.4], [0, 1]), wipe: "y", bg: ["#20242c", "#040507"], bgShape: "radial", spin: m.t * 18, bloom: 0.5 };
};`;
export const SHOTS372: Template[] = [
  { id: "p3-sketch", en: "Sketch becomes real", ar: "من الرسم إلى الحقيقة", group: "product3d", dur: 6, fields: F({ paper: true, bg: "#f3f0ea" }), draw: none },
  { id: "p3-wire", en: "Wireframe to metal", ar: "من الأسلاك إلى المعدن", group: "product3d", dur: 5, fields: F(), draw: none },
  { id: "p3-explode", en: "Taken apart", ar: "تفكيك القطع", group: "product3d", dur: 6, fields: F(), draw: none },
  { id: "p3-gem", en: "The stones, up close", ar: "الأحجار عن قرب", group: "product3d", dur: 5, fields: F(), draw: none },
  { id: "p3-move", en: "The movement running", ar: "الحركة الداخلية تعمل", group: "product3d", dur: 5, fields: F(), draw: none },
  { id: "p3-turn", en: "Turn in the studio", ar: "دوران في الاستوديو", group: "product3d", dur: 6, fields: F({ bg: "#24272d" }), draw: none },
  { id: "p3-colors", en: "Its colours", ar: "ألوان المنتج", group: "product3d", dur: 5, fields: F({ colors: true, bg: "#1d1f24" }), draw: none },
  { id: "scene3d", en: "3D scene (code)", ar: "مشهد ثلاثي الأبعاد (كود)", group: "code", dur: 5, fields: [T("code", "code", "Code", "الكود", SCENE_EXAMPLE)], draw: none },
];
