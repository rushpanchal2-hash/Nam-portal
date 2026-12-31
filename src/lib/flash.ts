import "server-only";
import { cookies } from "next/headers";
import { FLASH_COOKIE, type Flash } from "./flash-shared";

/**
 * Leave a toast for the next page. Used by actions that redirect (sign in, sign out, new claim),
 * where the client never sees the action's return value. Holds only the toast text and lives 60 s.
 */
export async function flash(tone: Flash["tone"], title: string, description?: string) {
  // Next URL-encodes the value itself.
  (await cookies()).set(FLASH_COOKIE, JSON.stringify({ tone, title, description } satisfies Flash), {
    path: "/",
    maxAge: 60,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: false,
  });
}
