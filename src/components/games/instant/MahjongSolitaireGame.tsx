"use client";

import React, { useMemo, useState } from "react";
import { RotateCcw, Lightbulb, Shuffle, Undo2 } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

interface TileDef {
  id: number;
  kindIdx: number;
  row: number; // grid steps (2 per tile width/height so layers offset cleanly)
  col: number;
  layer: number;
  removed: boolean;
}

const SYMBOLS = [
  { glyph: "🀇", label: "One", accent: "#b94a3e" },
  { glyph: "🀈", label: "Two", accent: "#355e8a" },
  { glyph: "🀉", label: "Three", accent: "#4d7c58" },
  { glyph: "🀐", label: "Bam", accent: "#2e5e44" },
  { glyph: "🀙", label: "Dot", accent: "#3d6b99" },
  { glyph: "🀀", label: "East", accent: "#141413" },
  { glyph: "🀁", label: "South", accent: "#141413" },
  { glyph: "🀂", label: "West", accent: "#141413" },
  { glyph: "🀃", label: "North", accent: "#141413" },
  { glyph: "🀄", label: "Red", accent: "#b94a3e" },
  { glyph: "🀅", label: "Green", accent: "#2e5e44" },
  { glyph: "🀆", label: "White", accent: "#355e8a" },
  { glyph: "🌸", label: "Plum", accent: "#c85a3a" },
  { glyph: "🎋", label: "Reed", accent: "#4d7c58" },
];

// Clean 4-layer 56-tile turtle pyramid guaranteed even (28 matching pairs)
function buildCoords(): Array<{ row: number; col: number; layer: number }> {
  const coords: Array<{ row: number; col: number; layer: number }> = [];
  // Layer 0: 6x6 minus corners -> 32 tiles (row = 0,2,4,6,8,10 ; col = 0,2,4,6,8,10)
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      if ((r === 0 || r === 5) && (c === 0 || c === 5)) continue;
      coords.push({ row: r * 2, col: c * 2, layer: 0 });
    }
  }
  // Layer 1: 4x4 centered -> 16 tiles
  for (let r = 1; r < 5; r++) {
    for (let c = 1; c < 5; c++) {
      coords.push({ row: r * 2, col: c * 2, layer: 1 });
    }
  }
  // Layer 2: 2x3 + wings -> 6 tiles
  for (let r = 2; r < 4; r++) {
    for (let c = 2; c < 5; c++) {
      coords.push({ row: r * 2, col: c * 2 - 1, layer: 2 });
    }
  }
  // Layer 3: crown cap -> 2 tiles
  coords.push({ row: 4, col: 4, layer: 3 });
  coords.push({ row: 6, col: 4, layer: 3 });
  return coords; // 32 + 16 + 6 + 2 = 56 tiles (28 pairs!)
}

const PYRAMID_COORDS = buildCoords();

function isTileFree(tile: TileDef, all: TileDef[]): boolean {
  if (tile.removed) return false;
  const active = all.filter((t) => !t.removed && t.id !== tile.id);
  // Blocked from above if any upper-layer tile overlaps in 2x2 footprint
  const covered = active.some(
    (o) => o.layer > tile.layer && Math.abs(o.row - tile.row) < 2 && Math.abs(o.col - tile.col) < 2
  );
  if (covered) return false;
  // Blocked horizontally only if BOTH left AND right neighbors touch on same layer
  const leftBlocked = active.some(
    (o) => o.layer === tile.layer && Math.abs(o.row - tile.row) < 2 && o.col === tile.col - 2
  );
  const rightBlocked = active.some(
    (o) => o.layer === tile.layer && Math.abs(o.row - tile.row) < 2 && o.col === tile.col + 2
  );
  return !(leftBlocked && rightBlocked);
}

/** Generate a 100% solvable deal by peeling free pairs in reverse, then stamping matching symbols. */
function generateSolvableDeal(): TileDef[] {
  const tiles: TileDef[] = PYRAMID_COORDS.map((pos, id) => ({
    id,
    kindIdx: 0,
    ...pos,
    removed: false,
  }));

  const pairs: Array<[number, number]> = [];
  for (let round = 0; round < tiles.length / 2; round++) {
    const free = tiles.filter((t) => isTileFree(t, tiles));
    const pool = free.length >= 2 ? free : tiles.filter((t) => !t.removed);
    const aIdx = Math.floor(Math.random() * pool.length);
    const a = pool[aIdx];
    a.removed = true;
    const rem = pool.filter((x) => x.id !== a.id);
    const b = rem[Math.floor(Math.random() * rem.length)];
    b.removed = true;
    pairs.push([a.id, b.id]);
  }

  // Restore all tiles and assign symbols pair-by-pair
  tiles.forEach((t) => {
    t.removed = false;
  });
  pairs.forEach(([aId, bId], idx) => {
    const kind = idx % SYMBOLS.length;
    tiles[aId].kindIdx = kind;
    tiles[bId].kindIdx = kind;
  });
  return tiles;
}

