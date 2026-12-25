"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, RotateCcw, BookOpen, Volume2, VolumeX, Trophy, Users, Cpu, Globe } from "lucide-react";
import { getGameMeta } from "@/games/registry";
import { getGameModule } from "@/games/all-engines";
import type { AIDifficulty, GameSlug, PlayerSeat, RecordedMove } from "@/games/types";
import { BoardRenderer } from "./BoardRenderer";
import { useAiRunner } from "./useGameAi";
import { Button, ButtonLink, Modal, cx } from "@/components/design-system";
import { useSettingsStore } from "@/stores/settingsStore";
import { useAuthStore } from "@/stores/authStore";
import { saveLocalMatch } from "@/lib/local-archive";
import { broadcastSync } from "@/hooks/useRealtimeSync";
import { sfx } from "@/lib/audio/sfx";

const SEAT_COLORS = ["#b94a3e", "#4f7c58", "#d4a63a", "#3d6b99"];

const CHESS_TIME_PRESETS = [
  { id: "none", label: "Unlimited", value: null },
  { id: "1+0", label: "1+0 Bullet", value: { initialMs: 60_000, incrementMs: 0 } },
  { id: "3+2", label: "3+2 Blitz", value: { initialMs: 180_000, incrementMs: 2_000 } },
  { id: "5+0", label: "5+0 Blitz", value: { initialMs: 300_000, incrementMs: 0 } },
  { id: "10+0", label: "10+0 Rapid", value: { initialMs: 600_000, incrementMs: 0 } },
  { id: "15+10", label: "15+10 Classical", value: { initialMs: 900_000, incrementMs: 10_000 } },
];

