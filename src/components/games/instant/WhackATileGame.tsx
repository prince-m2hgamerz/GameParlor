"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Play, RotateCcw, Star, X } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

type TileKind = "empty" | "normal" | "gold" | "decoy";

const ROUND_SECONDS = 30;

export function WhackATileGame() {
  const [tiles, setTiles] = useState<TileKind[]>(() => Array(9).fill("empty"));
  const [phase, setPhase] = useState<"idle" | "playing" | "gameover">("idle");
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [lastPop, setLastPop] = useState<{ idx: number; label: string; good: boolean } | null>(null);
  const scoreRef = useRef(0);
  const timeRef = useRef(ROUND_SECONDS);
  const startedAtRef = useRef(0);
  const spawnTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const saved = Number(window.localStorage.getItem("parlor-whack-best") || "0");
    if (saved) setBest(saved);
  }, []);

  const stopSpawn = useCallback(() => {
    if (spawnTimerRef.current !== null) {
      window.clearTimeout(spawnTimerRef.current);
      spawnTimerRef.current = null;
    }
  }, []);

  const scheduleNext = useCallback(() => {
    stopSpawn();
    const elapsed = ROUND_SECONDS - timeRef.current;
    const delay = Math.max(460, 920 - elapsed * 14);

    spawnTimerRef.current = window.setTimeout(() => {
      if (timeRef.current <= 0) return;
      const next: TileKind[] = Array(9).fill("empty");
      const count = elapsed > 14 && Math.random() < 0.45 ? 2 : 1;
      const used = new Set<number>();

      for (let i = 0; i < count; i++) {
        let idx = Math.floor(Math.random() * 9);
        while (used.has(idx)) idx = Math.floor(Math.random() * 9);
        used.add(idx);
        const r = Math.random();
        next[idx] = r < 0.18 ? "gold" : r < 0.36 ? "decoy" : "normal";
      }
      setTiles(next);
      scheduleNext();
    }, delay);
  }, [stopSpawn]);

  useEffect(() => {
    if (phase !== "playing") return;
    const interval = window.setInterval(() => {
      timeRef.current -= 1;
      setTimeLeft(timeRef.current);
      if (timeRef.current <= 0) {
        stopSpawn();
        setTiles(Array(9).fill("empty"));
        setPhase("gameover");
        const finalScore = scoreRef.current;
        setBest((prev) => {
          const nextBest = Math.max(prev, finalScore);
          window.localStorage.setItem("parlor-whack-best", String(nextBest));
          return nextBest;
        });
        if (finalScore >= 15) sfx.win();
        else sfx.move();
        saveLocalMatch({
          gameId: "whack-a-tile",
          mode: "local",
          opponentLabel: `${finalScore} pts`,
          result: finalScore >= 15 ? "win" : "loss",
          durationMs: Date.now() - startedAtRef.current,
          movesCount: finalScore,
          endedAt: Date.now(),
        });
      }
    }, 1000);
    return () => {
      window.clearInterval(interval);
      stopSpawn();
    };
  }, [phase, stopSpawn]);

  function startGame() {
    stopSpawn();
    scoreRef.current = 0;
    timeRef.current = ROUND_SECONDS;
    startedAtRef.current = Date.now();
    setScore(0);
    setStreak(0);
    setTimeLeft(ROUND_SECONDS);
    setLastPop(null);
    setTiles(Array(9).fill("empty"));
    setPhase("playing");
    scheduleNext();
  }

  function hitTile(idx: number) {
    if (phase !== "playing") return;
    const kind = tiles[idx];
    if (kind === "empty") {
      setStreak(0);
      return;
    }

    const next = [...tiles];
    next[idx] = "empty";
    setTiles(next);

    if (kind === "decoy") {
      scoreRef.current = Math.max(0, scoreRef.current - 2);
      setScore(scoreRef.current);
      setStreak(0);
      setLastPop({ idx, label: "-2", good: false });
      sfx.invalid();
    } else {
      const nextStreak = streak + 1;
      const base = kind === "gold" ? 3 : 1;
      const bonus = nextStreak >= 5 ? 1 : 0;
      const gain = base + bonus;
      scoreRef.current += gain;
      setScore(scoreRef.current);
      setStreak(nextStreak);
      setLastPop({ idx, label: `+${gain}`, good: true });
      if (kind === "gold") sfx.capture();
      else sfx.place();
    }
    window.setTimeout(() => setLastPop((p) => (p?.idx === idx ? null : p)), 360);
  }

  return (
    <div className="w-full max-w-[400px] mx-auto flex flex-col items-center gap-4">
      <div className="w-full grid grid-cols-3 gap-2">
        <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3 py-2 text-center">
          <div className="type-mono-xs text-[var(--fg-subtle)]">SCORE</div>
          <div className="type-title-sm">{score}</div>
        </div>
        <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3 py-2 text-center">
          <div className="type-mono-xs text-[var(--fg-subtle)]">TIME</div>
          <div className={cx("type-title-sm", timeLeft <= 5 && phase === "playing" && "text-[#b94a3e]")}>{timeLeft}s</div>
        </div>
        <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3 py-2 text-center">
          <div className="type-mono-xs text-[var(--fg-subtle)]">BEST</div>
          <div className="type-title-sm">{best}</div>
        </div>
      </div>

      {/* Legend chips */}
      <div className="flex flex-wrap items-center justify-center gap-2 type-mono-xs text-[var(--fg-muted)]">
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-[#c85a3a]" /> +1</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-[#d4a63a]" /> +3</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-[#30302e]" /> -2 AVOID</span>
        {streak >= 5 && <span className="px-2 py-0.5 rounded-full bg-[#e4c99a] text-[#141413]">HOT +1 BONUS</span>}
      </div>

      {/* 3×3 Reflex Grid */}
      <div className="relative w-full aspect-square rounded-[14px] bg-[#e8e6dc] border-2 border-[#141413] p-3 grid grid-cols-3 gap-3 select-none">
        {tiles.map((kind, idx) => (
          <button
            key={idx}
            type="button"
            onPointerDown={() => hitTile(idx)}
            aria-label={kind === "empty" ? `Tile ${idx + 1}` : `${kind} tile`}
            className={cx(
              "relative rounded-[12px] border-2 flex items-center justify-center transition-all duration-100 cursor-pointer active:scale-95",
              kind === "empty" && "bg-[#f5f4ed] border-[#c2c0b6]",
              kind === "normal" && "bg-[#c85a3a] border-[#141413] text-[#faf9f5] animate-disc-pop",
              kind === "gold" && "bg-[#d4a63a] border-[#141413] text-[#141413] animate-disc-pop",
              kind === "decoy" && "bg-[#30302e] border-[#141413] text-[#faf9f5] animate-disc-pop"
            )}
          >
            {kind === "gold" && <Star className="w-7 h-7 fill-current" />}
            {kind === "normal" && <span className="w-6 h-6 rounded-full bg-[#faf9f5]" />}
            {kind === "decoy" && <X className="w-7 h-7" />}

            {lastPop?.idx === idx && (
              <span
                className={cx(
                  "absolute -top-2 type-mono-xs font-bold px-1.5 py-0.5 rounded-full pointer-events-none",
                  lastPop.good ? "bg-[#4d7c58] text-[#faf9f5]" : "bg-[#b94a3e] text-[#faf9f5]"
                )}
              >
                {lastPop.label}
              </span>
            )}
          </button>
        ))}

        {(phase === "idle" || phase === "gameover") && (
          <div className="absolute inset-0 bg-[#141413]/82 text-[#faf9f5] rounded-[12px] flex flex-col items-center justify-center gap-3 p-6 text-center">
            <h3 className="type-heading-lg">{phase === "gameover" ? `Final Score: ${score}` : "30-Second Reflex"}</h3>
            <p className="type-caption text-[#b0aea5]">
              {phase === "gameover" ? `Best score: ${best}` : "Tap terracotta (+1) and gold (+3). Dodge dark X tiles (-2)."}
            </p>
            <Button variant="light" onClick={startGame}>
              {phase === "gameover" ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              {phase === "gameover" ? "Play again" : "Start round"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
