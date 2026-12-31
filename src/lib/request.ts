import "server-only";
import { headers } from "next/headers";
import { isIP } from "node:net";

/** Best-effort client IP. Behind Vercel/Supabase the first x-forwarded-for hop is the client. */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const raw = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || null;
  if (!raw) return null;
  const cleaned = raw.replace(/^::ffff:/, "");
  return isIP(cleaned) ? cleaned : null;
}

export async function userAgent(): Promise<string | null> {
  const h = await headers();
  return h.get("user-agent")?.slice(0, 300) ?? null;
}
