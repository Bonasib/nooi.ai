import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

// web (default): built into the site's public/studio (served by the nooi.ai server at /studio/ — no build step on the server)
// desktop / mobile: built into the app's own folder with relative paths; the server is VITE_SITE (https://nooi.ai by default)
export default defineConfig(({ mode }) => {
  let fontsTo = "";
  const app = mode === "desktop" || mode === "mobile";
  const out = mode === "desktop" ? "../desktop/dist" : mode === "mobile" ? "../mobile/dist" : "../../../public/studio";
  if (app && !process.env.VITE_SITE) process.env.VITE_SITE = "https://nooi.ai";
  return {
    base: app ? "./" : "/studio/",
    plugins: [react(), ...(app ? [{   // (v388) the apps carry the site's own type with them: there it comes from the site's /fonts/
      name: "app-fonts", configResolved(c: { root: string; build: { outDir: string } }) { fontsTo = path.resolve(c.root, c.build.outDir); },
      transformIndexHtml: { order: "post" as const, handler: (h: string) => h.replaceAll('href="/fonts/', 'href="./fonts/') },
      closeBundle() { cpSync(fileURLToPath(new URL("../../../public/fonts", import.meta.url)), (fontsTo = path.join(fontsTo, "fonts")), { recursive: true }); const f = path.join(fontsTo, "nooi.css"); writeFileSync(f, readFileSync(f, "utf8").replaceAll("url(/fonts/", "url(")); } }] : [])],
    build: { outDir: fileURLToPath(new URL(out, import.meta.url)), emptyOutDir: true, target: "es2022", sourcemap: false, chunkSizeWarningLimit: 1500,
      // (v380) Edit Room (/edit-room, the editor's Light mode) is a page of its own; render.html is the same engine for the render service's own browser (render-entry.ts); the apps carry the full editor only
      ...(app ? {} : { rollupOptions: { input: { index: fileURLToPath(new URL("index.html", import.meta.url)), room: fileURLToPath(new URL("room.html", import.meta.url)),
        render: fileURLToPath(new URL("render.html", import.meta.url)) } } }) },
    server: { port: 5199, proxy: { "/v1": "http://localhost:8080", "/media": "http://localhost:8080", "/render-api": { target: "http://localhost:8080", ws: true } } },
  };
});
