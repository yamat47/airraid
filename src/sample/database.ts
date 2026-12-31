import type { Database, SqlValue } from "sql.js";

// The part of a D1 database that drizzle-orm/d1 calls (prepare, bind, all, run, raw, batch),
// answered by SQLite in the page's memory. The rows and the order of their columns are SQLite's
// own, as they are in D1, so the queries of src/worker run on it unchanged.

type Row = readonly SqlValue[];

function query(sqlite: Database, sql: string, params: readonly SqlValue[]) {
  const statement = sqlite.prepare(sql);
  try {
    statement.bind([...params]);
    const columns = statement.getColumnNames();
    const rows: Row[] = [];
    while (statement.step()) rows.push(statement.get());
    return { columns, rows };
  } finally {
    statement.free();
  }
}

class SampleStatement {
  readonly #sqlite: Database;
  readonly #sql: string;
  readonly #params: readonly SqlValue[];

  constructor(sqlite: Database, sql: string, params: readonly SqlValue[] = []) {
    this.#sqlite = sqlite;
    this.#sql = sql;
    this.#params = params;
  }

  bind(...params: SqlValue[]): SampleStatement {
    return new SampleStatement(this.#sqlite, this.#sql, params);
  }

  /** The rows as objects keyed by column, which is the shape of a D1 result. */
  execute() {
    const { columns, rows } = query(this.#sqlite, this.#sql, this.#params);
    const results = rows.map((row) =>
      Object.fromEntries(columns.map((column, index) => [column, row[index]])),
    );
    return { success: true as const, results, meta: {} };
  }

  async all() {
    return this.execute();
  }

  async run() {
    return this.execute();
  }

  /** The rows as arrays, for a query that reads two columns of the same name. */
  async raw(): Promise<Row[]> {
    return query(this.#sqlite, this.#sql, this.#params).rows;
  }
}

export function createSampleDatabase(sqlite: Database): D1Database {
  // D1 enforces foreign keys; SQLite does only when it is told to.
  sqlite.run("pragma foreign_keys = on");
  const database = {
    prepare: (sql: string) => new SampleStatement(sqlite, sql),
    // D1 runs a batch as one transaction: all of it or none. Nothing here waits between the
    // statements, so no other request runs inside the transaction.
    async batch(statements: readonly SampleStatement[]) {
      sqlite.run("begin");
      try {
        const results = statements.map((statement) => statement.execute());
        sqlite.run("commit");
        return results;
      } catch (error) {
        sqlite.run("rollback");
        throw error;
      }
    },
  };
  // Only what drizzle-orm/d1 calls is here, which is less than the type names: a call to
  // anything else fails by its name, and the flow in e2e/ runs the sample to find it.
  return database as unknown as D1Database;
}
