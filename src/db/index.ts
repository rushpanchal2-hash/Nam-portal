import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

declare global {
  var __afslPool: Pool | undefined;
}

/**
 * node-postgres sends one query at a time per connection (no pipelining) and uses unnamed
 * statements, which is what Supabase's transaction pooler (port 6543) expects.
 */
function createPool() {
  const url = env().DATABASE_URL;
  const local = /localhost|127\.0\.0\.1/.test(url);
  // Env vars often carry PEM newlines as literal "\n".
  const ca = env().DATABASE_CA_CERT?.replaceAll("\\n", "\n");
  return new Pool({
    connectionString: url.replace(/[?&]sslmode=[^&]*/, ""),
    max: 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
    // Always TLS. With DATABASE_CA_CERT set the certificate is verified; without it the channel
    // is encrypted but unverified (Supabase's CA is not in Node's default bundle).
    ssl: local ? false : ca ? { ca } : { rejectUnauthorized: false },
  });
}

// Reuse one pool across hot reloads in development.
const pool = globalThis.__afslPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalThis.__afslPool = pool;

export const db = drizzle(pool, { schema, casing: "snake_case" });
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
