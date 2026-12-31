import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { fileTypeFromBuffer } from "file-type";
import { ALLOWED_ATTACHMENT_TYPES, MAX_ATTACHMENT_BYTES } from "./constants";
import { randomToken, sha256Hex } from "./crypto";
import { env, isProduction } from "./env";

/**
 * Attachments go to a PRIVATE Supabase Storage bucket, written and read only by the
 * server with the secret key. Browsers never get a bucket URL: every download goes
 * through /api/files/[id], which checks the viewer's permission first.
 * Without SUPABASE_SECRET_KEY (local dev only) files go to ./storage on disk.
 */

let supabase: SupabaseClient | null = null;
function supabaseClient() {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = env();
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) return null;
  supabase ??= createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return supabase;
}

let bucketReady: Promise<void> | null = null;
async function ensureBucket(client: SupabaseClient) {
  bucketReady ??= (async () => {
    const bucket = env().SUPABASE_BUCKET;
    const { data } = await client.storage.getBucket(bucket);
    if (!data) {
      const { error } = await client.storage.createBucket(bucket, {
        public: false,
        fileSizeLimit: MAX_ATTACHMENT_BYTES,
        allowedMimeTypes: [...ALLOWED_ATTACHMENT_TYPES],
      });
      if (error && !/already exists/i.test(error.message)) throw error;
    }
  })();
  return bucketReady;
}

const LOCAL_DIR = path.join(process.cwd(), "storage");

export class UploadError extends Error {}

export type StoredFile = {
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
};

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

function cleanName(name: string) {
  return (
    name
      .normalize("NFKC")
      .replace(/[^\w.\- ()]/g, "_")
      .slice(0, 120) || "attachment"
  );
}

/** Validates by real file contents (magic bytes), not by the browser-supplied type. */
export async function storeUpload(file: File, folder: string): Promise<StoredFile> {
  if (file.size === 0) throw new UploadError("The attached file is empty.");
  if (file.size > MAX_ATTACHMENT_BYTES) throw new UploadError("Each attachment must be 5 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = await fileTypeFromBuffer(bytes);
  if (!detected || !(ALLOWED_ATTACHMENT_TYPES as readonly string[]).includes(detected.mime)) {
    throw new UploadError("Only JPG, PNG, WEBP images or PDF files can be attached.");
  }
  const storageKey = `${folder}/${randomToken(18)}.${EXT[detected.mime]}`;
  const client = supabaseClient();
  if (client) {
    await ensureBucket(client);
    const { error } = await client.storage
      .from(env().SUPABASE_BUCKET)
      .upload(storageKey, bytes, { contentType: detected.mime, upsert: false });
    if (error) throw new UploadError("Could not store the attachment. Please try again.");
  } else {
    if (isProduction) throw new UploadError("File storage is not configured (SUPABASE_SECRET_KEY missing).");
    const target = path.join(LOCAL_DIR, storageKey);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes);
  }
  return {
    storageKey,
    originalName: cleanName(file.name),
    mimeType: detected.mime,
    sizeBytes: file.size,
    sha256: sha256Hex(bytes),
  };
}

export async function readStored(storageKey: string): Promise<Uint8Array> {
  if (!/^[\w-]+\/[\w-]+\.(jpg|png|webp|pdf)$/.test(storageKey)) throw new Error("Bad storage key");
  const client = supabaseClient();
  if (client) {
    const { data, error } = await client.storage.from(env().SUPABASE_BUCKET).download(storageKey);
    if (error || !data) throw new Error("File not found in storage");
    return new Uint8Array(await data.arrayBuffer());
  }
  return new Uint8Array(await readFile(path.join(LOCAL_DIR, storageKey)));
}

export async function deleteStored(keys: string[]) {
  if (!keys.length) return;
  const client = supabaseClient();
  if (client) await client.storage.from(env().SUPABASE_BUCKET).remove(keys);
}

/* Direct uploads ----------------------------------------------------------------------------
 * Vercel refuses request bodies over 4.5 MB, so bills do not travel inside the form. The server
 * hands out one-time signed upload URLs for the user's own folder; the browser sends each file
 * straight to the private bucket; the form then carries only the keys, and adoptUpload re-reads
 * every file to check its real type and size before it is attached to a claim.
 */

/** True when direct uploads are available (Supabase configured). Locally without it, files post with the form. */
export function directUploadsEnabled() {
  return supabaseClient() !== null;
}

export async function createUploadSlots(folder: string, mimeTypes: string[]) {
  const client = supabaseClient();
  if (!client) return null;
  await ensureBucket(client);
  const bucket = client.storage.from(env().SUPABASE_BUCKET);
  return Promise.all(
    mimeTypes.map(async (mime) => {
      const key = `${folder}/${randomToken(18)}.${EXT[mime] ?? "bin"}`;
      const { data, error } = await bucket.createSignedUploadUrl(key);
      if (error || !data) throw new UploadError("Could not prepare the upload. Please try again.");
      return { key, url: data.signedUrl };
    }),
  );
}

/** Checks a file the browser uploaded directly and turns it into a StoredFile, or deletes it and throws. */
export async function adoptUpload(key: string, folder: string, name: string, maxBytes: number): Promise<StoredFile> {
  if (!key.startsWith(`${folder}/`) || !/^[\w-]+\/[\w-]+\.(jpg|png|webp|pdf)$/.test(key)) throw new UploadError("An attachment could not be verified. Please attach it again.");
  let bytes: Uint8Array;
  try {
    bytes = await readStored(key);
  } catch {
    throw new UploadError("An attachment did not finish uploading. Please attach it again.");
  }
  const detected = await fileTypeFromBuffer(bytes);
  const fail = async (msg: string) => {
    await deleteStored([key]).catch(() => {});
    throw new UploadError(msg);
  };
  if (!bytes.length) return fail("An attached file is empty.");
  if (bytes.length > maxBytes) return fail(`"${cleanName(name)}" is larger than ${Math.round(maxBytes / 1024)} KB.`);
  if (!detected || !(ALLOWED_ATTACHMENT_TYPES as readonly string[]).includes(detected.mime)) return fail("Only JPG, PNG, WEBP images or PDF files can be attached.");
  return { storageKey: key, originalName: cleanName(name), mimeType: detected.mime, sizeBytes: bytes.length, sha256: sha256Hex(bytes) };
}
