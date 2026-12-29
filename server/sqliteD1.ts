/** A D1 database on Node's built-in SQLite, for `vite dev` and the tests. */
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { D1, D1Statement } from "./userDb.ts";

export function sqliteD1(path = ":memory:"): D1 {
  const db = new DatabaseSync(path);
  const statement = (sql: string, values: SQLInputValue[]): D1Statement => ({
    bind: (...v) => statement(sql, v as SQLInputValue[]),
    first: async <T>() => (db.prepare(sql).get(...values) as T | undefined) ?? null,
    run: async () => db.prepare(sql).run(...values),
  });
  return { prepare: (sql) => statement(sql, []) };
}
