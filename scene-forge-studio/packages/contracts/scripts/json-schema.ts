// JSON Schema of every contract, for other languages and for agents: packages/contracts/schema/*.json  (--check: are they up to date?)
import fs from "node:fs"; import { z } from "zod"; import * as C from "../src/index.ts";
const dir = new URL("../schema/", import.meta.url), check = process.argv.includes("--check"); let old = 0; fs.mkdirSync(dir, { recursive: true });
for (const n of ["SceneGraph", "TimelineGraph", "MotionStylePreset", "CampaignSpec", "RenderRequest", "RenderJob", "RenderResult", "AuditReport", "AgentCommand"] as const) {
  const s = JSON.stringify(z.toJSONSchema(C[n], { io: "input", unrepresentable: "any" }), null, 1) + "\n", f = new URL(n + ".json", dir);
  if (check) { if (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== s) { old++; console.log("out of date:", n); } } else fs.writeFileSync(f, s); }
if (old) { console.log("run: pnpm --filter @forge/contracts build"); process.exit(1); }
