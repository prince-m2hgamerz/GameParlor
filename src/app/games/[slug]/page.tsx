import React from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ChevronDown, Keyboard, Play } from "lucide-react";
import { getGameMeta, GAMES_LIST } from "@/games/registry";
import { GameArtwork } from "@/components/artwork/GameArtwork";
import { ButtonLink, CodeChip, SpecRow } from "@/components/design-system";

export function generateStaticParams() {
  return GAMES_LIST.map((g) => ({ slug: g.slug }));
}

export default async function GameInfoPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const game = getGameMeta(slug);
  if (!game) notFound();

  const sameCategory = GAMES_LIST.filter((g) => g.slug !== game.slug && g.category === game.category);
  const filler = GAMES_LIST.filter((g) => g.slug !== game.slug && g.category !== game.category && g.popular);
  const related = [...sameCategory, ...filler].slice(0, 4);

  return (
    <div className="editorial-container pt-8 sm:pt-12 pb-16">
      <div className="flex items-center gap-2 type-caption text-[var(--fg-muted)] mb-6">
        <Link href="/games" className="hover:text-[var(--fg-ink)] inline-flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Games
        </Link>
        <span>/</span>
        <Link href={`/games/category/${game.category}`} className="hover:text-[var(--fg-ink)]">
          {game.categoryLabel}
        </Link>
      </div>

      {/* Split Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-4 max-w-sm">
          <GameArtwork slug={game.slug} aspect="square" />
        </div>

        <div className="lg:col-span-8">
          <p className="type-mono-xs text-[var(--fg-subtle)]">
            {game.categoryLabel} · {game.subcategory} · {game.difficultyLabel} · {game.estimatedMinutes}
          </p>
          <h1 className="type-display-sans mt-2">{game.name}</h1>
          <p className="type-body text-[var(--fg-muted)] mt-2 max-w-xl">{game.description}</p>

          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href={`/games/${game.slug}/play`} variant="primary">
              <Play className="w-3.5 h-3.5 fill-current" /> Play now
            </ButtonLink>
            {game.engineKind === "board-engine" && (
              <ButtonLink href={`/play?game=${game.slug}`} variant="secondary">
                Online room
              </ButtonLink>
            )}
          </div>

          {/* Controls & Quick Tutorial Card */}
          <div className="mt-7 rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4 sm:p-5 space-y-3">
            <div className="flex items-start gap-2.5">
              <Keyboard className="w-4 h-4 mt-0.5 shrink-0 text-[var(--fg-ink)]" />
              <div>
                <p className="type-mono-xs text-[var(--fg-subtle)]">CONTROLS</p>
                <p className="type-body-sm mt-0.5">{game.controlsHint}</p>
              </div>
            </div>
            <div className="pt-3 border-t border-[var(--line)]">
              <p className="type-mono-xs text-[var(--fg-subtle)] mb-2">HOW TO START</p>
              <ol className="space-y-1 list-decimal pl-5 type-caption text-[var(--fg-ink)]">
                {game.quickSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
          </div>

          <div className="mt-7 border-b border-[var(--line)]">
            <SpecRow label="Players" value={game.playerCounts.map((c) => `${c}P`).join(" / ")} />
            <SpecRow label="Modes" value={game.modes.map((m) => m.toUpperCase()).join(" · ")} />
            {game.aiDifficulties.length > 0 && (
              <SpecRow
                label="AI Levels"
                value={
                  <span className="inline-flex flex-wrap gap-1 justify-end">
                    {game.aiDifficulties.map((d) => (
                      <CodeChip key={d}>{d}</CodeChip>
                    ))}
                  </span>
                }
              />
            )}
          </div>

          {/* Collapsible concise rules */}
          <div className="mt-7 border-b border-[var(--line)]">
            <p className="type-mono-xs text-[var(--fg-subtle)] mb-2">RULES</p>
            {game.rules.map((section, idx) => (
              <details
                key={section.title}
                open={idx === 0}
                className="group border-t border-[var(--line)] py-3"
              >
                <summary className="flex items-center justify-between cursor-pointer list-none type-title-sm">
                  <span>{section.title}</span>
                  <ChevronDown className="w-4 h-4 opacity-60 transition-transform group-open:rotate-180" />
                </summary>
                <p className="type-body-sm text-[var(--fg-muted)] mt-2">{section.body}</p>
                {section.bullets && (
                  <ul className="mt-2 space-y-1 list-disc pl-5 type-caption text-[var(--fg-ink)]">
                    {section.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                )}
              </details>
            ))}
          </div>
        </div>
      </div>

      {/* More Games Row */}
      <section className="mt-14 pt-8 border-t border-[var(--line)]">
        <p className="type-mono-xs text-[var(--fg-subtle)] mb-4">MORE TO PLAY</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {related.map((rg) => (
            <Link
              key={rg.slug}
              href={`/games/${rg.slug}/play`}
              className="group rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] overflow-hidden hover:border-[var(--fg-ink)] transition-colors"
            >
              <GameArtwork slug={rg.slug} aspect="wide" className="border-0 rounded-none" />
              <div className="px-3 py-2.5 flex items-center justify-between">
                <div className="min-w-0">
                  <span className="type-caption-strong block truncate">{rg.shortName}</span>
                  <span className="type-micro text-[var(--fg-subtle)] block truncate">{rg.categoryLabel}</span>
                </div>
                <span className="type-mono-xs text-[var(--fg-muted)] shrink-0">PLAY</span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
