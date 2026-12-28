import { loadConfig } from "./config.ts"; import { makeLog } from "./log.ts"; import { openStore } from "./store.ts";
const log = makeLog({ service: "forge-migrate" }), s = await openStore(loadConfig(), log); log.info("the database is ready", { kind: s.db.kind }); await s.close();
