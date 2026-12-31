import { existsSync } from "node:fs";
import { randomInt } from "node:crypto";
import postgres from "postgres";
import { hash } from "@node-rs/argon2";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const url = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL must be set");
const username = process.env.SEED_ADMIN_USERNAME ?? "admin";
const email = process.env.SEED_ADMIN_EMAIL ?? "admin@example.com";

function tempPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < 14; i++) out += chars[randomInt(chars.length)];
  return out + "!" + randomInt(10, 99);
}

const sql = postgres(url, { max: 1, ssl: url.includes("localhost") ? false : "require" });
const existing = await sql`select id from afsl.users where username_lower = ${username.toLowerCase()}`;
if (existing.length) {
  console.log(`Admin "${username}" already exists. Nothing to do.`);
} else {
  const password = tempPassword();
  const passwordHash = await hash(password, {
    algorithm: 2, // Argon2id
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  await sql`
    insert into afsl.users (username, username_lower, email, password_hash, role, status, must_change_password)
    values (${username}, ${username.toLowerCase()}, ${email}, ${passwordHash}, 'admin', 'approved', true)`;
  console.log("\nAdmin account created.");
  console.log(`  Username:           ${username}`);
  console.log(`  One-time password:  ${password}`);
  console.log("You will be asked to set a new password at first sign-in. This password is not stored anywhere else.\n");
}
await sql.end();
