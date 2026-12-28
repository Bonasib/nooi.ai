import fs from "node:fs"; import path from "node:path"; import type { DatabaseSync, SQLInputValue, StatementSync } from "node:sqlite"; import type { Db, Q } from "./driver.ts";
const { DatabaseSync: Sqlite } = process.getBuiltinModule("node:sqlite");
const bind = (args: unknown[]) => args.map((a) => (a === undefined ? null : typeof a === "boolean" ? +a : a)) as SQLInputValue[];

const turns = new Map<string | symbol, Promise<unknown>>();

/** Node's own SQLite. Several processes may open the same file (WAL); inside one process a transaction has the connection to itself. */
export function openSqlite(file: string): Db {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db: DatabaseSync = new Sqlite(file); if (file !== ":memory:") try { fs.chmodSync(file, 0o600); } catch { /* another's file */ }
  db.exec("PRAGMA busy_timeout = 15000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;");
  const made = new Map<string, StatementSync>(), st = (sql: string) => { let s = made.get(sql); if (!s) { if (made.size > 300) made.clear(); s = db.prepare(sql.replace(/\$(\d+)/g, "?$1").replace(/ FOR UPDATE( SKIP LOCKED)?/g, "")); made.set(sql, s); } return s; };
  const q: Q = {
    async all(sql, args = []) { return st(sql).all(...bind(args)); },
    async one(sql, args = []) { return st(sql).get(...bind(args)); },
    async run(sql, args = []) { return args.length || !/;\s*\S/.test(sql) ? Number(st(sql).run(...bind(args)).changes) : (db.exec(sql), 0); },
  };
  // SQLite waits for another connection without letting anything else run, so in one process they take turns per file, not per connection
  const key = file === ":memory:" ? Symbol() : path.resolve(file), turn = <T>(fn: () => Promise<T>): Promise<T> => { const mine = (turns.get(key) ?? Promise.resolve()).then(fn, fn); turns.set(key, mine.catch(() => {})); return mine; };
  return {
    kind: "sqlite", all: (s, a) => turn(() => q.all(s, a)), one: (s, a) => turn(() => q.one(s, a)), run: (s, a) => turn(() => q.run(s, a)),
    tx: (fn) => turn(async () => { db.exec("BEGIN IMMEDIATE"); try { const r = await fn(q); db.exec("COMMIT"); return r; } catch (e) { if (db.isTransaction) db.exec("ROLLBACK"); throw e; } }),
    close: () => turn(async () => { made.clear(); db.close(); }),
  };
}
