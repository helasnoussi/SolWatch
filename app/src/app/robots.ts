import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** Public pages are indexed; personal and technical routes are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/api/", "/auth/", "/login"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
