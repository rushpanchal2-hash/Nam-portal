import type { MetadataRoute } from "next";

/** Staff-only portal: only the sign-in page may be indexed. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/$", "/login$", "/opengraph-image"], disallow: "/" },
  };
}
