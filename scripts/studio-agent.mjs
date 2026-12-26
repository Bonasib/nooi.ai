// (v371) What nooi's server needs so that AI agents can build in nooi Studio: the editor's own rules (studio/packages/editor-core —
// the very code the page runs) and the list of motion graphics with their fields. Written to lib/studio371/ and committed.
//   node scripts/studio-agent.mjs            make them      node scripts/studio-agent.mjs --check     are they up to date?
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url"; import { createRequire } from "node:module";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), OUT = path.join(ROOT, "lib/studio371"), CORE = path.join(ROOT, "studio/packages/editor-core/src"), WEB = path.join(ROOT, "studio/apps/web/src");
// esbuild comes with the site's packages, or with the studio's own (where only those are installed)
const from = [path.join(ROOT, "package.json"), path.join(ROOT, "studio/apps/web/node_modules/vite/package.json")];
const { build } = (() => { for (const f of from) try { return createRequire(fs.existsSync(f) ? fs.realpathSync(f) : f)("esbuild"); } catch { /* the next one */ } throw new Error("esbuild isn't installed: run npm install"); })();
const stub = { name: "stub", setup(b) { b.onResolve({ filter: /\?(worker|url)/ }, (a) => ({ path: a.path, namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default ''" })); b.onResolve({ filter: /^@nooi\/editor-core$/ }, () => ({ path: path.join(CORE, "index.ts") })); } };
const opt = { bundle: true, format: "esm", platform: "node", target: "node18", write: false, logLevel: "error", plugins: [stub], legalComments: "none", absWorkingDir: ROOT, define: { "import.meta.env": "{}" } };
export async function make() {
  const core = (await build({ ...opt, stdin: { contents: `export { applyOp371, applyEdits371, describe371, refClip371, mainTrack371, EDITS371, emptyProject, migrate, frameSize, duration, clipEnd, layersAt, sourceTime, srcLimit, beatTrack, ASPECTS, TRANSITIONS, EFFECTS, LOOKS, MOTIONS, TEXT_ANIMS, TEXT_TEMPLATES, FONT_LIST, RAMPS, BLEND_MODES, PARAM_COLORS } from "./index";`, resolveDir: CORE, loader: "ts" }, minifySyntax: true })).outputFiles[0].text;
  const tpl = (await build({ ...opt, stdin: { contents: `export { TEMPLATES, GROUPS } from "./motion/templates";`, resolveDir: WEB, loader: "ts" } })).outputFiles[0].text;
  const f = path.join(ROOT, "node_modules/.cache"); fs.mkdirSync(f, { recursive: true }); const t = path.join(f, "studio371-" + process.pid + ".mjs"); fs.writeFileSync(t, tpl);
  let M; try { M = await import(pathToFileURL(t).href); } finally { fs.rmSync(t, { force: true }); }
  const graphics = M.TEMPLATES.filter((x) => x.group !== "code").map((x) => ({ id: x.id, en: x.en, ar: x.ar, group: x.group, dur: x.dur, fields: x.fields.map((q) => ({ k: q.k, type: q.type, en: q.en, def: q.def, ...(q.min != null ? { min: q.min } : {}), ...(q.max != null ? { max: q.max } : {}), ...(q.options ? { options: q.options.map((o) => o[0]) } : {}) })) }));
  return { "core.mjs": "// made by scripts/studio-agent.mjs from studio/packages/editor-core — do not edit here\n" + core, "graphics.json": JSON.stringify({ groups: M.GROUPS.map(([id, en, ar]) => ({ id, en, ar })), graphics }) + "\n" };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = await make(), check = process.argv.includes("--check"); let old = 0; fs.mkdirSync(OUT, { recursive: true });
  for (const [n, s] of Object.entries(files)) { const p = path.join(OUT, n), was = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : ""; if (was === s) continue; if (check) { old++; console.log("out of date: lib/studio371/" + n); } else { fs.writeFileSync(p, s); console.log("wrote lib/studio371/" + n + " " + s.length); } }
  if (old) { console.log("run: node scripts/studio-agent.mjs"); process.exit(1); } if (check) console.log("lib/studio371 is up to date");
}
