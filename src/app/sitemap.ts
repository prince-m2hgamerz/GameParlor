import type { MetadataRoute } from "next";
import { CATEGORY_LIST, GAMES_LIST } from "@/games/registry";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_APP_URL || "https://play.m2hwebsolution.in";
  const now = new Date();

  const staticPaths = [
    "",
    "/games",
    "/play",
    "/tournaments",
    "/tournaments/explore",
    "/leaderboards",
    "/about",
    "/rules",
    "/privacy",
    "/terms",
    "/contact",
  ];

  const entries: MetadataRoute.Sitemap = [
    ...staticPaths.map((p) => ({
      url: `${base}${p}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: p === "" ? 1 : p === "/games" || p === "/tournaments" ? 0.9 : 0.7,
    })),
    ...CATEGORY_LIST.map((c) => ({
      url: `${base}/games/category/${c.slug}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...GAMES_LIST.map((g) => ({
      url: `${base}/games/${g.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.75,
    })),
  ];

  return entries;
}
