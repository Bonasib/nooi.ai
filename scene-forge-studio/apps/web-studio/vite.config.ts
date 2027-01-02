import react from "@vitejs/plugin-react"; import { defineConfig } from "vite";
const api = process.env.FORGE_API || "http://127.0.0.1:8795";
// FORGE_BASE=/forge/ VITE_FORGE_API=/forge-api: the build that nooi.ai serves (public/forge)
/** The page's look is asked for before its scripts: behind them, on a slow connection, the first page waited for the whole studio. */
const lookFirst = { name: "look-first", enforce: "post" as const, transformIndexHtml: { order: "post" as const, handler: (html: string) => { const css = html.match(/<link rel="stylesheet"[^>]*>\s*/g) ?? []; return css.reduce((h, c) => h.replace(c, ""), html).replace(/<script type="module"/, () => css.join("") + '<script type="module"'); } } };
export default defineConfig({ base: process.env.FORGE_BASE || "/", plugins: [react(), lookFirst], build: { target: "es2022", chunkSizeWarningLimit: 1500, rollupOptions: { output: { manualChunks: (id: string) => (id.includes("/three/") ? "three" : undefined) } } }, server: { proxy: { "/v1": { target: api, ws: true }, "/health": api } }, test: { testTimeout: 60_000 } } as never);
