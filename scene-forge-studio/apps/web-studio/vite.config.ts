import react from "@vitejs/plugin-react"; import { defineConfig } from "vite";
const api = process.env.FORGE_API || "http://127.0.0.1:8795";
// FORGE_BASE=/forge/ VITE_FORGE_API=/forge-api: the build that nooi.ai serves (public/forge)
export default defineConfig({ base: process.env.FORGE_BASE || "/", plugins: [react()], build: { target: "es2022", chunkSizeWarningLimit: 1500, rollupOptions: { output: { manualChunks: (id: string) => (id.includes("/three/") ? "three" : undefined) } } }, server: { proxy: { "/v1": { target: api, ws: true }, "/health": api } }, test: { testTimeout: 60_000 } } as never);
