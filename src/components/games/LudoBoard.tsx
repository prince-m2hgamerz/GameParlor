"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  getMovableTokens,
  getTokenGridCoord,
  HOME_COLUMN_COORDS,
  LUDO_COLOR_HEX,
  OUTER_TRACK_COORDS,
  SAFE_TRACK_INDICES,
  STAR_TRACK_INDICES,
  START_INDEX,
  type LudoColor,
  type LudoMove,
  type LudoState,
} from "@/games/ludo/engine";
import { Button } from "@/components/design-system";
import { DiceFace } from "./DiceFace";
import { sfx } from "@/lib/audio/sfx";

const CELL = 40;
const BOARD_PX = CELL * 15;

const COLOR_TINT: Record<LudoColor, string> = {
  red: "#f3dcd9",
  green: "#dcebe0",
  yellow: "#f6ecd2",
  blue: "#d9e4ee",
};

interface TokenAnim {
  color: LudoColor;
  tokenIndex: number;
  row: number;
  col: number;
  hop: boolean;
}

export function LudoBoard({
  state,
  canAct,
  onMove,
  onAnimationChange,
}: {
  state: LudoState;
  canAct: boolean;
  onMove: (move: LudoMove) => void;
  onAnimationChange?: (animating: boolean) => void;
}) {
  const [rolling, setRolling] = useState(false);
  const [tokenOverride, setTokenOverride] = useState<TokenAnim | null>(null);
  const [capturedFlyback, setCapturedFlyback] = useState<{ color: LudoColor; tokenIndex: number; row: number; col: number } | null>(null);
  const prevHistoryLenRef = useRef(state.moveHistory.length);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const curLen = state.moveHistory.length;
    const prevLen = prevHistoryLenRef.current;
    prevHistoryLenRef.current = curLen;

    if (curLen <= prevLen || curLen === 0) return;
    const last = state.moveHistory[curLen - 1];
    if (last.action !== "move" || last.tokenIndex === undefined || last.fromProgress === undefined || last.toProgress === undefined) {
      return;
    }

    // Clear previous pending step timers
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];

    const pathProgs: number[] = [];
    if (last.fromProgress === -1) {
      pathProgs.push(0);
    } else {
      for (let p = last.fromProgress + 1; p <= last.toProgress; p++) {
        pathProgs.push(p);
      }
    }

    const stepMs = 125;
    onAnimationChange?.(true);

    // Start from origin coordinate immediately so token visibly travels out
    const [startR, startC] = getTokenGridCoord(last.color, last.fromProgress, last.tokenIndex);
    setTokenOverride({ color: last.color, tokenIndex: last.tokenIndex, row: startR, col: startC, hop: false });

    pathProgs.forEach((prog, idx) => {
      const id = window.setTimeout(() => {
        const [r, c] = getTokenGridCoord(last.color, prog, last.tokenIndex!);
        sfx.move();
        setTokenOverride({ color: last.color, tokenIndex: last.tokenIndex!, row: r, col: c, hop: true });
      }, (idx + 1) * stepMs);
      timersRef.current.push(id);
    });

    // If a rival token was captured, animate it returning to its yard
    const finishDelay = (pathProgs.length + 1) * stepMs + 60;
    if (last.captured) {
      const cap = last.captured;
      const [landR, landC] = getTokenGridCoord(last.color, last.toProgress, last.tokenIndex);
      const capStartId = window.setTimeout(() => {
        sfx.capture();
        setCapturedFlyback({ color: cap.color, tokenIndex: cap.tokenIndex, row: landR, col: landC });
      }, pathProgs.length * stepMs);
      timersRef.current.push(capStartId);

      const capHomeId = window.setTimeout(() => {
        const [hr, hc] = getTokenGridCoord(cap.color, -1, cap.tokenIndex);
        setCapturedFlyback({ color: cap.color, tokenIndex: cap.tokenIndex, row: hr, col: hc });
      }, pathProgs.length * stepMs + 40);
      timersRef.current.push(capHomeId);
    }

    const doneId = window.setTimeout(() => {
      setTokenOverride(null);
      setCapturedFlyback(null);
      onAnimationChange?.(false);
    }, finishDelay + (last.captured ? 320 : 0));
    timersRef.current.push(doneId);

    return () => {
      for (const t of timersRef.current) clearTimeout(t);
      timersRef.current = [];
    };
  }, [state.moveHistory, onAnimationChange]);

  const active = state.players[state.turnIndex];
  const isAnimating = tokenOverride !== null;
  const movableSet = new Set<number>(
    canAct && !isAnimating && state.phaseStep === "move" && state.dice !== null
      ? getMovableTokens(state, active, state.dice)
      : []
  );

  function handleRoll() {
    if (!canAct || isAnimating || state.phaseStep !== "roll" || state.phase !== "playing") return;
    setRolling(true);
    sfx.dice();
    setTimeout(() => setRolling(false), 420);
    onMove({ type: "roll" });
  }

  function handleTokenClick(tokenIndex: number) {
    if (!movableSet.has(tokenIndex)) return;
    onMove({ type: "move", tokenIndex });
  }

  // Group resting tokens for neat stacking while allowing active hopping token to glide smoothly
  const cellCounts = new Map<string, number>();
  const cellSeen = new Map<string, number>();
  for (const p of state.players) {
    p.tokens.forEach((prog, ti) => {
      if (tokenOverride && tokenOverride.color === p.color && tokenOverride.tokenIndex === ti) return;
      if (capturedFlyback && capturedFlyback.color === p.color && capturedFlyback.tokenIndex === ti) return;
      const [r, c] = getTokenGridCoord(p.color, prog, ti);
      const k = `${r.toFixed(1)},${c.toFixed(1)}`;
      cellCounts.set(k, (cellCounts.get(k) ?? 0) + 1);
    });
  }

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      {/* Fixed-height Status & Dice Action Strip — zero vertical layout shift across turns */}
      <div className="w-full max-w-[580px] rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-3.5 sm:p-4 min-h-[82px] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span
            className="w-4 h-4 rounded-full border border-[#141413] shrink-0 transition-colors"
            style={{ backgroundColor: LUDO_COLOR_HEX[active.color] }}
          />
          <div className="min-w-0">
            <div className="type-title-sm truncate">{active.name} ({active.color})</div>
            <div className="type-caption text-[var(--fg-muted)] truncate">{state.lastEvent}</div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <DiceFace value={state.dice} rolling={rolling} size={46} />
          <div className="w-[104px] flex justify-end">
            {canAct && !isAnimating && state.phase === "playing" && state.phaseStep === "roll" ? (
              <Button variant="primary" onClick={handleRoll} className="w-full justify-center px-3">
                Roll die
              </Button>
            ) : canAct && !isAnimating && state.phase === "playing" && state.phaseStep === "move" ? (
              <span className="type-mono-xs text-[var(--fg-ink)] px-2.5 py-1.5 rounded-[8px] bg-[var(--bg-strong)] border border-[var(--line)] text-center whitespace-nowrap">
                TAP TOKEN
              </span>
            ) : (
              <span className="type-mono-xs text-[var(--fg-subtle)] px-2 py-1.5 whitespace-nowrap">
                {state.phase === "finished" ? "DONE" : "WAIT"}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Classic 15x15 Cross-Shaped Ludo Board */}
      <div className="w-full max-w-[580px] aspect-square rounded-[14px] overflow-hidden border-[3px] border-[#1f1c19] bg-[#faf9f5] wood-frame touch-game">
        <svg viewBox={`0 0 ${BOARD_PX} ${BOARD_PX}`} className="w-full h-full block touch-game">
          <defs>
            {(["red", "green", "yellow", "blue"] as LudoColor[]).map((color) => {
              const stops =
                color === "red"
                  ? ["#ec7f73", "#c44c40", "#7d271e"]
                  : color === "green"
                    ? ["#7cb88b", "#467a52", "#26472f"]
                    : color === "yellow"
                      ? ["#f9e28e", "#d4a63a", "#8a6714"]
                      : ["#7faad4", "#3d6b99", "#203d5c"];
              return (
                <radialGradient key={color} id={`ludo-pawn-${color}`} cx="36%" cy="28%" r="72%">
                  <stop offset="0%" stopColor={stops[0]} />
                  <stop offset="52%" stopColor={stops[1]} />
                  <stop offset="100%" stopColor={stops[2]} />
                </radialGradient>
              );
            })}
          </defs>
          <rect x={0} y={0} width={CELL * 6} height={CELL * 6} fill={LUDO_COLOR_HEX.red} />
          <rect x={CELL * 9} y={0} width={CELL * 6} height={CELL * 6} fill={LUDO_COLOR_HEX.green} />
          <rect x={CELL * 9} y={CELL * 9} width={CELL * 6} height={CELL * 6} fill={LUDO_COLOR_HEX.yellow} />
          <rect x={0} y={CELL * 9} width={CELL * 6} height={CELL * 6} fill={LUDO_COLOR_HEX.blue} />

          {[
            [CELL, CELL, "red"],
            [CELL * 10, CELL, "green"],
            [CELL * 10, CELL * 10, "yellow"],
            [CELL, CELL * 10, "blue"],
          ].map(([x, y, color]) => (
            <rect
              key={color as string}
              x={x as number}
              y={y as number}
              width={CELL * 4}
              height={CELL * 4}
              rx={10}
              fill="#faf9f5"
              stroke="#141413"
              strokeWidth="1.5"
            />
          ))}

          {(Object.keys(LUDO_COLOR_HEX) as LudoColor[]).map((color) =>
            [0, 1, 2, 3].map((i) => {
              const [r, c] = getTokenGridCoord(color, -1, i);
              return (
                <circle
                  key={`slot-${color}-${i}`}
                  cx={(c + 0.5) * CELL}
                  cy={(r + 0.5) * CELL}
                  r={CELL * 0.42}
                  fill={COLOR_TINT[color]}
                  stroke={LUDO_COLOR_HEX[color]}
                  strokeWidth="2"
                />
              );
            })
          )}

          {OUTER_TRACK_COORDS.map(([r, c], idx) => {
            let fill = "#faf9f5";
            if (idx === START_INDEX.red) fill = LUDO_COLOR_HEX.red;
            else if (idx === START_INDEX.green) fill = LUDO_COLOR_HEX.green;
            else if (idx === START_INDEX.yellow) fill = LUDO_COLOR_HEX.yellow;
            else if (idx === START_INDEX.blue) fill = LUDO_COLOR_HEX.blue;
            else if (SAFE_TRACK_INDICES.has(idx)) fill = "#e8e6dc";

            return (
              <g key={`track-${idx}`}>
                <rect
                  x={c * CELL}
                  y={r * CELL}
                  width={CELL}
                  height={CELL}
                  fill={fill}
                  stroke="#141413"
                  strokeWidth="1"
                />
                {STAR_TRACK_INDICES.has(idx) && (
                  <path
                    transform={`translate(${c * CELL + CELL / 2}, ${r * CELL + CELL / 2}) scale(0.95)`}
                    d="M0,-10 L2.8,-3 L10,-3 L4.2,1.6 L6.4,9 L0,4.6 L-6.4,9 L-4.2,1.6 L-10,-3 L-2.8,-3 Z"
                    fill="none"
                    stroke="#5e5d59"
                    strokeWidth="1.4"
                  />
                )}
              </g>
            );
          })}

          {(Object.keys(HOME_COLUMN_COORDS) as LudoColor[]).map((color) =>
            HOME_COLUMN_COORDS[color].map(([r, c], idx) => (
              <rect
                key={`hc-${color}-${idx}`}
                x={c * CELL}
                y={r * CELL}
                width={CELL}
                height={CELL}
                fill={LUDO_COLOR_HEX[color]}
                fillOpacity="0.88"
                stroke="#141413"
                strokeWidth="1"
              />
            ))
          )}

          <g stroke="#141413" strokeWidth="1.4">
            <polygon points={`${CELL * 6},${CELL * 6} ${CELL * 9},${CELL * 6} ${CELL * 7.5},${CELL * 7.5}`} fill={LUDO_COLOR_HEX.green} />
            <polygon points={`${CELL * 9},${CELL * 6} ${CELL * 9},${CELL * 9} ${CELL * 7.5},${CELL * 7.5}`} fill={LUDO_COLOR_HEX.yellow} />
            <polygon points={`${CELL * 6},${CELL * 9} ${CELL * 9},${CELL * 9} ${CELL * 7.5},${CELL * 7.5}`} fill={LUDO_COLOR_HEX.blue} />
            <polygon points={`${CELL * 6},${CELL * 6} ${CELL * 6},${CELL * 9} ${CELL * 7.5},${CELL * 7.5}`} fill={LUDO_COLOR_HEX.red} />
          </g>

          {/* Persistent keyed tokens so SVG transforms interpolate smoothly */}
          {state.players.map((player) =>
            player.tokens.map((prog, tokenIndex) => {
              const isOverridden =
                tokenOverride &&
                tokenOverride.color === player.color &&
                tokenOverride.tokenIndex === tokenIndex;
              const isCapturedFlying =
                capturedFlyback &&
                capturedFlyback.color === player.color &&
                capturedFlyback.tokenIndex === tokenIndex;

              let row: number;
              let col: number;
              let offsetX = 0;
              let offsetY = 0;

              if (isOverridden) {
                row = tokenOverride.row;
                col = tokenOverride.col;
                if (tokenOverride.hop) offsetY = -7;
              } else if (isCapturedFlying) {
                row = capturedFlyback.row;
                col = capturedFlyback.col;
              } else {
                [row, col] = getTokenGridCoord(player.color, prog, tokenIndex);
                const k = `${row.toFixed(1)},${col.toFixed(1)}`;
                const total = cellCounts.get(k) ?? 1;
                const seen = cellSeen.get(k) ?? 0;
                cellSeen.set(k, seen + 1);
                if (total > 1) {
                  offsetX = (seen - (total - 1) / 2) * 7;
                  offsetY = total > 2 ? (seen % 2 === 0 ? -4 : 4) : 0;
                }
              }

              const cxPos = (col + 0.5) * CELL + offsetX;
              const cyPos = (row + 0.5) * CELL + offsetY;
              const isMovable = player.id === active.id && movableSet.has(tokenIndex);

              return (
                <g
                  key={`tok-${player.color}-${tokenIndex}`}
                  onClick={() => isMovable && handleTokenClick(tokenIndex)}
                  role={isMovable ? "button" : undefined}
                  aria-label={`${player.color} token ${tokenIndex + 1}`}
                  style={{
                    transform: `translate(${cxPos}px, ${cyPos}px)`,
                    transition: isCapturedFlying
                      ? "transform 340ms cubic-bezier(0.3, 0, 0.2, 1)"
                      : isOverridden
                        ? "transform 115ms cubic-bezier(0.22, 1, 0.36, 1)"
                        : "transform 220ms ease-out",
                    cursor: isMovable ? "pointer" : "default",
                  }}
                >
                  {isMovable && (
                    <>
                      {/* Generous invisible tap target for mobile thumbs */}
                      <circle cx={0} cy={0} r={22} fill="transparent" />
                      <circle
                        cx={0}
                        cy={0}
                        r={17.5}
                        fill="none"
                        stroke="#141413"
                        strokeWidth="2.4"
                        strokeDasharray="4.5 3"
                      >
                        <animateTransform
                          attributeName="transform"
                          type="rotate"
                          from="0 0 0"
                          to="360 0 0"
                          dur="2.8s"
                          repeatCount="indefinite"
                        />
                      </circle>
                    </>
                  )}
                  {/* Grounded drop shadow ellipse */}
                  <ellipse
                    cx={0}
                    cy={isOverridden && tokenOverride.hop ? 13 : 9.5}
                    rx={isOverridden && tokenOverride.hop ? 9.5 : 12.2}
                    ry={isOverridden && tokenOverride.hop ? 3.8 : 5.2}
                    fill="#141413"
                    fillOpacity={isOverridden && tokenOverride.hop ? 0.22 : 0.34}
                  />
                  {/* Turned collar base ring */}
                  <circle
                    cx={0}
                    cy={1.2}
                    r={isOverridden && tokenOverride.hop ? 14.5 : 13.2}
                    fill={`url(#ludo-pawn-${player.color})`}
                    stroke={isMovable ? "#faf9f5" : "#141413"}
                    strokeWidth={isMovable ? 2.6 : 1.7}
                    style={{ transition: "r 110ms ease-out" }}
                  />
                  {/* White metallic collar rim */}
                  <circle
                    cx={0}
                    cy={-0.6}
                    r={8.4}
                    fill="none"
                    stroke="#faf9f5"
                    strokeOpacity="0.82"
                    strokeWidth="1.8"
                  />
                  {/* Carved dome knob */}
                  <circle
                    cx={0}
                    cy={-1.8}
                    r={6.6}
                    fill={`url(#ludo-pawn-${player.color})`}
                    stroke="#141413"
                    strokeOpacity="0.35"
                    strokeWidth="0.9"
                  />
                  {/* Top glossy specular catchlight */}
                  <ellipse
                    cx={-2.2}
                    cy={-4.1}
                    rx={2.7}
                    ry={1.5}
                    fill="#ffffff"
                    fillOpacity="0.72"
                    transform="rotate(-24 -2.2 -4.1)"
                  />
                </g>
              );
            })
          )}
        </svg>
      </div>

      {/* Player progress summary row */}
      <div className="w-full max-w-[580px] grid grid-cols-2 sm:grid-cols-4 gap-2">
        {state.players.map((p) => (
          <div
            key={p.id}
            className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3 py-2 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-3 h-3 rounded-full border border-[#141413] shrink-0"
                style={{ backgroundColor: LUDO_COLOR_HEX[p.color] }}
              />
              <span className="type-caption-strong truncate">{p.name}</span>
            </div>
            <span className="type-mono-xs text-[var(--fg-muted)] shrink-0">
              {p.finishedCount}/4
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
