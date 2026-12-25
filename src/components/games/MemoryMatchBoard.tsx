"use client";

import React, { useEffect } from "react";
import type { MemoryMove, MemoryState } from "@/games/memory-match/engine";
import { cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

const PALETTE = ["#b94a3e", "#2e4a62", "#4d7c58", "#c98b44", "#6e5c82", "#3d6b99"];

function CardGlyph({ symbolId }: { symbolId: number }) {
  const color = PALETTE[symbolId % PALETTE.length];
  const shape = symbolId % 6;
  const ring = Math.floor(symbolId / 6);

  return (
    <svg viewBox="0 0 60 60" className="w-[62%] h-[62%]">
      {ring === 1 && <circle cx="30" cy="30" r="24" fill="none" stroke={color} strokeWidth="2" strokeDasharray="3 3" />}
      {ring === 2 && <rect x="6" y="6" width="48" height="48" rx="6" fill="none" stroke={color} strokeWidth="2" />}
      {shape === 0 && <circle cx="30" cy="30" r="13" fill={color} />}
      {shape === 1 && <polygon points="30,14 46,44 14,44" fill={color} />}
      {shape === 2 && <rect x="17" y="17" width="26" height="26" rx="3" fill={color} />}
      {shape === 3 && <polygon points="30,12 46,30 30,48 14,30" fill={color} />}
      {shape === 4 && (
        <g stroke={color} strokeWidth="5" strokeLinecap="round">
          <line x1="17" y1="30" x2="43" y2="30" />
          <line x1="30" y1="17" x2="30" y2="43" />
        </g>
      )}
      {shape === 5 && (
        <polygon points="30,12 35,24 48,25 38,34 41,47 30,40 19,47 22,34 12,25 25,24" fill={color} />
      )}
    </svg>
  );
}

export function MemoryMatchBoard({
  state,
  canAct,
  onMove,
  onAnimationChange,
}: {
  state: MemoryState;
  canAct: boolean;
  onMove: (move: MemoryMove) => void;
  onAnimationChange?: (animating: boolean) => void;
}) {
  useEffect(() => {
    if (!state.pendingMismatch || !canAct) {
      onAnimationChange?.(false);
      return;
    }
    onAnimationChange?.(true);
    const t = window.setTimeout(() => {
      onMove({ type: "hide_mismatch" });
      onAnimationChange?.(false);
    }, 900);
    return () => clearTimeout(t);
  }, [state.pendingMismatch, canAct, onMove, onAnimationChange]);

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      <div className="w-full max-w-[580px] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {state.players.map((p, idx) => (
            <div
              key={p.id}
              className={cx(
                "rounded-[10px] px-4 py-2 border flex items-center gap-2.5 transition-colors",
                state.phase === "playing" && state.turnIndex === idx
                  ? "bg-[var(--bg-strong)] border-[var(--fg-ink)]"
                  : "bg-[var(--bg-card)] border-[var(--line)]"
              )}
            >
              <span className="type-caption-strong">{p.name}</span>
              <span className="type-title-sm">{state.scores[p.id] ?? 0}</span>
            </div>
          ))}
        </div>
        <span className="type-mono-xs text-[var(--fg-subtle)]">
          {state.gridSize.toUpperCase()} · ATTEMPTS {state.attemptsCount}
        </span>
      </div>

      {/* 3D Perspective Card Flip Grid */}
      <div
        className="w-full max-w-[580px] grid gap-2 sm:gap-2.5"
        style={{
          gridTemplateColumns: `repeat(${state.cols}, minmax(0, 1fr))`,
        }}
      >
        {state.cards.map((card) => {
          const isOpen = card.matched || state.flippedIndices.includes(card.index);
          const clickable = canAct && !state.pendingMismatch && !isOpen && state.phase === "playing";
          return (
            <button
              key={card.index}
              type="button"
              disabled={!clickable}
              onClick={() => {
                sfx.flip();
                onMove({ type: "flip", index: card.index });
              }}
              aria-label={isOpen ? `Card ${card.index + 1} revealed` : `Hidden card ${card.index + 1}`}
              className={cx(
                "relative aspect-square [perspective:700px] bg-transparent border-0 p-0 touch-game",
                clickable ? "cursor-pointer" : "cursor-default"
              )}
            >
              <div
                className={cx(
                  "relative w-full h-full preserve-3d transition-transform duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  isOpen && "rotate-y-180"
                )}
              >
                {/* Cover (diamond-lattice card back shown when face-down) */}
                <div className="absolute inset-0 backface-hidden rounded-[10px] card-back-pattern border border-[#141413] hover:brightness-110 flex items-center justify-center transition-all">
                  <span className="w-5 h-5 rounded-full border border-[#faf9f5]/45 bg-[#1f3347]/80 flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#e6c77a]/85" />
                  </span>
                </div>

                {/* Face (linen revealed side) */}
                <div
                  className={cx(
                    "absolute inset-0 backface-hidden rotate-y-180 rounded-[10px] border flex items-center justify-center transition-colors",
                    card.matched
                      ? "bg-[var(--bg-strong)] border-[var(--line-strong)] opacity-90"
                      : "card-linen border-[#141413]"
                  )}
                >
                  {card.symbolId >= 0 && <CardGlyph symbolId={card.symbolId} />}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <p className="type-caption text-[var(--fg-muted)]">{state.lastEvent}</p>
    </div>
  );
}
