"use client";

import React, { useMemo, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Play, Flame } from "lucide-react";
import { CATEGORY_LIST, GAMES_LIST } from "@/games/registry";
import type { GameMetadata } from "@/games/types";
import { GameArtwork } from "@/components/artwork/GameArtwork";
import { GameCard } from "@/components/games/GameCard";
import {
  SearchField,
  SelectFilter,
  SectionCountBar,
  EmptyState,
  cx,
} from "@/components/design-system";

type SortKey = "featured" | "popular" | "newest" | "quickest" | "az";

function sortGames(list: GameMetadata[], sort: SortKey): GameMetadata[] {
  const copy = [...list];
  if (sort === "popular") return copy.sort((a, b) => Number(b.popular) - Number(a.popular) || Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name));
  if (sort === "newest") return copy.sort((a, b) => Number(b.recentlyAdded) - Number(a.recentlyAdded) || a.name.localeCompare(b.name));
  if (sort === "quickest") return copy.sort((a, b) => a.durationSortMinutes - b.durationSortMinutes || a.name.localeCompare(b.name));
  if (sort === "az") return copy.sort((a, b) => a.name.localeCompare(b.name));
  return copy.sort((a, b) => Number(b.featured) - Number(a.featured) || Number(b.popular) - Number(a.popular));
}

