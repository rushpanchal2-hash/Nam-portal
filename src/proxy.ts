import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic check only: bounce visitors without a session cookie to /login.
 * Real authentication and authorization happen in the data access layer (src/lib/dal.ts)
 * on every page, server action and route handler.
 */
const COOKIE = process.env.NODE_ENV === "production" ? "__Host-afsl_session" : "afsl_session";
const PUBLIC = ["/login"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const hasSession = request.cookies.has(COOKIE);

  if (!isPublic && !hasSession) {
    if (pathname.startsWith("/api/")) return new NextResponse("Unauthorized", { status: 401 });
    return NextResponse.redirect(new URL("/login", request.url));
  }
  const res = NextResponse.next();
  // Authenticated pages hold personal and banking data: never store them in shared caches.
  if (!isPublic) res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|brand/|favicon.ico|icon.svg|apple-icon.png|robots.txt|opengraph-image|twitter-image).*)"],
};
