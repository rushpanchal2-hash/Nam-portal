// Run inside the project folder: node setup-env.mjs
import { existsSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";

const rl = createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator]();
const ask = async (q) => {
  process.stdout.write(q);
  return ((await lines.next()).value ?? "").trim();
};
const stop = (msg) => { console.error("\n" + msg + " Nothing was changed."); process.exit(1); };

const conn = await ask("1. Paste the Transaction pooler connection string: ");
const m = conn.match(/^postgres(?:ql)?:\/\/postgres\.([a-z0-9]+):.*@([^@\/]+):6543\/(\w+)/);
if (!m) stop("That is not the Transaction pooler string (it has port 6543).");
const [, ref, host, db] = m;
const password = await ask("2. Database password: ");
if (!password) stop("Password is empty.");
const secret = await ask("3. Secret key (sb_secret_...): ");
if (!secret.startsWith("sb_secret_")) stop("The secret key must start with sb_secret_.");
const email = await ask("4. Your email: ");
rl.close();

// Keep existing keys, so saved data can still be read
const old = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
const keep = (name) =>
  old.match(new RegExp(`^${name}=([A-Za-z0-9_-]{43})\\s*$`, "m"))?.[1] ?? randomBytes(32).toString("base64url");
if (old) copyFileSync(".env.local", ".env.local.backup");

const url = (port) => `postgresql://postgres.${ref}:${encodeURIComponent(password)}@${host}:${port}/${db}`;
writeFileSync(".env.local", [
  `DATABASE_URL=${url(6543)}`,
  `DATABASE_URL_DIRECT=${url(5432)}`,
  "DATABASE_CA_CERT=",
  `SESSION_SECRET=${keep("SESSION_SECRET")}`,
  `DATA_ENCRYPTION_KEY=${keep("DATA_ENCRYPTION_KEY")}`,
  `SUPABASE_URL=https://${ref}.supabase.co`,
  `SUPABASE_SECRET_KEY=${secret}`,
  "SUPABASE_BUCKET=attachments",
  "SEED_ADMIN_USERNAME=admin",
  `SEED_ADMIN_EMAIL=${email}`,
  "",
].join("\n"));
console.log("\nDone. .env.local is ready.");
