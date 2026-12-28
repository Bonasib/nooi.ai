import pg from "pg"; import type { Db, Q } from "./driver.ts"; import type { Log } from "../log.ts";
const types = { getTypeParser: ((oid: number, f?: never) => (oid === 20 || oid === 1700 ? Number : pg.types.getTypeParser(oid, f))) as typeof pg.types.getTypeParser };

export function openPostgres(url: string, log: Log): Db {
  const pool = new pg.Pool({ connectionString: url, max: 12, types, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 30_000, keepAlive: true }); pool.on("error", (e) => log.warn("the database closed an idle connection", { error: e.message }));
  const on = (c: pg.Pool | pg.PoolClient): Q => ({ async all(s, a) { return (await c.query(s, a)).rows; }, async one(s, a) { return (await c.query(s, a)).rows[0]; }, async run(s, a) { return (await c.query(s, a)).rowCount ?? 0; } });
  return {
    kind: "postgres", ...on(pool),
    async tx(fn) {
      for (let n = 1; ; n++) {
        const c = await pool.connect(); let broken: Error | undefined;
        try { await c.query("BEGIN"); const r = await fn(on(c)); await c.query("COMMIT"); return r; }
        catch (e) { try { await c.query("ROLLBACK"); } catch (x) { broken = x as Error; }
          // deadlock or serialization: PostgreSQL undid all of it, so doing it again is safe. (A lost COMMIT answer is not in here.)
          if (n < 5 && ["40001", "40P01"].includes((e as { code?: string }).code ?? "")) { await new Promise((ok) => setTimeout(ok, 20 * n * Math.random())); continue; } throw e; }
        finally { c.release(broken); }
      }
    },
    close: () => pool.end(),
  };
}