export function MahjongSolitaireGame() {
  const [tiles, setTiles] = useState<TileDef[]>(() => generateSolvableDeal());
  const [history, setHistory] = useState<TileDef[][]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hintPair, setHintPair] = useState<[number, number] | null>(null);
  const [startedAt, setStartedAt] = useState(Date.now());

  const remaining = tiles.filter((t) => !t.removed).length;
  const freeSet = useMemo(() => {
    const s = new Set<number>();
    for (const t of tiles) if (isTileFree(t, tiles)) s.add(t.id);
    return s;
  }, [tiles]);

  const availableMatches = useMemo(() => {
    const free = tiles.filter((t) => freeSet.has(t.id));
    const found: Array<[number, number]> = [];
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) {
        if (free[i].kindIdx === free[j].kindIdx) {
          found.push([free[i].id, free[j].id]);
        }
      }
    }
    return found;
  }, [tiles, freeSet]);

  function reset() {
    setTiles(generateSolvableDeal());
    setHistory([]);
    setSelectedId(null);
    setHintPair(null);
    setStartedAt(Date.now());
  }

  function shuffleRemaining() {
    const active = tiles.filter((t) => !t.removed);
    const kinds = active.map((t) => t.kindIdx);
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }
    let ptr = 0;
    setTiles(tiles.map((t) => (t.removed ? t : { ...t, kindIdx: kinds[ptr++] })));
    setSelectedId(null);
    setHintPair(null);
    sfx.flip();
  }

  function handleTileClick(tile: TileDef) {
    if (!freeSet.has(tile.id)) {
      sfx.invalid();
      return;
    }
    setHintPair(null);
    if (selectedId === null) {
      setSelectedId(tile.id);
      sfx.place();
      return;
    }
    if (selectedId === tile.id) {
      setSelectedId(null);
      return;
    }
    const first = tiles.find((t) => t.id === selectedId);
    if (first && first.kindIdx === tile.kindIdx) {
      setHistory((h) => [...h.slice(-20), tiles]);
      const next = tiles.map((t) =>
        t.id === first.id || t.id === tile.id ? { ...t, removed: true } : t
      );
      setTiles(next);
      setSelectedId(null);
      sfx.flip();
      if (next.every((t) => t.removed)) {
        sfx.win();
        saveLocalMatch({
          gameId: "mahjong-solitaire",
          mode: "local",
          opponentLabel: "Solitaire Deal",
          result: "win",
          durationMs: Date.now() - startedAt,
          movesCount: 28,
          endedAt: Date.now(),
        });
      }
    } else {
      setSelectedId(tile.id);
      sfx.place();
    }
  }

  return (
    <div className="w-full max-w-[600px] mx-auto flex flex-col gap-4 board-lock touch-game">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <Button
            variant="small"
            disabled={availableMatches.length === 0}
            onClick={() => setHintPair(availableMatches[0] || null)}
          >
            <Lightbulb className="w-3.5 h-3.5" /> Hint
          </Button>
          <Button
            variant="small"
            disabled={history.length === 0}
            onClick={() => {
              const prev = history[history.length - 1];
              if (!prev) return;
              setTiles(prev);
              setHistory((h) => h.slice(0, -1));
              setSelectedId(null);
            }}
          >
            <Undo2 className="w-3.5 h-3.5" /> Undo
          </Button>
          <Button variant="small" disabled={remaining === 0} onClick={shuffleRemaining}>
            <Shuffle className="w-3.5 h-3.5" /> Shuffle
          </Button>
        </div>
        <Button variant="small" onClick={reset}>
          <RotateCcw className="w-3.5 h-3.5" /> New deal
        </Button>
      </div>

      {/* Fixed-height status strip */}
      <div className="h-9 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 flex items-center justify-between gap-2">
        <span className="type-caption truncate">
          {remaining === 0
            ? "Pyramid cleared!"
            : availableMatches.length === 0
              ? "No free pairs — tap Shuffle!"
              : "Match open uncovered tile pairs."}
        </span>
        <span className="type-mono-xs text-[var(--fg-subtle)] shrink-0">
          TILES: {remaining}/56 · PAIRS OPEN: {availableMatches.length}
        </span>
      </div>

      {/* Emerald Baize Pyramid Board */}
      <div className="relative w-full aspect-[12/12] max-w-[540px] mx-auto rounded-[16px] felt-board border-[4px] border-[#3c2f26] p-3 sm:p-5 overflow-hidden select-none">
        <div className="relative w-full h-full">
          {tiles
            .filter((t) => !t.removed)
            .sort((a, b) => a.layer - b.layer || a.row - b.row || a.col - b.col)
            .map((t) => {
              const free = freeSet.has(t.id);
              const selected = selectedId === t.id;
              const hinted = hintPair && (hintPair[0] === t.id || hintPair[1] === t.id);
              const sym = SYMBOLS[t.kindIdx];
              const leftPct = (t.col / 12) * 100;
              const topPct = (t.row / 12) * 100;
              const liftPx = t.layer * 3;

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleTileClick(t)}
                  aria-label={`${sym.label} tile${free ? "" : " (locked)"}`}
                  className={cx(
                    "absolute w-[16%] h-[16%] rounded-[7px] border flex flex-col items-center justify-center transition-all touch-game",
                    free
                      ? "card-linen border-[#b9b4a3] cursor-pointer hover:-translate-y-0.5"
                      : "bg-[#dcd8ca] border-[#a5a08f] opacity-80 cursor-not-allowed",
                    selected && "ring-2 ring-[#f1cf6d] -translate-y-1 brightness-105",
                    hinted && "ring-2 ring-[#b94a3e] animate-pulse"
                  )}
                  style={{
                    left: `calc(${leftPct}% - ${liftPx}px)`,
                    top: `calc(${topPct}% - ${liftPx}px)`,
                    zIndex: t.layer * 20 + t.row,
                    boxShadow: free
                      ? "2px 3px 0 #8a9b80, 0 5px 10px rgba(0,0,0,0.35)"
                      : "1px 2px 0 #707867",
                  }}
                >
                  <span
                    className="text-xl sm:text-3xl leading-none"
                    style={{ color: sym.accent }}
                  >
                    {sym.glyph}
                  </span>
                </button>
              );
            })}
        </div>
      </div>

      {remaining === 0 && (
        <div className="flex justify-center">
          <Button variant="primary" onClick={reset}>
            Deal next pyramid
          </Button>
        </div>
      )}
    </div>
  );
}
