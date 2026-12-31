// Copies every file in the Supabase Storage bucket (bill photos and PDFs) to a local folder, or
// puts such a folder back into a bucket. Used by the weekly backup (.github/workflows/backup.yml).
//
//   node scripts/backup-bills.mjs download <folder>   bucket -> folder, plus manifest.json (size, sha256)
//   node scripts/backup-bills.mjs restore  <folder>   folder -> bucket (skips files already there)
//
// Needs SUPABASE_URL, SUPABASE_SECRET_KEY and optionally SUPABASE_BUCKET (default "attachments").
// Runs on plain Node 20+; reads .env.local when it exists, so it also works from a laptop.

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}

const [mode, dir] = process.argv.slice(2);
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
const BUCKET = process.env.SUPABASE_BUCKET || "attachments";
if (!["download", "restore"].includes(mode) || !dir) {
  console.error("Usage: node scripts/backup-bills.mjs download|restore <folder>");
  process.exit(2);
}
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set.");
  process.exit(2);
}

const storage = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } }).storage.from(BUCKET);
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };

/** Every object key in the bucket, walking folders, 1000 at a time. */
async function listAll(prefix = "") {
  const keys = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await storage.list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`Listing "${prefix}" failed: ${error.message}`);
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) keys.push(...(await listAll(path))); // a folder
      else keys.push(path);
    }
    if (data.length < 1000) return keys;
  }
}

/** Runs fn over items with a few at a time, so thousands of bills don't open thousands of requests. */
async function pool(items, size, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

async function withRetry(what, fn) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= 4) throw new Error(`${what}: ${e.message}`);
      await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
}

if (mode === "download") {
  const keys = await listAll();
  const manifest = [];
  let bytes = 0;
  await pool(keys, 8, async (key) => {
    const buf = await withRetry(`Downloading ${key}`, async () => {
      const { data, error } = await storage.download(key);
      if (error) throw new Error(error.message);
      return Buffer.from(await data.arrayBuffer());
    });
    const out = join(dir, ...key.split("/"));
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, buf);
    bytes += buf.length;
    manifest.push({ key, size: buf.length, sha256: createHash("sha256").update(buf).digest("hex") });
  });
  manifest.sort((a, b) => a.key.localeCompare(b.key));
  await writeFile(join(dir, "manifest.json"), JSON.stringify({ bucket: BUCKET, at: new Date().toISOString(), files: manifest.length, bytes, items: manifest }, null, 1));
  console.log(`Downloaded ${manifest.length} files (${(bytes / 1048576).toFixed(1)} MB) from "${BUCKET}".`);
} else {
  const walk = async (d) => (await Promise.all((await readdir(d, { withFileTypes: true })).map((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])))).flat();
  const files = (await walk(dir)).filter((f) => !f.endsWith("manifest.json"));
  const existing = new Set(await listAll());
  let put = 0;
  await pool(files, 6, async (file) => {
    const key = relative(dir, file).split(sep).join("/");
    if (existing.has(key)) return;
    const body = await readFile(file);
    const ext = key.split(".").pop().toLowerCase();
    await withRetry(`Uploading ${key}`, async () => {
      const { error } = await storage.upload(key, body, { contentType: MIME[ext] ?? "application/octet-stream", upsert: false });
      if (error && !/exists/i.test(error.message)) throw new Error(error.message);
    });
    put++;
  });
  console.log(`Restored ${put} files into "${BUCKET}" (${files.length - put} were already there). Total in folder: ${(await Promise.all(files.map((f) => stat(f)))).length}.`);
}