function GamesLibraryContent() {
  const params = useSearchParams();
  const [search, setSearch] = useState(params.get("q") || "");
  const [category, setCategory] = useState(params.get("category") || "all");
  const [subcategory, setSubcategory] = useState("all");
  const [players, setPlayers] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const [mode, setMode] = useState("all");
  const [sort, setSort] = useState<SortKey>("featured");
  const [view, setView] = useState("grid");

  const subcategoryOptions = useMemo(() => {
    const source =
      category === "all"
        ? CATEGORY_LIST.flatMap((c) => c.subcategories)
        : CATEGORY_LIST.find((c) => c.id === category)?.subcategories || [];
    return Array.from(new Set(source));
  }, [category]);

  const isDefaultGrouped =
    category === "all" &&
    subcategory === "all" &&
    players === "all" &&
    difficulty === "all" &&
    mode === "all" &&
    sort === "featured" &&
    !search.trim() &&
    view === "grid";

  const filtered = useMemo(() => {
    const base = GAMES_LIST.filter((g) => {
      if (category !== "all" && g.category !== category) return false;
      if (subcategory !== "all" && g.subcategory !== subcategory) return false;
      if (difficulty !== "all" && g.difficultyLabel.toLowerCase() !== difficulty) return false;
      if (players !== "all" && !g.playerCounts.includes(Number(players))) return false;
      if (mode !== "all" && !g.modes.includes(mode as never)) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${g.name} ${g.categoryLabel} ${g.subcategory} ${g.tagline} ${(g.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortGames(base, sort);
  }, [category, subcategory, difficulty, players, mode, search, sort]);

  function resetAll() {
    setSearch("");
    setCategory("all");
    setSubcategory("all");
    setPlayers("all");
    setDifficulty("all");
    setMode("all");
    setSort("featured");
  }

  return (
    <div className="editorial-container pt-8 sm:pt-12 pb-16 space-y-10">
      {/* Header + Quick Category Chips */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="type-mono-xs text-[var(--fg-subtle)]">{GAMES_LIST.length} PLAYABLE · {CATEGORY_LIST.length} CATEGORIES</p>
            <h1 className="type-heading-xl mt-1">Game Library</h1>
          </div>
          <Link href="/games/category/troll-ragebait" className="type-caption inline-flex items-center gap-1.5 px-3 h-8 rounded-full bg-[var(--bg-card)] border border-[var(--line)] hover:border-[var(--fg-ink)] transition-colors">
            <Flame className="w-3.5 h-3.5 text-[#b94a3e]" /> Troll & Ragebait ({GAMES_LIST.filter((g) => g.category === "troll-ragebait").length})
          </Link>
        </div>

        <div role="group" aria-label="Game categories" className="flex gap-2 overflow-x-auto no-scrollbar pb-1 min-w-0">
          <button
            type="button"
            aria-pressed={category === "all"}
            onClick={() => { setCategory("all"); setSubcategory("all"); }}
            className={cx(
              "h-9 px-3.5 rounded-full type-caption whitespace-nowrap shrink-0 cursor-pointer border transition-all active:scale-[0.98]",
              category === "all"
                ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] border-[var(--fg-ink)]"
                : "bg-[var(--bg-card)] border-[var(--line)] hover:bg-[var(--bg-strong)] hover:border-[var(--line-strong)]"
            )}
          >
            All ({GAMES_LIST.length})
          </button>
          {CATEGORY_LIST.map((c) => {
            const count = GAMES_LIST.filter((g) => g.category === c.id).length;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={category === c.id}
                onClick={() => { setCategory(c.id); setSubcategory("all"); }}
                className={cx(
                  "h-9 px-3.5 rounded-full type-caption whitespace-nowrap shrink-0 cursor-pointer border transition-all active:scale-[0.98]",
                  category === c.id
                    ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] border-[var(--fg-ink)]"
                    : "bg-[var(--bg-card)] border-[var(--line)] hover:bg-[var(--bg-strong)] hover:border-[var(--line-strong)]"
                )}
              >
                {c.shortName} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters + Sort + Search Bar */}
      <SectionCountBar
        count={filtered.length}
        noun={filtered.length === 1 ? "GAME" : "GAMES"}
        right={
          <div className="w-full min-w-0 sm:w-auto grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <SelectFilter
              label="Subcategory"
              value={subcategory}
              onChange={setSubcategory}
              options={[
                { value: "all", label: "Subcategory" },
                ...subcategoryOptions.map((s) => ({ value: s, label: s })),
              ]}
              className="w-full sm:w-auto"
            />
            <SelectFilter
              label="Players"
              value={players}
              onChange={setPlayers}
              options={[
                { value: "all", label: "Players" },
                { value: "1", label: "1P Solo" },
                { value: "2", label: "2P" },
                { value: "3", label: "3P" },
                { value: "4", label: "4P" },
              ]}
              className="w-full sm:w-auto"
            />
            <SelectFilter
              label="Difficulty"
              value={difficulty}
              onChange={setDifficulty}
              options={[
                { value: "all", label: "Difficulty" },
                { value: "accessible", label: "Accessible" },
                { value: "intermediate", label: "Intermediate" },
                { value: "deep", label: "Deep" },
              ]}
              className="w-full sm:w-auto"
            />
            <SelectFilter
              label="Mode"
              value={mode}
              onChange={setMode}
              options={[
                { value: "all", label: "Mode" },
                { value: "solo", label: "Solo" },
                { value: "ai", label: "vs AI" },
                { value: "local", label: "Local" },
                { value: "online", label: "Online" },
              ]}
              className="w-full sm:w-auto"
            />
            <SelectFilter
              label="Sort"
              value={sort}
              onChange={(v) => setSort(v as SortKey)}
              options={[
                { value: "featured", label: "Featured" },
                { value: "popular", label: "Popular" },
                { value: "newest", label: "Newest" },
                { value: "quickest", label: "Quickest" },
                { value: "az", label: "A–Z" },
              ]}
              className="w-full sm:w-auto"
            />
            <SelectFilter
              label="View"
              value={view}
              onChange={setView}
              options={[
                { value: "grid", label: "Grid" },
                { value: "table", label: "List" },
              ]}
              className="w-full sm:w-auto"
            />
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search games..."
              className="col-span-2 sm:col-span-1"
            />
          </div>
        }
      />

      {/* Library Content */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No matching games"
          description={`Clear filters to see all ${GAMES_LIST.length} playable games.`}
          action={
            <button
              type="button"
              onClick={resetAll}
              className="h-9 px-6 rounded-[10px] bg-[var(--fg-ink)] text-[var(--bg-canvas)] type-body cursor-pointer"
            >
              Reset filters
            </button>
          }
        />
      ) : isDefaultGrouped ? (
        <div className="space-y-12">
          {CATEGORY_LIST.map((cat) => {
            const items = GAMES_LIST.filter((g) => g.category === cat.id);
            return (
              <section key={cat.id} className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2 pb-3 border-b border-[var(--line)]">
                  <div>
                    <h2 className="type-heading-sm">{cat.name}</h2>
                    <p className="type-caption text-[var(--fg-muted)]">{cat.tagline}</p>
                  </div>
                  <Link
                    href={`/games/category/${cat.slug}`}
                    className="type-caption-strong inline-flex items-center gap-1 text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
                  >
                    View category <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
                  {items.map((game) => (
                    <GameCard key={game.slug} game={game} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : view === "grid" ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
          {filtered.map((game) => (
            <GameCard key={game.slug} game={game} variant="detailed" />
          ))}
        </div>
      ) : (
        <div className="divide-y divide-[var(--line)] border-b border-[var(--line)]">
          {filtered.map((game) => (
            <div key={game.slug} className="py-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 shrink-0">
                  <GameArtwork slug={game.slug} aspect="square" />
                </div>
                <div className="min-w-0">
                  <Link href={`/games/${game.slug}`} className="type-title-sm hover:underline truncate block">
                    {game.name}
                  </Link>
                  <span className="type-mono-xs text-[var(--fg-subtle)] block truncate">
                    {game.categoryLabel} · {game.subcategory} · {game.playerCounts.join("/")}P · {game.difficultyLabel} · {game.estimatedMinutes}
                  </span>
                </div>
              </div>
              <Link
                href={`/games/${game.slug}/play`}
                className="h-8 px-4 rounded-full bg-[var(--fg-ink)] text-[var(--bg-canvas)] inline-flex items-center gap-1.5 type-caption shrink-0"
              >
                <Play className="w-3 h-3 fill-current" /> Play
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function GamesLibraryPage() {
  return (
    <Suspense fallback={<div className="editorial-container py-20 type-caption text-[var(--fg-muted)]">Loading library...</div>}>
      <GamesLibraryContent />
    </Suspense>
  );
}