export function GameStage({ slug }: { slug: GameSlug }) {
  const router = useRouter();
  const meta = getGameMeta(slug);
  const mod = useMemo(() => getGameModule(slug), [slug]);
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const guestName = useAuthStore((s) => s.guestLocalName);
  const soundMuted = useSettingsStore((s) => s.soundMuted);
  const toggleSound = useSettingsStore((s) => s.toggleSound);

  const playerDisplayName = profile?.displayName || user?.displayName || guestName || "You";

  const [mode, setMode] = useState<"ai" | "local">("ai");
  const [playerCount, setPlayerCount] = useState<number>(meta?.playerCounts.includes(2) ? 2 : meta?.playerCounts[0] || 2);
  const [aiDifficulty, setAiDifficulty] = useState<AIDifficulty>(
    meta?.aiDifficulties.includes("medium") ? "medium" : meta?.aiDifficulties[0] || "easy"
  );
  const [variantConfig, setVariantConfig] = useState<Record<string, unknown>>(() => {
    if (slug === "tic-tac-toe") return { bestOf: 1 };
    if (slug === "ludo") return { threeSixesForfeit: true, bonusOnCapture: true, bonusOnFinish: true, safePairsBlock: false };
    if (slug === "checkers") return { variant: "american" };
    if (slug === "snakes-ladders") return { startRule: "square_1", finishRule: "exact_stay", bonusOnSix: true };
    if (slug === "backgammon") return { doublingCube: true };
    if (slug === "memory-match") return { gridSize: "4x4" };
    if (slug === "chess") return { timeControl: null };
    return {};
  });

  const [started, setStarted] = useState(false);
  const [state, setState] = useState<unknown>(null);
  const [stateHistory, setStateHistory] = useState<unknown[]>([]);
  const [moves, setMoves] = useState<RecordedMove[]>([]);
  const [startedAt, setStartedAt] = useState<number>(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [chessClocks, setChessClocks] = useState<Record<string, number>>({});
  const [boardAnimating, setBoardAnimating] = useState(false);
  const savedResultRef = useRef(false);

  const handleAnimationChange = useCallback((animating: boolean) => {
    setBoardAnimating(animating);
  }, []);

  const buildSeats = useCallback((): PlayerSeat[] => {
    const seats: PlayerSeat[] = [];
    for (let i = 0; i < playerCount; i++) {
      const isHuman = i === 0 || mode === "local";
      seats.push({
        id: isHuman ? `p${i + 1}` : `ai${i + 1}`,
        name:
          i === 0
            ? playerDisplayName
            : isHuman
              ? `Player ${i + 1}`
              : `AI ${playerCount > 2 ? i : ""} (${aiDifficulty})`.trim(),
        seat: i,
        color: SEAT_COLORS[i % SEAT_COLORS.length],
        isAI: !isHuman,
        aiDifficulty: isHuman ? undefined : aiDifficulty,
      });
    }
    return seats;
  }, [playerCount, mode, playerDisplayName, aiDifficulty]);

  const startGame = useCallback(
    (overrideConfig?: Record<string, unknown>) => {
      if (!mod) return;
      const cfg = overrideConfig ?? variantConfig;
      const seats = buildSeats();
      const initial = mod.createInitialState(seats, cfg, Date.now());
      setState(initial);
      setStateHistory([]);
      setMoves([]);
      setStartedAt(Date.now());
      setElapsedMs(0);
      setErrorMsg(null);
      setStarted(true);
      savedResultRef.current = false;
      if (slug === "chess" && cfg.timeControl) {
        const tc = cfg.timeControl as { initialMs: number };
        setChessClocks({ p1: tc.initialMs, [seats[1].id]: tc.initialMs });
      } else {
        setChessClocks({});
      }
    },
    [mod, variantConfig, buildSeats, slug]
  );

  // Elapsed timer + live Chess clocks
  useEffect(() => {
    if (!started || !state || !mod) return;
    const status = mod.getStatus(state);
    if (status.phase === "finished") return;

    const timer = setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
      if (slug === "chess") {
        const s = state as { timeControl: { initialMs: number } | null; clocksMs: Record<string, number> };
        const activeId = mod.getCurrentPlayerId(state);
        if (s.timeControl && activeId) {
          setChessClocks((prev) => {
            const base = prev[activeId] ?? s.clocksMs[activeId] ?? s.timeControl!.initialMs;
            const nextVal = Math.max(0, base - 250);
            if (nextVal === 0 && !savedResultRef.current) {
              // Flag fell
              const winner = (state as { players: PlayerSeat[] }).players.find((p) => p.id !== activeId);
              if (winner) {
                setState({
                  ...(state as Record<string, unknown>),
                  phase: "finished",
                  winnerId: winner.id,
                  endReason: "Flag fell on time",
                });
              }
            }
            return { ...prev, [activeId]: nextVal };
          });
        }
      }
    }, 250);
    return () => clearInterval(timer);
  }, [started, state, mod, startedAt, slug]);

  // Save finished local/AI matches cleanly into Local Archive
  useEffect(() => {
    if (!started || !state || !mod || savedResultRef.current) return;
    const status = mod.getStatus(state);
    if (status.phase === "finished") {
      savedResultRef.current = true;
      const p1Won = status.winnerIds.includes("p1");
      if (status.isDraw) sfx.check();
      else if (p1Won) sfx.win();
      else sfx.lose();

      const oppLabel =
        mode === "ai"
          ? `AI (${aiDifficulty})`
          : playerCount === 1
            ? "Solo"
            : "Local Players";
      saveLocalMatch({
        gameId: slug,
        mode,
        opponentLabel: oppLabel,
        result: status.isDraw ? "draw" : p1Won ? "win" : "loss",
        durationMs: Math.max(0, Date.now() - startedAt),
        movesCount: moves.length,
        endedAt: Date.now(),
        moves: meta?.supportsReplay ? moves : undefined,
      });
      broadcastSync("matches");
    }
  }, [started, state, mod, mode, aiDifficulty, playerCount, slug, startedAt, moves, meta]);

  const applyPlayerMove = useCallback(
    (move: unknown, actingId?: string) => {
      if (!state || !mod) return;
      const actor = actingId || mod.getCurrentPlayerId(state);
      if (!actor) return;
      const check = mod.validateMove(state, actor, move);
      if (!check.valid) {
        setErrorMsg(check.reason || "Illegal move.");
        sfx.invalid();
        setTimeout(() => setErrorMsg(null), 2500);
        return;
      }
      setErrorMsg(null);
      const res = mod.applyMove(state, actor, move);
      setStateHistory((h) => [...h, state]);
      setState(res.state);
      setMoves((m) => [
        ...m,
        {
          seq: m.length + 1,
          playerId: actor,
          move,
          notation: res.notation,
          timestamp: Date.now(),
        },
      ]);
      if (slug === "chess") {
        const cs = res.state as { timeControl: unknown; clocksMs: Record<string, number> };
        if (cs.timeControl) {
          setChessClocks((prev) => ({
            ...prev,
            ...cs.clocksMs,
          }));
        }
      }
    },
    [state, mod, slug]
  );

  const currentPlayerId = state && mod ? mod.getCurrentPlayerId(state) : null;
  const status = state && mod ? mod.getStatus(state) : null;
  const isAiTurn = Boolean(
    started &&
      mode === "ai" &&
      status?.phase !== "finished" &&
      currentPlayerId &&
      currentPlayerId.startsWith("ai")
  );

  useAiRunner({
    enabled: isAiTurn && !boardAnimating,
    gameId: slug,
    state,
    aiPlayerId: isAiTurn ? currentPlayerId : null,
    difficulty: aiDifficulty,
    delayMs: slug === "chess" ? 300 : slug === "memory-match" ? 520 : 420,
    onMove: (mv) => applyPlayerMove(mv, currentPlayerId!),
  });

  // In Battleship local/AI, viewer is always p1; in other local games viewer is current active seat
  const viewerId = slug === "battleship" ? "p1" : currentPlayerId;
  const canAct = Boolean(started && status?.phase !== "finished" && !isAiTurn);

  if (!meta || !mod) return null;

  const formatDuration = (ms: number) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  return (
    <div className="editorial-container pt-5 sm:pt-8 pb-16">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 sm:pb-6 border-b border-[var(--line)]">
        <div className="flex items-center gap-3">
          <Link
            href={`/games/${slug}`}
            className="inline-flex items-center gap-1.5 type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> {meta.shortName}
          </Link>
          <span className="text-[var(--line-strong)]">/</span>
          <span className="type-title-sm">{started ? "Playing" : "Setup"}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {started && (
            <span className="type-mono-xs text-[var(--fg-subtle)] mr-2">
              {formatDuration(elapsedMs)} · {moves.length} MOVES
            </span>
          )}
          <Button variant="small" onClick={() => setRulesOpen(true)}>
            <BookOpen className="w-3.5 h-3.5" /> Rules
          </Button>
          <Button variant="icon" onClick={toggleSound} aria-label="Toggle sound">
            {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </Button>
          {started && (
            <Button variant="small" onClick={() => setStarted(false)}>
              New setup
            </Button>
          )}
        </div>
      </div>

      {/* Setup Panel */}
      {!started ? (
        <div className="max-w-2xl mx-auto mt-10 rounded-[16px] bg-[var(--bg-card)] border border-[var(--line)] p-6 sm:p-10 space-y-8">
          <div>
            <p className="type-mono-xs text-[var(--fg-subtle)] mb-2">{meta.categoryLabel.toUpperCase()}</p>
            <h1 className="type-heading-xl">{meta.name}</h1>
            <p className="type-body-serif text-[var(--fg-muted)] mt-2">{meta.tagline}</p>
          </div>

          {/* Mode Selection */}
          <div>
            <p className="type-mono-xs text-[var(--fg-subtle)] mb-3">SELECT MODE</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setMode("ai")}
                className={cx(
                  "rounded-[10px] border p-3.5 text-left cursor-pointer transition-colors",
                  mode === "ai"
                    ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                    : "bg-[var(--bg-canvas)] border-[var(--line)] hover:border-[var(--line-strong)]"
                )}
              >
                <Cpu className="w-4 h-4 mb-2" />
                <div className="type-caption-strong">vs AI</div>
                <div className={cx("type-micro mt-0.5", mode === "ai" ? "text-[#b0aea5]" : "text-[var(--fg-muted)]")}>
                  Web Worker opponent
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode("local")}
                className={cx(
                  "rounded-[10px] border p-3.5 text-left cursor-pointer transition-colors",
                  mode === "local"
                    ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                    : "bg-[var(--bg-canvas)] border-[var(--line)] hover:border-[var(--line-strong)]"
                )}
              >
                <Users className="w-4 h-4 mb-2" />
                <div className="type-caption-strong">Local {meta.playerCounts.includes(1) ? "/ Solo" : "Multi"}</div>
                <div className={cx("type-micro mt-0.5", mode === "local" ? "text-[#b0aea5]" : "text-[var(--fg-muted)]")}>
                  Same device play
                </div>
              </button>

              <button
                type="button"
                onClick={() => router.push(`/play?game=${slug}`)}
                className="rounded-[10px] border p-3.5 text-left cursor-pointer bg-[var(--bg-canvas)] border-[var(--line)] hover:border-[var(--line-strong)] transition-colors"
              >
                <Globe className="w-4 h-4 mb-2" />
                <div className="type-caption-strong">Online Room</div>
                <div className="type-micro mt-0.5 text-[var(--fg-muted)]">
                  Friends or matchmaking
                </div>
              </button>
            </div>
          </div>

          {/* Player Count */}
          {meta.playerCounts.length > 1 && (
            <div>
              <p className="type-mono-xs text-[var(--fg-subtle)] mb-3">PLAYERS</p>
              <div className="flex flex-wrap gap-2">
                {meta.playerCounts.map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setPlayerCount(count)}
                    className={cx(
                      "h-8 px-4 rounded-full type-caption cursor-pointer border",
                      playerCount === count
                        ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                        : "bg-[var(--bg-canvas)] border-[var(--line)]"
                    )}
                  >
                    {count === 1 ? "Solo (1P)" : `${count} Players`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* AI Difficulty */}
          {mode === "ai" && playerCount > 1 && (
            <div>
              <p className="type-mono-xs text-[var(--fg-subtle)] mb-3">AI DIFFICULTY</p>
              <div className="flex flex-wrap gap-2">
                {meta.aiDifficulties.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setAiDifficulty(d)}
                    className={cx(
                      "h-8 px-4 rounded-full type-caption capitalize cursor-pointer border",
                      aiDifficulty === d
                        ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                        : "bg-[var(--bg-canvas)] border-[var(--line)]"
                    )}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Game-specific Rule Variants */}
          {slug === "tic-tac-toe" && (
            <div>
              <p className="type-mono-xs text-[var(--fg-subtle)] mb-3">MATCH FORMAT</p>
              <div className="flex gap-2">
                {[1, 3].map((bo) => (
                  <button
                    key={bo}
                    type="button"
                    onClick={() => setVariantConfig({ bestOf: bo })}
                    className={cx(
                      "h-8 px-4 rounded-full type-caption cursor-pointer border",
                      variantConfig.bestOf === bo
                        ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                        : "bg-[var(--bg-canvas)] border-[var(--line)]"
                    )}
                  >
                    {bo === 1 ? "Single game" : "Best of 3"}
                  </button>
                ))}
              </div>
            </div>
          )}

          {slug === "checkers" && (
            <div>
              <p className="type-mono-xs text-[var(--fg-subtle)] mb-3">RULESET (STRICTLY SEPARATED)</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "american", label: "American Checkers (8×8 · 12 pieces)" },
                  { id: "international", label: "International Draughts (10×10 · 20 pieces)" },
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVariantConfig({ variant: v.id })}
                    className={cx(
                      "h-8 px-4 rounded-full type-caption cursor-pointer border",
                      variantConfig.variant === v.id
                        ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                        : "bg-[var(--bg-canvas)] border-[var(--line)]"
                    )}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {slug === "chess" && (
            <div>
              <p className="type-mono-xs text-[var(--fg-subtle)] mb-3">TIME CONTROL</p>
              <div className="flex flex-wrap gap-2">
                {CHESS_TIME_PRESETS.map((tc) => (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => setVariantConfig({ ...variantConfig, timeControl: tc.value })}
                    className={cx(
                      "h-8 px-4 rounded-full type-caption cursor-pointer border",
                      JSON.stringify(variantConfig.timeControl) === JSON.stringify(tc.value)
                        ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                        : "bg-[var(--bg-canvas)] border-[var(--line)]"
                    )}
                  >
                    {tc.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {slug === "ludo" && (
            <div className="space-y-2.5">
              <p className="type-mono-xs text-[var(--fg-subtle)]">RULE VARIANTS</p>
              {[
                ["threeSixesForfeit", "Three consecutive 6s forfeit turn"],
                ["bonusOnCapture", "Bonus roll on capturing opponent token"],
                ["bonusOnFinish", "Bonus roll on reaching finish home"],
                ["safePairsBlock", "Same-color pairs form a blockade"],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-2.5 type-body-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(variantConfig[key])}
                    onChange={(e) => setVariantConfig((prev) => ({ ...prev, [key]: e.target.checked }))}
                    className="accent-[#141413] w-4 h-4"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          )}

          {slug === "snakes-ladders" && (
            <div className="space-y-3">
              <p className="type-mono-xs text-[var(--fg-subtle)]">VARIANTS</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "exact_stay", label: "Exact roll (stay)" },
                  { id: "bounce_back", label: "Bounce back" },
                  { id: "overshoot_wins", label: "Overshoot wins" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setVariantConfig((prev) => ({ ...prev, finishRule: f.id }))}
                    className={cx(
                      "h-8 px-4 rounded-full type-caption cursor-pointer border",
                      variantConfig.finishRule === f.id
                        ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                        : "bg-[var(--bg-canvas)] border-[var(--line)]"
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2.5 type-body-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={variantConfig.startRule === "enter_on_1_or_6"}
                  onChange={(e) =>
                    setVariantConfig((prev) => ({
                      ...prev,
                      startRule: e.target.checked ? "enter_on_1_or_6" : "square_1",
                    }))
                  }
                  className="accent-[#141413] w-4 h-4"
                />
                <span>Start off-board (require 1 or 6 to enter)</span>
              </label>
            </div>
          )}

          {slug === "backgammon" && (
            <label className="flex items-center gap-2.5 type-body-sm cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(variantConfig.doublingCube)}
                onChange={(e) => setVariantConfig({ doublingCube: e.target.checked })}
                className="accent-[#141413] w-4 h-4"
              />
              <span>Enable Doubling Cube (friendly stakes multiplier — no wagering)</span>
            </label>
          )}

          {slug === "memory-match" && (
            <div>
              <p className="type-mono-xs text-[var(--fg-subtle)] mb-3">GRID SIZE</p>
              <div className="flex gap-2">
                {["4x4", "6x4", "6x6"].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setVariantConfig({ gridSize: sz })}
                    className={cx(
                      "h-8 px-4 rounded-full type-caption cursor-pointer border",
                      variantConfig.gridSize === sz
                        ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                        : "bg-[var(--bg-canvas)] border-[var(--line)]"
                    )}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-4">
            <span className="type-caption text-[var(--fg-muted)]">
              Local & AI results save to your browser&apos;s Local Archive.
            </span>
            <Button variant="primary" onClick={() => startGame()}>
              Start {meta.shortName}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-6 sm:mt-8 space-y-4 board-lock">
          {/* Fixed-height single status bar so turns/errors NEVER shift the board */}
          <div className="h-9 flex items-center justify-center px-2">
            {errorMsg ? (
              <div className="rounded-[8px] bg-[#f3dcd9] border border-[#b94a3e] px-3.5 py-1 type-caption text-[#6e241b] truncate max-w-full">
                {errorMsg}
              </div>
            ) : status?.phase === "finished" ? (
              <span className="type-mono-xs text-[var(--fg-muted)]">MATCH COMPLETE</span>
            ) : isAiTurn ? (
              <span className="type-mono-xs text-[var(--fg-subtle)]">
                AI ({aiDifficulty.toUpperCase()}) IS THINKING...
              </span>
            ) : (
              <span className="type-mono-xs text-[var(--fg-ink)]">YOUR TURN</span>
            )}
          </div>

          {/* Match Finished Result Banner */}
          {status?.phase === "finished" && (
            <div className="max-w-2xl mx-auto rounded-[16px] bg-[#141413] text-[#faf9f5] p-6 sm:p-8 text-center">
              <Trophy className="w-6 h-6 mx-auto text-[#e6c77a] mb-2" />
              <h2 className="type-heading-lg">
                {status.isDraw
                  ? "Draw"
                  : status.winnerIds.includes("p1")
                    ? `${playerDisplayName} wins!`
                    : "Match complete"}
              </h2>
              {status.reason && (
                <p className="type-body-serif text-[#b0aea5] mt-1">{status.reason}</p>
              )}
              <p className="type-mono-xs text-[#87867f] mt-3">SAVED TO LOCAL ARCHIVE</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button variant="light" onClick={() => startGame()}>
                  <RotateCcw className="w-4 h-4" /> Rematch
                </Button>
                <ButtonLink href="/games" variant="graphite">
                  Game library
                </ButtonLink>
              </div>
            </div>
          )}

          {/* Dedicated Game Board */}
          <div className="board-lock">
            <BoardRenderer
              gameId={slug}
              state={state}
              canAct={canAct}
              viewerId={viewerId}
              mode={mode}
              clocksDisplay={slug === "chess" ? chessClocks : undefined}
              onMove={(mv) => applyPlayerMove(mv)}
              onAnimationChange={handleAnimationChange}
              onUndo={
                slug === "chess" && stateHistory.length > 0
                  ? () => {
                      const stepsBack = mode === "ai" && stateHistory.length >= 2 ? 2 : 1;
                      const targetIdx = Math.max(0, stateHistory.length - stepsBack);
                      setState(stateHistory[targetIdx]);
                      setStateHistory((h) => h.slice(0, targetIdx));
                      setMoves((m) => m.slice(0, targetIdx));
                    }
                  : undefined
              }
              onLoadFen={
                slug === "chess"
                  ? (fen: string) => {
                      startGame({ ...variantConfig, fen });
                    }
                  : undefined
              }
            />
          </div>

          {/* Always-mounted Move Log container so Move 1 never triggers scroll anchoring */}
          {slug !== "chess" && (
            <div className="max-w-[680px] mx-auto rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4 min-h-[76px]">
              <div className="type-mono-xs text-[var(--fg-subtle)] mb-2">
                MOVE HISTORY ({moves.length})
              </div>
              {moves.length === 0 ? (
                <p className="type-caption text-[var(--fg-muted)]">No moves recorded yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {moves.map((m) => (
                    <span
                      key={m.seq}
                      className="px-2 py-0.5 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--line)] type-code text-[11px]"
                    >
                      {m.seq}. {m.notation || "move"}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Rules Modal */}
      <Modal open={rulesOpen} onClose={() => setRulesOpen(false)} title={`${meta.name} — Rules`} maxWidth="max-w-xl">
        <div className="space-y-5">
          {meta.rules.map((sec) => (
            <div key={sec.title}>
              <h3 className="type-title-sm">{sec.title}</h3>
              <p className="type-body-serif text-[var(--fg-muted)] mt-1">{sec.body}</p>
              {sec.bullets && (
                <ul className="list-disc pl-5 mt-2 space-y-1 type-body-sm">
                  {sec.bullets.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
