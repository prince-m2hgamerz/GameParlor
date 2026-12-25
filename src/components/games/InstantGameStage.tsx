"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Keyboard, Volume2, VolumeX } from "lucide-react";
import { getGameMeta } from "@/games/registry";
import type { InstantGameSlug } from "@/games/types";
import { InstantGameRenderer } from "./instant/InstantGameRenderer";
import { Button, Modal } from "@/components/design-system";
import { useSettingsStore } from "@/stores/settingsStore";

export function InstantGameStage({ slug }: { slug: InstantGameSlug }) {
  const meta = getGameMeta(slug);
  const soundMuted = useSettingsStore((s) => s.soundMuted);
  const toggleSound = useSettingsStore((s) => s.toggleSound);
  const [rulesOpen, setRulesOpen] = useState(false);

  if (!meta) return null;

  return (
    <div className="editorial-container pt-5 sm:pt-8 pb-12 sm:pb-16">
      {/* Compact Breadcrumb & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--line)]">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href={`/games/category/${meta.category}`}
            className="inline-flex items-center gap-1 type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)] whitespace-nowrap"
            title={`Browse ${meta.categoryLabel}`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{meta.categoryLabel}</span>
            <span className="sm:hidden">Back</span>
          </Link>
          <span className="text-[var(--line-strong)]">/</span>
          <h1 className="type-title-sm truncate">{meta.name}</h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button variant="small" onClick={() => setRulesOpen(true)} title="Open how-to-play guide">
            <BookOpen className="w-3.5 h-3.5" /> Rules
          </Button>
          <Button
            variant="icon"
            onClick={toggleSound}
            aria-label={soundMuted ? "Unmute sound" : "Mute sound"}
            title={soundMuted ? "Unmute sound" : "Mute sound"}
          >
            {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </Button>
        </div>
      </div>

      {/* First-time-friendly controls hint */}
      <div className="mt-4 mb-5 flex items-center gap-2 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 py-2 text-[var(--fg-muted)]">
        <Keyboard className="w-3.5 h-3.5 shrink-0 text-[var(--fg-ink)]" />
        <p className="type-caption leading-snug">{meta.controlsHint}</p>
      </div>

      {/* Game Surface */}
      <div className="w-full py-2 board-lock">
        <InstantGameRenderer slug={slug} />
      </div>

      {/* Rules & Quick Start Modal */}
      <Modal open={rulesOpen} onClose={() => setRulesOpen(false)} title={`How to play ${meta.name}`}>
        <div className="space-y-5">
          <div>
            <p className="type-mono-xs text-[var(--fg-subtle)] mb-2">QUICK START</p>
            <ol className="space-y-1.5 list-decimal pl-5 type-body-sm text-[var(--fg-ink)]">
              {meta.quickSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
          <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] p-3">
            <p className="type-mono-xs text-[var(--fg-subtle)] mb-1">CONTROLS</p>
            <p className="type-caption">{meta.controlsHint}</p>
          </div>
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {meta.rules.map((r) => (
              <div key={r.title} className="py-3">
                <p className="type-title-sm">{r.title}</p>
                <p className="type-body-sm text-[var(--fg-muted)] mt-1">{r.body}</p>
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <Link
              href={`/games/${meta.slug}`}
              className="type-caption underline underline-offset-4 text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
            >
              View full game page →
            </Link>
          </div>
        </div>
      </Modal>
    </div>
  );
}
