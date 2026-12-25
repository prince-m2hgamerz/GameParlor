"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CLASSIC_LADDERS,
  CLASSIC_SNAKES,
  squareToGrid,
  type SnakesMove,
  type SnakesState,
} from "@/games/snakes-ladders/engine";
import { Button } from "@/components/design-system";
import { DiceFace } from "./DiceFace";
import { sfx } from "@/lib/audio/sfx";

const CELL = 56;
const SIZE = CELL * 10;

function centerOfSquare(sq: number): [number, number] {
  const { row, col } = squareToGrid(sq);
  return [(col + 0.5) * CELL, (row + 0.5) * CELL];
}

export function SnakesLaddersBoard({
  state,
  canAct,
  onMove,
  onAnimationChange,
}: {
  state: SnakesState;
  canAct: boolean;
  onMove: (move: SnakesMove) => void;
  onAnimationChange?: (animating: boolean) => void;
}) {
  const [rolling, setRolling] = useState(false);
  const [visualOverride, setVisualOverride] = useState<{
    playerId: string;
    sq: number;
    mode: "hop" | "slide";
  } | null>(null);
  const prevLenRef = useRef(state.history.length);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const curLen = state.history.length;
    const prevLen = prevLenRef.current;
    prevLenRef.current = curLen;

    if (curLen <= prevLen || curLen === 0) return;
    const last = state.history[curLen - 1];
    if (last.from === last.to && last.landed === last.from) return;

    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
    onAnimationChange?.(true);

    const stepMs = 115;
    const steps: number[] = [];
    if (last.from === 0 && last.landed === 1) {
      steps.push(1);
    } else if (last.landed >= last.from) {
      for (let sq = last.from + 1; sq <= last.landed; sq++) steps.push(sq);
    } else {
      steps.push(last.landed);
    }

    setVisualOverride({ playerId: last.playerId, sq: Math.max(1, last.from), mode: "hop" });

    steps.forEach((sq, idx) => {
      const id = window.setTimeout(() => {
        sfx.move();
        setVisualOverride({ playerId: last.playerId, sq, mode: "hop" });
      }, (idx + 1) * stepMs);
      timersRef.current.push(id);
    });

    let totalMs = (steps.length + 1) * stepMs;
    if (last.to !== last.landed && (last.trigger === "ladder" || last.trigger === "snake")) {
      const slideStartId = window.setTimeout(() => {
        if (last.trigger === "snake") sfx.lose();
        else sfx.flip();
        setVisualOverride({ playerId: last.playerId, sq: last.to, mode: "slide" });
      }, totalMs + 100);
      timersRef.current.push(slideStartId);
      totalMs += 680;
    }

    const doneId = window.setTimeout(() => {
      setVisualOverride(null);
      onAnimationChange?.(false);
    }, totalMs);
    timersRef.current.push(doneId);

    return () => {
      for (const t of timersRef.current) clearTimeout(t);
      timersRef.current = [];
    };
  }, [state.history, onAnimationChange]);

  const active = state.players[state.turnIndex];
  const isAnimating = visualOverride !== null;

  function handleRoll() {
    if (!canAct || isAnimating || state.phase !== "playing") return;
    setRolling(true);
    sfx.dice();
    setTimeout(() => setRolling(false), 420);
    onMove({ type: "roll" });
  }

  return (
    <div className="flex flex-col items-center gap-5 w-full board-lock">
      <div className="w-full max-w-[580px] rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-3.5 sm:p-4 min-h-[82px] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span
            className="w-4 h-4 rounded-full border border-[#141413] shrink-0"
            style={{ backgroundColor: active.color }}
          />
          <div className="min-w-0">
            <div className="type-title-sm truncate">{active.name}</div>
            <div className="type-caption text-[var(--fg-muted)] truncate">{state.lastEvent}</div>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <DiceFace value={state.dice} rolling={rolling} size={46} />
          <div className="w-[100px] flex justify-end">
            {canAct && !isAnimating && state.phase === "playing" ? (
              <Button variant="primary" onClick={handleRoll} className="w-full justify-center px-3">
                Roll die
              </Button>
            ) : (
              <span className="type-mono-xs text-[var(--fg-subtle)] px-2 py-1.5 whitespace-nowrap">
                {state.phase === "finished" ? "DONE" : "WAIT"}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="w-full max-w-[580px] aspect-square rounded-[14px] overflow-hidden border-[3px] border-[#1f1c19] bg-[#faf9f5] wood-frame touch-game">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full h-full block">
          <defs>
            {state.players.map((p, i) => (
              <radialGradient key={`snk-tok-${i}`} id={`snk-tok-${i}`} cx="36%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
                <stop offset="40%" stopColor={p.color} stopOpacity="1" />
                <stop offset="100%" stopColor="#141413" stopOpacity="0.6" />
              </radialGradient>
            ))}
          </defs>
          {Array.from({ length: 100 }).map((_, idx) => {
            const sq = idx + 1;
            const { row, col } = squareToGrid(sq);
            const tint = (row + col) % 2 === 0 ? "#f5f4ed" : "#ebe6d5";
            const special =
              sq === 100 ? "#141413" : CLASSIC_LADDERS[sq] ? "#dcebe0" : CLASSIC_SNAKES[sq] ? "#f3dcd9" : tint;
            return (
              <g key={sq}>
                <rect
                  x={col * CELL}
                  y={row * CELL}
                  width={CELL}
                  height={CELL}
                  fill={special}
                  stroke="#c2c0b6"
                  strokeWidth="0.9"
                />
                <text
                  x={col * CELL + 5}
                  y={row * CELL + 13}
                  fontSize="10"
                  fontFamily="monospace"
                  fill={sq === 100 ? "#faf9f5" : "#5e5d59"}
                >
                  {sq}
                </text>
              </g>
            );
          })}

          {Object.entries(CLASSIC_LADDERS).map(([fromS, toS]) => {
            const [x1, y1] = centerOfSquare(Number(fromS));
            const [x2, y2] = centerOfSquare(toS);
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy);
            const nx = (-dy / len) * 7;
            const ny = (dx / len) * 7;
            const steps = Math.max(3, Math.floor(len / 28));
            return (
              <g key={`lad-${fromS}`} stroke="#2e4a62" strokeLinecap="round" opacity="0.9">
                <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} strokeWidth="3.5" />
                <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} strokeWidth="3.5" />
                {Array.from({ length: steps - 1 }).map((_, i) => {
                  const t = (i + 1) / steps;
                  const rx = x1 + dx * t;
                  const ry = y1 + dy * t;
                  return (
                    <line
                      key={i}
                      x1={rx + nx}
                      y1={ry + ny}
                      x2={rx - nx}
                      y2={ry - ny}
                      strokeWidth="2.5"
                    />
                  );
                })}
              </g>
            );
          })}

          {Object.entries(CLASSIC_SNAKES).map(([fromS, toS]) => {
            const [x1, y1] = centerOfSquare(Number(fromS));
            const [x2, y2] = centerOfSquare(toS);
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2;
            const curve = Number(fromS) % 2 === 0 ? 34 : -34;
            const d = `M ${x1} ${y1} Q ${mx + curve} ${my - 18}, ${mx} ${my} T ${x2} ${y2}`;
            return (
              <g key={`snk-${fromS}`} opacity="0.92">
                <path d={d} fill="none" stroke="#4d7c58" strokeWidth="10" strokeLinecap="round" />
                <path d={d} fill="none" stroke="#e6c77a" strokeWidth="2" strokeDasharray="5 8" />
                <circle cx={x1} cy={y1} r="8" fill="#b94a3e" stroke="#141413" strokeWidth="1.2" />
                <circle cx={x1 - 2.5} cy={y1 - 2} r="1.4" fill="#faf9f5" />
                <circle cx={x1 + 2.5} cy={y1 - 2} r="1.4" fill="#faf9f5" />
              </g>
            );
          })}

          {/* Smooth GPU-translated tokens */}
          {state.players.map((p, idx) => {
            const isOver = visualOverride?.playerId === p.id;
            const posSq = isOver ? visualOverride.sq : p.position;
            if (posSq === 0) return null;
            const [bx, by] = centerOfSquare(posSq);
            const samePos = state.players.filter((o) => (visualOverride?.playerId === o.id ? visualOverride.sq : o.position) === posSq);
            const subIdx = samePos.findIndex((o) => o.id === p.id);
            const ox = !isOver && samePos.length > 1 ? (subIdx - (samePos.length - 1) / 2) * 12 : 0;
            const oy = !isOver && samePos.length > 2 ? (idx % 2 === 0 ? -7 : 7) : 0;
            return (
              <g
                key={p.id}
                style={{
                  transform: `translate(${bx + ox}px, ${by + oy - (isOver && visualOverride.mode === "hop" ? 7 : 0)}px)`,
                  transition:
                    isOver && visualOverride.mode === "slide"
                      ? "transform 520ms cubic-bezier(0.35, 0, 0.2, 1)"
                      : "transform 115ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                <ellipse
                  cx={0}
                  cy={isOver && visualOverride.mode === "hop" ? 13 : 9}
                  rx={isOver && visualOverride.mode === "hop" ? 9 : 11}
                  ry={isOver && visualOverride.mode === "hop" ? 3.5 : 4.5}
                  fill="#141413"
                  fillOpacity="0.3"
                />
                <circle cx={0} cy={0.5} r={isOver ? 13.5 : 12} fill={p.color} stroke="#faf9f5" strokeWidth="2.4" />
                <circle cx={0} cy={0.5} r={isOver ? 13.5 : 12} fill={`url(#snk-tok-${idx})`} stroke="#141413" strokeWidth="1" />
                <circle cx={0} cy={-1} r={isOver ? 6.5 : 5.6} fill="none" stroke="#faf9f5" strokeOpacity="0.72" strokeWidth="1.5" />
                <ellipse cx={-3} cy={-4.5} rx={2.8} ry={1.4} fill="#ffffff" fillOpacity="0.72" transform="rotate(-24 -3 -4.5)" />
              </g>
            );
          })}
        </svg>
      </div>

      <div className="w-full max-w-[580px] grid grid-cols-2 sm:grid-cols-4 gap-2">
        {state.players.map((p) => (
          <div key={p.id} className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-3 h-3 rounded-full border border-[#141413] shrink-0" style={{ backgroundColor: p.color }} />
              <span className="type-caption-strong truncate">{p.name}</span>
            </div>
            <span className="type-mono-xs text-[var(--fg-muted)]">{p.position === 0 ? "OUT" : p.position}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
