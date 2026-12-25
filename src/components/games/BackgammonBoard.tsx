"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  computePipCount,
  getLegalBgSteps,
  type BgMove,
  type BgSide,
  type BgState,
} from "@/games/backgammon/engine";
import { Button, cx } from "@/components/design-system";
import { DiceFace } from "./DiceFace";
import { sfx } from "@/lib/audio/sfx";

const TOP_LEFT = [12, 13, 14, 15, 16, 17];
const TOP_RIGHT = [18, 19, 20, 21, 22, 23];
const BOT_LEFT = [11, 10, 9, 8, 7, 6];
const BOT_RIGHT = [5, 4, 3, 2, 1, 0];

/** Approximate normalized % coordinates inside the 24-point Backgammon board */
function pointPercentCoord(loc: number | "bar" | "off", side: BgSide): { x: number; y: number } {
  if (loc === "bar") return { x: 50, y: side === "w" ? 72 : 28 };
  if (loc === "off") return { x: 96, y: side === "w" ? 78 : 22 };
  const idx = loc;
  const colW = 46 / 6;
  if (idx >= 12 && idx <= 17) return { x: (idx - 12 + 0.5) * colW, y: 20 };
  if (idx >= 18 && idx <= 23) return { x: 54 + (idx - 18 + 0.5) * colW, y: 20 };
  if (idx >= 6 && idx <= 11) return { x: (11 - idx + 0.5) * colW, y: 80 };
  return { x: 54 + (5 - idx + 0.5) * colW, y: 80 };
}

