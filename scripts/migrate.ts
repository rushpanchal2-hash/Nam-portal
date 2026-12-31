import { existsSync } from "node:fs";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const url = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL_DIRECT or DATABASE_URL must be set");

const client = postgres(url, { max: 1, ssl: url.includes("localhost") ? false : "require" });
await migrate(drizzle(client), { migrationsFolder: "./drizzle", migrationsSchema: "afsl" });
console.log("Migrations applied.");
await client.end();
