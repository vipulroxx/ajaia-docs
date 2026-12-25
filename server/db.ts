import { mkdirSync } from "node:fs";
import pg from "pg";
import { WELCOME_CONTENT } from "./welcome.ts";

/** The small surface that node-postgres and PGlite have in common. */
export interface Db {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  /** Runs several statements as one transaction. */
  exec(sql: string): Promise<unknown>;
  close(): Promise<void>;
}

const MIGRATION = [
  // Only one server at a time may set up the tables.
  `SELECT pg_advisory_xact_lock(7201)`,
  `CREATE TABLE IF NOT EXISTS users (
    id    text PRIMARY KEY,
    name  text NOT NULL,
    email text NOT NULL UNIQUE,
    color text NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS documents (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id   text NOT NULL REFERENCES users(id),
    title      text NOT NULL,
    content    jsonb NOT NULL,
    version    integer NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS documents_owner_idx ON documents(owner_id)`,
  `CREATE TABLE IF NOT EXISTS document_shares (
    document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    user_id     text NOT NULL REFERENCES users(id),
    role        text NOT NULL CHECK (role IN ('viewer', 'editor')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (document_id, user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS document_shares_user_idx ON document_shares(user_id)`,
];

const SEED_USERS = [
  ["ava", "Ava Chen", "ava@example.com", "#0f766e"],
  ["ben", "Ben Ortiz", "ben@example.com", "#b45309"],
  ["priya", "Priya Nair", "priya@example.com", "#7c3aed"],
];

/** Connects to DATABASE_URL, or to an embedded Postgres when it is unset. */
export async function openDb(options: { url?: string; dataDir?: string }): Promise<Db> {
  const db = options.url ? connectPostgres(options.url) : await openEmbedded(options.dataDir);
  await db.exec(MIGRATION.join(";\n"));
  await seed(db);
  return db;
}

function connectPostgres(url: string): Db {
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  // Without a listener, a dropped idle connection would crash the process.
  pool.on("error", (error) => console.error("Idle database connection failed:", error.message));
  return {
    query: async <T>(sql: string, params?: unknown[]) => {
      const result = await pool.query(sql, params);
      return { rows: result.rows as T[] };
    },
    exec: (sql) => pool.query(sql),
    close: () => pool.end(),
  };
}

async function openEmbedded(dataDir?: string): Promise<Db> {
  // Loaded only when needed: a hosted server never uses it.
  const { PGlite } = await import("@electric-sql/pglite");
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const lite = await PGlite.create(dataDir);
  return {
    query: async <T>(sql: string, params?: unknown[]) => ({ rows: (await lite.query<T>(sql, params)).rows }),
    exec: (sql) => lite.transaction((tx) => tx.exec(sql)),
    close: () => lite.close(),
  };
}

/** Adds the demo accounts, plus one shared document the first time only. */
async function seed(db: Db) {
  let firstRun = false;
  for (const user of SEED_USERS) {
    const { rows } = await db.query(
      "INSERT INTO users (id, name, email, color) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id",
      user,
    );
    // Whoever inserts Ava adds the document, so two servers starting together add it once.
    if (user[0] === "ava") firstRun = rows.length > 0;
  }
  if (!firstRun) return;

  const { rows } = await db.query<{ id: string }>(
    "INSERT INTO documents (owner_id, title, content) VALUES ('ava', 'Welcome to Ajaia Docs', $1) RETURNING id",
    [JSON.stringify(WELCOME_CONTENT)],
  );
  await db.query("INSERT INTO document_shares (document_id, user_id, role) VALUES ($1, 'ben', 'editor'), ($1, 'priya', 'viewer')", [
    rows[0]!.id,
  ]);
}
