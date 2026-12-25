"use client";

import React, { useMemo, useState } from "react";
import type { CategoryMeta, GameMetadata } from "@/games/types";
import { GameCard } from "@/components/games/GameCard";
import { SelectFilter, cx } from "@/components/design-system";

type SortKey = "featured" | "popular" | "quickest" | "az";

export function CategoryLibraryClient({
  category,
  games,
}: {
  category: CategoryMeta;
  games: GameMetadata[];
}) {
  const [sub, setSub] = useState("all");
  const [sort, setSort] = useState<SortKey>("featured");

  const visible = useMemo(() => {
    const base = sub === "all" ? games : games.filter((g) => g.subcategory === sub);
    const copy = [...base];
    if (sort === "popular") return copy.sort((a, b) => Number(b.popular) - Number(a.popular) || a.name.localeCompare(b.name));
    if (sort === "quickest") return copy.sort((a, b) => a.durationSortMinutes - b.durationSortMinutes);
    if (sort === "az") return copy.sort((a, b) => a.name.localeCompare(b.name));
    return copy.sort((a, b) => Number(b.featured) - Number(a.featured) || Number(b.popular) - Number(a.popular));
  }, [games, sub, sort]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--line)]">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSub("all")}
            className={cx(
              "h-8 px-3.5 rounded-full type-caption whitespace-nowrap shrink-0 cursor-pointer border",
              sub === "all"
                ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] border-[var(--fg-ink)]"
                : "bg-[var(--bg-card)] border-[var(--line)] hover:bg-[var(--bg-strong)]"
            )}
          >
            All ({games.length})
          </button>
          {category.subcategories.map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => setSub(sc)}
              className={cx(
                "h-8 px-3.5 rounded-full type-caption whitespace-nowrap shrink-0 cursor-pointer border",
                sub === sc
                  ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] border-[var(--fg-ink)]"
                  : "bg-[var(--bg-card)] border-[var(--line)] hover:bg-[var(--bg-strong)]"
              )}
            >
              {sc}
            </button>
          ))}
        </div>

        <SelectFilter
          label="Sort"
          value={sort}
          onChange={(v) => setSort(v as SortKey)}
          options={[
            { value: "featured", label: "Featured" },
            { value: "popular", label: "Popular" },
            { value: "quickest", label: "Quickest" },
            { value: "az", label: "A–Z" },
          ]}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {visible.map((game) => (
          <GameCard key={game.slug} game={game} variant="detailed" />
        ))}
      </div>
    </div>
  );
}
