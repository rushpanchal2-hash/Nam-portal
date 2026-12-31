import { existsSync } from "node:fs";
import postgres from "postgres";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const sql = postgres(process.env.DATABASE_URL_DIRECT!, { max: 1, ssl: "require", onnotice: () => {} });
const rows = await sql`select c.relname, c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='afsl' and c.relkind='r' order by 1`;
console.table(rows.map(r => ({ table: r.relname, rls: r.rls })));
const u = await sql`select username, role, status, must_change_password from afsl.users`;
console.table(u);
await sql.end();