export function BackgammonBoard({
  state,
  canAct,
  onMove,
  onAnimationChange,
}: {
  state: BgState;
  canAct: boolean;
  onMove: (move: BgMove) => void;
  onAnimationChange?: (animating: boolean) => void;
}) {
  const [selectedFrom, setSelectedFrom] = useState<number | "bar" | null>(null);
  const [rolling, setRolling] = useState(false);
  const [flyingChecker, setFlyingChecker] = useState<{
    side: BgSide;
    x: number;
    y: number;
    lift: boolean;
  } | null>(null);
  const prevSeqRef = useRef(state.lastStep?.seq ?? 0);

  useEffect(() => {
    const step = state.lastStep;
    if (!step || step.seq <= prevSeqRef.current) return;
    prevSeqRef.current = step.seq;

    const from = pointPercentCoord(step.from, step.side);
    const to = pointPercentCoord(step.to, step.side);
    onAnimationChange?.(true);
    setFlyingChecker({ side: step.side, x: from.x, y: from.y, lift: true });

    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setFlyingChecker({ side: step.side, x: to.x, y: to.y, lift: false });
      });
    });

    const timer = window.setTimeout(() => {
      setFlyingChecker(null);
      onAnimationChange?.(false);
    }, 340);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [state.lastStep, onAnimationChange]);

  const legalSteps = useMemo(() => {
    if (!canAct || state.phase !== "playing" || state.phaseStep !== "move") return [];
    return getLegalBgSteps(state.points, state.bar, state.off, state.turn, state.dice);
  }, [state, canAct]);

  const legalSources = useMemo(() => {
    const s = new Set<string>();
    for (const m of legalSteps) s.add(String(m.from));
    return s;
  }, [legalSteps]);

  const legalTargets = useMemo(() => {
    const map = new Map<string, BgMove>();
    if (selectedFrom === null) return map;
    for (const m of legalSteps) {
      if (m.from === selectedFrom) {
        map.set(String(m.to), { type: "step", ...m });
      }
    }
    return map;
  }, [legalSteps, selectedFrom]);

  function handlePointClick(idx: number) {
    if (!canAct || state.phaseStep !== "move") return;
    const targetMove = legalTargets.get(String(idx));
    if (targetMove) {
      sfx.move();
      onMove(targetMove);
      setSelectedFrom(null);
      return;
    }
    if (legalSources.has(String(idx))) setSelectedFrom(idx);
    else setSelectedFrom(null);
  }

  function renderPoint(idx: number, isTop: boolean) {
    const val = state.points[idx];
    const count = Math.abs(val);
    const isWhite = val > 0;
    const isSource = legalSources.has(String(idx));
    const isSelected = selectedFrom === idx;
    const isDest = legalTargets.has(String(idx));
    const triColor = idx % 2 === 0 ? "#7c4d35" : "#3f5946";

    return (
      <button
        key={idx}
        type="button"
        onClick={() => handlePointClick(idx)}
        aria-label={`Point ${idx + 1}`}
        className={cx(
          "relative flex-1 min-w-[20px] h-[135px] sm:h-[185px] flex items-center cursor-pointer transition-colors overflow-hidden",
          isTop ? "flex-col justify-start pt-1" : "flex-col-reverse justify-start pb-1",
          isSelected && "bg-[#e6c77a]/45",
          isDest && "bg-[#d6b85a]/55 ring-1 ring-inset ring-[#141413]"
        )}
      >
        <svg
          viewBox="0 0 40 160"
          preserveAspectRatio="none"
          className={cx("absolute inset-0 w-full h-full pointer-events-none", !isTop && "rotate-180")}
        >
          <polygon points="0,0 40,0 20,145" fill={triColor} opacity="0.88" />
        </svg>

        <span className="relative z-10 w-full flex justify-center pointer-events-none" />

        {Array.from({ length: Math.min(count, 5) }).map((_, i) => (
          <span
            key={i}
            className={cx(
              "relative z-10 w-[82%] max-w-[31px] aspect-square rounded-full border shrink-0 -my-[2px] flex items-center justify-center text-[9px] sm:text-[10px] font-mono transition-transform",
              isWhite
                ? "disc-3d-ivory border-[#b4afa0] text-[#141413]"
                : "disc-3d-obsidian border-[#c4a86e]/65 text-[#faf9f5]",
              isSource && i === Math.min(count, 5) - 1 && "ring-2 ring-[#f1cf6d] -translate-y-0.5"
            )}
          >
            <span
              className={cx(
                "w-[64%] h-[64%] rounded-full border flex items-center justify-center",
                isWhite ? "border-[#141413]/15" : "border-white/20"
              )}
            >
              {count > 5 && i === 4 ? count : ""}
            </span>
          </span>
        ))}
      </button>
    );
  }

  const wPips = computePipCount(state.points, state.bar, "w");
  const bPips = computePipCount(state.points, state.bar, "b");
  const canOfferDouble =
    canAct &&
    state.phase === "playing" &&
    state.phaseStep === "roll" &&
    state.cubeEnabled &&
    state.cubeValue < 64 &&
    (state.cubeOwner === null || state.cubeOwner === state.turn);

  return (
    <div className="flex flex-col items-center gap-3 w-full board-lock">
      <div className="w-full max-w-[680px] rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-3.5 sm:p-4 min-h-[82px] flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="type-title-sm truncate">
            {state.turn === "w" ? "White" : "Black"} · {state.lastEvent}
          </div>
          <div className="type-mono-xs text-[var(--fg-subtle)] mt-0.5 truncate">
            PIP W:{wPips} · B:{bPips} · OFF W:{state.off.w}/15 · B:{state.off.b}/15 · CUBE {state.cubeValue}×
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex gap-1.5 mr-1 min-w-[78px] justify-end">
            {state.rolledDice ? (
              <>
                <DiceFace value={state.rolledDice[0]} rolling={rolling} size={36} />
                <DiceFace value={state.rolledDice[1]} rolling={rolling} size={36} />
              </>
            ) : (
              <span className="type-mono-xs text-[var(--fg-subtle)] self-center">READY</span>
            )}
          </div>

          {canAct && state.phase === "playing" && state.phaseStep === "roll" && (
            <Button
              variant="primary"
              className="px-3.5"
              onClick={() => {
                setRolling(true);
                sfx.dice();
                setTimeout(() => setRolling(false), 420);
                onMove({ type: "roll" });
              }}
            >
              Roll
            </Button>
          )}
          {canOfferDouble && (
            <Button variant="secondary" className="px-3" onClick={() => onMove({ type: "double_offer" })}>
              {state.cubeValue * 2}×
            </Button>
          )}
          {canAct && state.phaseStep === "cube_response" && (
            <>
              <Button variant="primary" className="px-3" onClick={() => onMove({ type: "double_accept" })}>
                Accept
              </Button>
              <Button variant="secondary" className="px-3" onClick={() => onMove({ type: "double_drop" })}>
                Drop
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Permanent fixed-height utility row so Bear-Off & Remaining Dice never bounce the board */}
      <div className="w-full max-w-[680px] h-9 flex items-center justify-between gap-3 px-1">
        <span className="type-mono-xs text-[var(--fg-muted)] truncate">
          {state.dice.length > 0 ? `REMAINING DICE: ${state.dice.join(", ")}` : "SELECT CHECKER OR ROLL"}
        </span>
        {legalTargets.has("off") && (
          <Button
            variant="primary"
            className="h-8 px-4 shrink-0"
            onClick={() => {
              const mv = legalTargets.get("off");
              if (mv) {
                sfx.move();
                onMove(mv);
                setSelectedFrom(null);
              }
            }}
          >
            Bear off checker
          </Button>
        )}
      </div>

      {/* Responsive 24-point Backgammon board with flying checker arc overlay */}
      <div className="relative w-full max-w-[680px] rounded-[12px] bg-[#dcc292] border-[5px] border-[#4b3324] wood-frame overflow-hidden flex flex-col touch-game">
        {/* Top point numbers strip — never overlapped by stacks */}
        <div className="flex bg-[#5e3e2b] text-[#e8e6dc] text-[9px] font-mono py-0.5 select-none">
          <div className="flex-1 grid grid-cols-6 text-center">
            {TOP_LEFT.map((i) => <span key={i}>{i + 1}</span>)}
          </div>
          <div className="w-7 sm:w-10 shrink-0 text-center text-[#b0aea5]">BAR</div>
          <div className="flex-1 grid grid-cols-6 text-center">
            {TOP_RIGHT.map((i) => <span key={i}>{i + 1}</span>)}
          </div>
        </div>

        <div className="flex">
          <div className="flex-1 flex border-r border-[#5e3e2b]/40">{TOP_LEFT.map((i) => renderPoint(i, true))}</div>
          <button
            type="button"
            onClick={() => legalSources.has("bar") && setSelectedFrom("bar")}
            className={cx(
              "w-7 sm:w-10 bg-[#5e3e2b] flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0",
              selectedFrom === "bar" && "ring-2 ring-inset ring-[#e6c77a]"
            )}
            aria-label="Bar"
          >
            {state.bar.b > 0 && (
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#1a1a18] border border-[#faf9f5] text-[#faf9f5] text-[10px] font-mono flex items-center justify-center">
                {state.bar.b}
              </span>
            )}
          </button>
          <div className="flex-1 flex border-l border-[#5e3e2b]/40">{TOP_RIGHT.map((i) => renderPoint(i, true))}</div>
        </div>

        <div className="h-2.5 sm:h-3 bg-[#5e3e2b]" />

        <div className="flex">
          <div className="flex-1 flex border-r border-[#5e3e2b]/40">{BOT_LEFT.map((i) => renderPoint(i, false))}</div>
          <button
            type="button"
            onClick={() => legalSources.has("bar") && setSelectedFrom("bar")}
            className={cx(
              "w-7 sm:w-10 bg-[#5e3e2b] flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0",
              selectedFrom === "bar" && "ring-2 ring-inset ring-[#e6c77a]"
            )}
            aria-label="Bar"
          >
            {state.bar.w > 0 && (
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#faf9f5] border border-[#141413] text-[#141413] text-[10px] font-mono flex items-center justify-center">
                {state.bar.w}
              </span>
            )}
          </button>
          <div className="flex-1 flex border-l border-[#5e3e2b]/40">{BOT_RIGHT.map((i) => renderPoint(i, false))}</div>
        </div>

        {/* Bottom point numbers strip */}
        <div className="flex bg-[#5e3e2b] text-[#e8e6dc] text-[9px] font-mono py-0.5 select-none">
          <div className="flex-1 grid grid-cols-6 text-center">
            {BOT_LEFT.map((i) => <span key={i}>{i + 1}</span>)}
          </div>
          <div className="w-7 sm:w-10 shrink-0 text-center text-[#b0aea5]">BAR</div>
          <div className="flex-1 grid grid-cols-6 text-center">
            {BOT_RIGHT.map((i) => <span key={i}>{i + 1}</span>)}
          </div>
        </div>

        {/* Flying Checker Overlay */}
        {flyingChecker && (
          <div
            className={cx(
              "absolute w-7 h-7 sm:w-8 sm:h-8 -translate-x-1/2 -translate-y-1/2 rounded-full border pointer-events-none z-30 will-change-transform flex items-center justify-center",
              flyingChecker.side === "w"
                ? "disc-3d-ivory border-[#b4afa0]"
                : "disc-3d-obsidian border-[#e6c77a]"
            )}
            style={{
              left: `${flyingChecker.x}%`,
              top: `${flyingChecker.y}%`,
              transform: `translate(-50%, -50%) scale(${flyingChecker.lift ? 1.24 : 1})`,
              transition: "left 310ms cubic-bezier(0.22, 1, 0.36, 1), top 310ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms ease-out",
            }}
          >
            <span
              className={cx(
                "w-[64%] h-[64%] rounded-full border",
                flyingChecker.side === "w" ? "border-[#141413]/15" : "border-white/25"
              )}
            />
          </div>
        )}
      </div>
    </div>
  );
}
