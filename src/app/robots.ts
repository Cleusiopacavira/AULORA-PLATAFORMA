import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** robots.txt — o Google indexa as páginas públicas; a área privada e as rotas técnicas ficam de fora. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dashboard", "/admin", "/onboarding", "/api/", "/auth/", "/verify-email", "/reset-password", "/forgot-password"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
