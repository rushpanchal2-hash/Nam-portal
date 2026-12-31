import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Bills upload straight from the browser to Supabase Storage, so its origin must be reachable.
const storageOrigin = (() => {
  try {
    return process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).origin : "";
  } catch {
    return "";
  }
})();

// Strict security headers for every response. Next.js needs inline scripts for
// hydration, so script-src allows 'unsafe-inline'; everything else is locked to 'self'.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${storageOrigin ? ` ${storageOrigin}` : ""}${isDev ? " ws:" : ""}`,
  "frame-src 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  typedRoutes: true,
  serverExternalPackages: ["@node-rs/argon2", "pg"],
  // Files the claim PDF reads at runtime, so they ship with the serverless function.
  outputFileTracingIncludes: {
    "/api/submissions/[id]/pdf": ["./src/server/fonts/**", "./public/brand/arman-logo.png"],
  },
  experimental: {
    serverActions: {
      // Bills normally upload straight to storage; this only covers the local fallback.
      bodySizeLimit: "12mb",
    },
  },
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path((?!api/files/).*)", headers: securityHeaders },
      // Bills open in the in-app viewer, so this app (and only this app) may frame them.
      // The route sets its own strict, per-file Content-Security-Policy.
      {
        source: "/api/files/:path*",
        headers: securityHeaders
          .filter((h) => h.key !== "Content-Security-Policy")
          .map((h) => (h.key === "X-Frame-Options" ? { ...h, value: "SAMEORIGIN" } : h)),
      },
    ];
  },
};

export default nextConfig;
