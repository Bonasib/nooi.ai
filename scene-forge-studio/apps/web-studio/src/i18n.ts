import { useSyncExternalStore } from "react";
/** Inside nooi.ai: the language chosen there. */ const site = () => { try { return import.meta.env.VITE_FORGE_API ? ((JSON.parse(localStorage.getItem("nooi.lang359") || "null") as { l?: string } | null)?.l ?? null) : null; } catch { return null; } };
export type Lang = "ar" | "en"; let lang: Lang = ((): Lang => { const u = new URLSearchParams(location.search).get("lang"), s = u ?? localStorage.getItem("forge.lang") ?? site() ?? navigator.language; return s.startsWith("ar") ? "ar" : "en"; })(); const subs = new Set<() => void>();
export const setLang = (l: Lang) => { lang = l; localStorage.setItem("forge.lang", l); show(); subs.forEach((f) => f()); }, getLang = () => lang; const show = () => { document.documentElement.lang = lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr"; }; show();
export const useLang = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => lang);
/** Every word on screen in both languages, side by side. */
export const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
