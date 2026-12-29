import { loadConfig } from "./config.ts"; import { runForever } from "./index.ts";
// (no address is listened on, so the sign-in settings don't matter here)
let cfg; try { cfg = loadConfig({ ...process.env, FORGE_WORKER: "1", FORGE_HOST: "127.0.0.1" }); } catch (e) { console.error((e as Error).message); process.exit(1); }
await runForever({ cfg, http: false });
