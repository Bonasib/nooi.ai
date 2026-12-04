import type { ExportSettings } from "./schema";

// (v333) 4:3, 3:2 and 21:9 too: a 3:2 project (photos, many reference ads) was exported as 16:9 with black bars at the sides
export type Aspect = "9:16" | "1:1" | "4:5" | "16:9" | "4:3" | "3:2" | "21:9";
export const ASPECTS: Aspect[] = ["9:16", "1:1", "4:5", "16:9", "4:3", "3:2", "21:9"];
export const RESOLUTIONS = { "720p": 720, "1080p": 1080, "4k": 2160 } as const;

// the frame size for an aspect at a resolution (the short side is the resolution; even numbers for the encoders)
export function frameSize(aspect: Aspect, res: keyof typeof RESOLUTIONS): { w: number; h: number } {
  const s = RESOLUTIONS[res]; const [a, b] = aspect.split(":").map(Number);
  const even = (n: number) => Math.round(n / 2) * 2;
  return a >= b ? { w: even((s * a) / b), h: s } : { w: s, h: even((s * b) / a) };
}
export function aspectOf(w: number, h: number): Aspect {
  const r = w / h; let best: Aspect = "16:9", bd = 9;
  for (const a of ASPECTS) { const [x, y] = a.split(":").map(Number); const d = Math.abs(x / y - r); if (d < bd) { bd = d; best = a; } }
  return best;
}

export interface Preset { id: string; name: string; nameAr: string; aspect: Aspect; res: keyof typeof RESOLUTIONS; fps: number; maxSec?: number; format: ExportSettings["format"]; bitrate: number }
export const PRESETS: Preset[] = [
  { id: "tiktok", name: "TikTok", nameAr: "تيك توك", aspect: "9:16", res: "1080p", fps: 30, maxSec: 600, format: "mp4", bitrate: 8e6 },
  { id: "reels", name: "Instagram Reels", nameAr: "ريلز إنستغرام", aspect: "9:16", res: "1080p", fps: 30, maxSec: 180, format: "mp4", bitrate: 8e6 },
  { id: "igfeed", name: "Instagram Feed 4:5", nameAr: "منشور إنستغرام 4:5", aspect: "4:5", res: "1080p", fps: 30, format: "mp4", bitrate: 8e6 },
  { id: "igsquare", name: "Instagram 1:1", nameAr: "إنستغرام 1:1", aspect: "1:1", res: "1080p", fps: 30, format: "mp4", bitrate: 8e6 },
  { id: "youtube", name: "YouTube", nameAr: "يوتيوب", aspect: "16:9", res: "1080p", fps: 30, format: "mp4", bitrate: 12e6 },
  { id: "youtube4k", name: "YouTube 4K", nameAr: "يوتيوب 4K", aspect: "16:9", res: "4k", fps: 30, format: "mp4", bitrate: 40e6 },
  { id: "shorts", name: "YouTube Shorts", nameAr: "شورتس يوتيوب", aspect: "9:16", res: "1080p", fps: 30, maxSec: 180, format: "mp4", bitrate: 8e6 },
  { id: "snapchat", name: "Snapchat", nameAr: "سناب شات", aspect: "9:16", res: "1080p", fps: 30, maxSec: 60, format: "mp4", bitrate: 6e6 },
  { id: "x", name: "X", nameAr: "إكس", aspect: "16:9", res: "720p", fps: 30, maxSec: 140, format: "mp4", bitrate: 5e6 },
  { id: "xsquare", name: "X 1:1", nameAr: "إكس 1:1", aspect: "1:1", res: "720p", fps: 30, maxSec: 140, format: "mp4", bitrate: 5e6 },
];
export const presetById = (id: string) => PRESETS.find((p) => p.id === id) || PRESETS[4];

