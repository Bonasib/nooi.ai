// The two databases behind one small face: the same SQL ($1, $2 …) for both, and real transactions.
export type Row = Record<string, any>;
export interface Q { all(sql: string, args?: unknown[]): Promise<Row[]>; one(sql: string, args?: unknown[]): Promise<Row | undefined>; run(sql: string, args?: unknown[]): Promise<number> }
export interface Db extends Q {
  readonly kind: "sqlite" | "postgres";
  /** Everything in it or nothing. SQLite: one writer at a time (BEGIN IMMEDIATE). PostgreSQL: rows are locked where the SQL says so. */
  tx<T>(fn: (q: Q) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
