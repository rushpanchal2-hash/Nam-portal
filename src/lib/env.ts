import "server-only";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url(),
  /** Optional PEM of Supabase's root CA (Dashboard > Database > SSL). When set, the server certificate is verified. */
  DATABASE_CA_CERT: z.string().optional(),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  DATA_ENCRYPTION_KEY: z
    .string()
    .regex(/^[A-Za-z0-9_-]{43}$/, "DATA_ENCRYPTION_KEY must be 32 bytes, base64url encoded"),
  SUPABASE_URL: z.url().optional(),
  SUPABASE_SECRET_KEY: z.string().optional(),
  SUPABASE_BUCKET: z.string().default("attachments"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

let cached: z.infer<typeof schema> | null = null;

export function env() {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      "Invalid environment configuration:\n" + z.prettifyError(parsed.error),
    );
  }
  cached = parsed.data;
  return cached;
}

export const isProduction = process.env.NODE_ENV === "production";
