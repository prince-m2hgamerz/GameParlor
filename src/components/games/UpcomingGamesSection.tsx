import React from "react";
import Link from "next/link";
import { CalendarClock, Clock, Hammer, Users } from "lucide-react";
import type { UpcomingGameMeta, UpcomingStatus } from "@/games/types";
import { UpcomingArtwork } from "@/components/artwork/GameArtwork";
import { cx } from "@/components/design-system";

const STATUS_META: Record<UpcomingStatus, { label: string; style: string; icon: React.ComponentType<{ className?: string }> }> = {
  in_development: {
    label: "In Development",
    style: "bg-[#141413] text-[#faf9f5] border-[#141413]",
    icon: Hammer,
  },
  upcoming: {
    label: "Upcoming",
    style: "bg-[#e8e6dc] text-[#141413] border-[#c2c0b6]",
    icon: CalendarClock,
  },
  coming_soon: {
    label: "Coming Soon",
    style: "bg-[#faf9f5] text-[#5e5d59] border-[#c2c0b6] border-dashed",
    icon: Clock,
  },
};

export function UpcomingGamesSection({
  items,
  id = "upcoming",
  heading = "Upcoming Games",
  compact = false,
}: {
  items: UpcomingGameMeta[];
  id?: string;
  heading?: string;
  compact?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <section id={id} className="scroll-mt-24">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-[var(--line)]">
        <div>
          <p className="type-mono-xs text-[var(--fg-subtle)]">ROADMAP · NOT YET PLAYABLE</p>
          <h2 className="type-heading-lg mt-1">{heading}</h2>
        </div>
        <span className="type-mono-xs text-[var(--fg-muted)]">
          {items.length} PLANNED {items.length === 1 ? "TITLE" : "TITLES"}
        </span>
      </div>

      <div
        className={cx(
          "grid gap-4 mt-6",
          compact
            ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
            : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
        )}
      >
        {items.map((item) => {
          const st = STATUS_META[item.status];
          const Icon = st.icon;
          return (
            <article
              key={item.id}
              className="rounded-[12px] bg-[#f5f4ed] border border-dashed border-[#c2c0b6] p-3 flex flex-col gap-3"
            >
              <div className="relative">
                <UpcomingArtwork item={item} />
                <span
                  className={cx(
                    "absolute top-2 left-2 h-6 px-2.5 rounded-full border inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider",
                    st.style
                  )}
                >
                  <Icon className="w-3 h-3" />
                  {st.label}
                </span>
              </div>

              <div className="flex flex-col flex-1 justify-between gap-2 px-0.5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="type-title-sm">{item.name}</h3>
                    <span className="type-mono-xs text-[var(--fg-subtle)] shrink-0">
                      {item.targetRelease}
                    </span>
                  </div>
                  <Link
                    href={`/games/category/${item.category}`}
                    className="type-micro text-[var(--fg-muted)] hover:underline underline-offset-4 inline-block mt-0.5"
                  >
                    {item.categoryLabel} · {item.subcategory}
                  </Link>
                  <p className="type-caption text-[var(--fg-muted)] mt-2 leading-snug">
                    {item.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-dashed border-[#d4d2c7] type-mono-xs text-[var(--fg-subtle)]">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3" /> {item.playerCounts}
                  </span>
                  <span>PLANNED</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
