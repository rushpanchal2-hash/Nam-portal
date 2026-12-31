import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const url = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL_DIRECT or DATABASE_URL must be set");

// Used by `npm run db:generate` (drizzle-kit runs on demand, not installed).
export default {
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  schemaFilter: ["afsl"],
  dbCredentials: { url },
  strict: true,
  verbose: true,
};
