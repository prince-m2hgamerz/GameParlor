import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL || "https://play.m2hwebsolution.in";
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/rooms/", "/settings", "/dashboard"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
