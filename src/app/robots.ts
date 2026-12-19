import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteUrl();

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/app",
        "/app/",
        "/admin",
        "/admin/",
        "/api",
        "/api/",
        "/auth",
        "/auth/",
        "/onboarding",
        "/onboarding/",
        "/offline.html",
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
