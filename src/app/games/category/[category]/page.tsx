import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CATEGORY_BY_ID, CATEGORY_LIST, getGamesByCategory, UPCOMING_GAMES } from "@/games/registry";
import type { GameCategory } from "@/games/types";
import { CategoryLibraryClient } from "@/components/games/CategoryLibraryClient";
import { UpcomingGamesSection } from "@/components/games/UpcomingGamesSection";

export function generateStaticParams() {
  return CATEGORY_LIST.map((c) => ({ category: c.slug }));
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  const meta = (CATEGORY_BY_ID as Record<string, (typeof CATEGORY_LIST)[number] | undefined>)[category];
  if (!meta) notFound();

  const games = getGamesByCategory(category as GameCategory);
  const upcoming = UPCOMING_GAMES.filter((u) => u.category === category);

  return (
    <div className="editorial-container pt-8 sm:pt-12 pb-16 space-y-10">
      <div>
        <Link
          href="/games"
          className="inline-flex items-center gap-1.5 type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)] mb-4"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> All Games
        </Link>
        <div className="flex items-center gap-2 mb-2">
          <div className="flex items-center -space-x-1" aria-hidden="true">
            {meta.accentPalette.map((color) => (
              <span
                key={color}
                className="w-3 h-3 rounded-full border border-[#faf9f5]"
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
          <span className="type-mono-xs text-[var(--fg-subtle)]">
            CATEGORY · {games.length} PLAYABLE
          </span>
        </div>
        <h1 className="type-heading-xl">{meta.name}</h1>
        <p className="type-body text-[var(--fg-muted)] mt-2 max-w-xl">{meta.tagline}</p>
      </div>

      <CategoryLibraryClient category={meta} games={games} />

      {upcoming.length > 0 && (
        <div className="pt-4">
          <UpcomingGamesSection items={upcoming} id="upcoming-category" heading={`Coming Soon in ${meta.shortName}`} compact />
        </div>
      )}

      {/* Sibling categories */}
      <section className="pt-8 border-t border-[var(--line)]">
        <p className="type-mono-xs text-[var(--fg-subtle)] mb-3">OTHER CATEGORIES</p>
        <div className="flex flex-wrap gap-2">
          {CATEGORY_LIST.filter((c) => c.id !== meta.id).map((c) => (
            <Link
              key={c.id}
              href={`/games/category/${c.slug}`}
              className="h-8 px-3.5 rounded-full bg-[var(--bg-card)] border border-[var(--line)] hover:border-[var(--fg-ink)] inline-flex items-center type-caption transition-colors"
            >
              {c.shortName}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
