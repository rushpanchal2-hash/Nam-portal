/**
 * DEV ONLY. Creates one approved test user per role (prefixed "dev_"), maps the branch to the
 * area manager and the area manager to the regional manager, and writes their generated passwords to ./storage/dev-fixtures.txt (gitignored).
 * Remove them before go-live with:  npx tsx scripts/dev-fixtures.ts --remove
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { randomInt } from "node:crypto";
import postgres from "postgres";
import { hash } from "@node-rs/argon2";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (process.env.NODE_ENV === "production") throw new Error("Refusing to run in production.");
const url = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL must be set");
const sql = postgres(url, { max: 1, ssl: url.includes("localhost") ? false : "require" });

const USERS = [
  { username: "dev_branch", role: "branch" },
  { username: "dev_am", role: "area_manager" },
  { username: "dev_rm", role: "regional_manager" },
  { username: "dev_ho", role: "head_office" },
  { username: "dev_admin", role: "admin" },
] as const;

if (process.argv.includes("--remove")) {
  const names = USERS.map((u) => u.username);
  await sql`delete from afsl.submissions where branch_user_id in (select id from afsl.users where username_lower in ${sql(names)})`;
  await sql`delete from afsl.users where username_lower in ${sql(names)}`;
  console.log("Dev fixture users removed.");
  await sql.end();
  process.exit(0);
}

function pw() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < 12; i++) out += chars[randomInt(chars.length)];
  return `${out}!${randomInt(10, 99)}`;
}

const lines: string[] = ["DEV ONLY test accounts, do not use in production", ""];
const ids: Record<string, string> = {};
for (const u of USERS) {
  const password = pw();
  const passwordHash = await hash(password, { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  const [row] = await sql<{ id: string }[]>`
    insert into afsl.users (username, username_lower, email, password_hash, role, status, must_change_password)
    values (${u.username}, ${u.username}, ${`${u.username}@example.test`}, ${passwordHash}, ${u.role}, 'approved', false)
    on conflict (username_lower) do update set password_hash = excluded.password_hash, role = excluded.role,
      status = 'approved', must_change_password = false, failed_login_count = 0, locked_until = null
    returning id`;
  ids[u.username] = row!.id;
  lines.push(`${u.role.padEnd(17)} ${u.username.padEnd(11)} ${password}`);
}
await sql`
  insert into afsl.branch_mappings (branch_user_id, area_manager_id)
  values (${ids.dev_branch!}, ${ids.dev_am!})
  on conflict (branch_user_id) do update set area_manager_id = excluded.area_manager_id`;
await sql`
  insert into afsl.area_manager_mappings (area_manager_id, regional_manager_id)
  values (${ids.dev_am!}, ${ids.dev_rm!})
  on conflict (area_manager_id) do update set regional_manager_id = excluded.regional_manager_id`;

mkdirSync("storage", { recursive: true });
writeFileSync("storage/dev-fixtures.txt", lines.join("\n") + "\n");
console.log("Dev fixture users ready. Credentials written to storage/dev-fixtures.txt");
await sql.end();
