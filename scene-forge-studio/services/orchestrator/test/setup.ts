// One folder for everything the tests write; it goes when they end.
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
export default () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "forge-tests-")); fs.chmodSync(d, 0o755); process.env.FORGE_TEST_TMP = d; return () => fs.rmSync(d, { recursive: true, force: true }); };
