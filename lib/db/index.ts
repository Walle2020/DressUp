import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) return drizzlePg(new Pool({ connectionString: url, max: 5 }), { schema });
  if (process.env.VERCEL) throw new Error("DATABASE_URL is not set");

  // Local development needs no database server: PGlite is Postgres running in this process.
  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
  ]);
  const dir = path.join(process.cwd(), ".data");
  mkdirSync(dir, { recursive: true });
  const db = drizzle(new PGlite(path.join(dir, "pglite")), { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  // Both drivers expose the same query builder; only the raw result type differs.
  return db as unknown as Db;
}

// Kept on globalThis so hot reload does not open a second connection to the same files.
const store = globalThis as unknown as { dressupDb?: Promise<Db> };
export const getDb = () => (store.dressupDb ??= open());
export { schema };