// (v355) cinema delivery: codecs, frames and rates the post houses and festivals ask for
export interface CineCodec { id: string; en: string; ar: string; format: "mp4" | "mov"; ext: string; where: "device" | "ffmpeg" | "both"; dEn: string; dAr: string }
export const CINE_CODECS: CineCodec[] = [
  { id: "prores422hq", en: "Apple ProRes 422 HQ", ar: "Apple ProRes 422 HQ", format: "mov", ext: "mov", where: "ffmpeg", dEn: "The master for editing and colour — 10-bit, near lossless", dAr: "النسخة الأم للمونتاج والتلوين — 10 بت شبه بلا فقد" },
  { id: "prores4444", en: "Apple ProRes 4444", ar: "Apple ProRes 4444", format: "mov", ext: "mov", where: "ffmpeg", dEn: "Highest ProRes — VFX, graphics, finishing", dAr: "أعلى ProRes — للمؤثرات والجرافيك والتشطيب" },
  { id: "prores422lt", en: "Apple ProRes 422 LT", ar: "Apple ProRes 422 LT", format: "mov", ext: "mov", where: "ffmpeg", dEn: "Lighter ProRes for offline edits and review", dAr: "ProRes أخف للمراجعة والمونتاج الأولي" },
  { id: "dnxhrhq", en: "Avid DNxHR HQ", ar: "Avid DNxHR HQ", format: "mov", ext: "mov", where: "ffmpeg", dEn: "Avid / Resolve masters, Windows-friendly", dAr: "نسخ أم لأفيد ودافنشي، مناسبة لويندوز" },
  { id: "dnxhr444", en: "Avid DNxHR 444", ar: "Avid DNxHR 444", format: "mov", ext: "mov", where: "ffmpeg", dEn: "10-bit 4:4:4 for finishing", dAr: "10 بت 4:4:4 للتشطيب" },
  { id: "hevc10", en: "H.265 / HEVC 10-bit", ar: "H.265 / HEVC 10 بت", format: "mp4", ext: "mp4", where: "ffmpeg", dEn: "Small 10-bit files — HDR-ready delivery", dAr: "ملفات صغيرة 10 بت — جاهزة لـ HDR" },
  { id: "hevc", en: "H.265 / HEVC", ar: "H.265 / HEVC", format: "mp4", ext: "mp4", where: "both", dEn: "Half the size of H.264 at the same look", dAr: "نصف حجم H.264 بالجودة نفسها" },
  { id: "png", en: "PNG image sequence", ar: "تسلسل صور PNG", format: "mov", ext: "zip", where: "device", dEn: "Every frame as a lossless picture (+ the sound as WAV) in a .zip", dAr: "كل إطار صورة بلا فقد (+ الصوت WAV) في ملف zip" },
];
export const CINE_SIZES: { id: string; en: string; ar: string; w: number; h: number }[] = [
  { id: "dci2k", en: "DCI 2K", ar: "DCI 2K", w: 2048, h: 1080 }, { id: "flat2k", en: "Flat 2K (1.85)", ar: "فلات 2K (1.85)", w: 1998, h: 1080 }, { id: "scope2k", en: "Scope 2K (2.39)", ar: "سكوب 2K (2.39)", w: 2048, h: 858 },
  { id: "uhd", en: "UHD 4K", ar: "UHD 4K", w: 3840, h: 2160 }, { id: "dci4k", en: "DCI 4K", ar: "DCI 4K", w: 4096, h: 2160 }, { id: "flat4k", en: "Flat 4K (1.85)", ar: "فلات 4K (1.85)", w: 3996, h: 2160 }, { id: "scope4k", en: "Scope 4K (2.39)", ar: "سكوب 4K (2.39)", w: 4096, h: 1716 },
];
export const CINE_FPS = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60];
/** (v355) the frame an export makes: a cinema frame when one is chosen, else the project's shape at the resolution */
export function exportFrame(p: { width: number; height: number }, o: { res: keyof typeof RESOLUTIONS; size?: [number, number] | null }): { w: number; h: number } {
  if (o.size && o.size[0] >= 16 && o.size[1] >= 16) return { w: Math.round(o.size[0] / 2) * 2, h: Math.round(o.size[1] / 2) * 2 };
  return frameSize(aspectOf(p.width, p.height), o.res);
}
