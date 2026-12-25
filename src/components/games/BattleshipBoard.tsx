"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCw, Shuffle, Check } from "lucide-react";
import {
  BS_SIZE,
  FLEET_SPECS,
  buildPlacedShip,
  generateRandomFleet,
  type BattleshipMove,
  type BattleshipPublicState,
} from "@/games/battleship/engine";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

const COLS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];

export function BattleshipBoard({
  state,
  canAct,
  viewerId,
  onMove,
  onAnimationChange,
}: {
  state: BattleshipPublicState;
  canAct: boolean;
  viewerId: string | null;
  onMove: (move: BattleshipMove) => void;
  onAnimationChange?: (animating: boolean) => void;
}) {
  const me = state.players.find((p) => p.id === viewerId) ?? state.players[0];
  const opp = state.players.find((p) => p.id !== me.id) ?? state.players[1];

  const [draft, setDraft] = useState<Array<{ id: string; row: number; col: number; orientation: "h" | "v" }>>([]);
  const [orientation, setOrientation] = useState<"h" | "v">("h");
  const [activeShipId, setActiveShipId] = useState<string>(FLEET_SPECS[0].id);
  const [lastShotKey, setLastShotKey] = useState<string | null>(null);
  const prevHistoryLenRef = useRef(state.history.length);

  useEffect(() => {
    const curLen = state.history.length;
    const prevLen = prevHistoryLenRef.current;
    prevHistoryLenRef.current = curLen;
    if (curLen <= prevLen || curLen === 0) return;

    const last = state.history[curLen - 1];
    setLastShotKey(`${last.attackerId}:${last.row},${last.col}`);
    onAnimationChange?.(true);
    const t = window.setTimeout(() => {
      setLastShotKey(null);
      onAnimationChange?.(false);
    }, 450);
    return () => clearTimeout(t);
  }, [state.history, onAnimationChange]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "r" || e.key === "R") {
        setOrientation((o) => (o === "h" ? "v" : "h"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const draftCells = new Map<string, string>();
  for (const item of draft) {
    const spec = FLEET_SPECS.find((s) => s.id === item.id);
    if (!spec) continue;
    const built = buildPlacedShip(spec, item.row, item.col, item.orientation);
    if (!built) continue;
    for (const [r, c] of built.cells) draftCells.set(`${r},${c}`, item.id);
  }

  function handlePlaceCell(row: number, col: number) {
    if (me.ready || state.stage !== "placement") return;
    const spec = FLEET_SPECS.find((s) => s.id === activeShipId);
    if (!spec) return;
    const built = buildPlacedShip(spec, row, col, orientation);
    if (!built) {
      sfx.invalid();
      return;
    }
    const others = draft.filter((d) => d.id !== spec.id);
    const otherSet = new Set<string>();
    for (const o of others) {
      const os = FLEET_SPECS.find((s) => s.id === o.id)!;
      const ob = buildPlacedShip(os, o.row, o.col, o.orientation);
      if (ob) for (const [r, c] of ob.cells) otherSet.add(`${r},${c}`);
    }
    if (built.cells.some(([r, c]) => otherSet.has(`${r},${c}`))) {
      sfx.invalid();
      return;
    }
    const nextDraft = [...others, { id: spec.id, row, col, orientation }];
    setDraft(nextDraft);
    sfx.place();
    const nextUnplaced = FLEET_SPECS.find((s) => !nextDraft.some((d) => d.id === s.id));
    if (nextUnplaced) setActiveShipId(nextUnplaced.id);
  }

  function handleAttack(row: number, col: number) {
    if (!canAct || state.stage !== "battle" || me.shotsFired[`${row},${col}`]) return;
    sfx.hit();
    onMove({ type: "attack", row, col });
  }

  const myShipCells = new Set<string>();
  for (const s of me.ships) for (const [r, c] of s.cells) myShipCells.add(`${r},${c}`);

  const oppSunkCells = new Set<string>();
  for (const s of opp.ships) if (s.sunk) for (const [r, c] of s.cells) oppSunkCells.add(`${r},${c}`);

  return (
    <div className="w-full flex flex-col gap-5">
      <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <span className="type-body-sm">{state.lastEvent}</span>
        <span className="type-mono-xs text-[var(--fg-subtle)]">
          YOUR FLEET: {state.stage === "placement" && !me.ready ? draft.length : me.shipsRemaining}/5 · ENEMY: {state.stage === "placement" ? (opp.ready ? 5 : 0) : opp.shipsRemaining}/5
        </span>
      </div>

      {state.stage === "placement" && !me.ready ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-5 space-y-4">
            <h3 className="type-heading-sm">Position your fleet</h3>
            <div className="space-y-2">
              {FLEET_SPECS.map((spec) => {
                const placed = draft.some((d) => d.id === spec.id);
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => setActiveShipId(spec.id)}
                    className={cx(
                      "w-full flex items-center justify-between px-3 py-2 rounded-[8px] border cursor-pointer type-caption-strong transition-colors",
                      activeShipId === spec.id
                        ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                        : placed
                          ? "bg-[var(--bg-strong)] border-[var(--line)]"
                          : "bg-[var(--bg-canvas)] border-[var(--line)]"
                    )}
                  >
                    <span>{spec.name}</span>
                    <span className="type-mono-xs">{placed ? "PLACED" : `${spec.length} CELLS`}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--line)]">
              <Button variant="small" onClick={() => setOrientation((o) => (o === "h" ? "v" : "h"))}>
                <RotateCw className="w-3.5 h-3.5" /> {orientation === "h" ? "Horizontal" : "Vertical"} (R)
              </Button>
              <Button variant="small" onClick={() => setDraft(generateRandomFleet())}>
                <Shuffle className="w-3.5 h-3.5" /> Randomize
              </Button>
            </div>
            <Button
              variant="primary"
              className="w-full justify-center"
              disabled={draft.length !== FLEET_SPECS.length}
              onClick={() => onMove({ type: "place_fleet", ships: draft })}
            >
              <Check className="w-4 h-4" /> Confirm fleet
            </Button>
          </div>

          <div className="lg:col-span-8 flex justify-center">
            <div className="w-full max-w-[420px] touch-game">
              <div className="grid grid-cols-11 gap-0.5 mb-0.5 text-center type-mono-xs text-[var(--fg-subtle)]">
                <div />
                {COLS.map((c) => (
                  <div key={c}>{c}</div>
                ))}
              </div>
              {Array.from({ length: BS_SIZE }).map((_, r) => (
                <div key={r} className="grid grid-cols-11 gap-0.5 mb-0.5">
                  <div className="flex items-center justify-center type-mono-xs text-[var(--fg-subtle)]">{r + 1}</div>
                  {Array.from({ length: BS_SIZE }).map((__, c) => {
                    const hasShip = draftCells.has(`${r},${c}`);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => handlePlaceCell(r, c)}
                        className={cx(
                          "aspect-square rounded-[4px] border border-[#141413]/30 cursor-pointer transition-all duration-150 touch-game",
                          hasShip ? "bg-gradient-to-br from-[#5a5c5e] to-[#2e2f30] scale-[0.96] shadow-inner" : "bg-[#2e4c68] hover:bg-[#3a6185] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                        )}
                        aria-label={`Place at ${COLS[c]}${r + 1}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Your Fleet Grid */}
          <div>
            <p className="type-mono-xs text-[var(--fg-subtle)] mb-2">YOUR FLEET ({me.name})</p>
            <div className="w-full max-w-[420px] mx-auto lg:mx-0">
              <div className="grid grid-cols-11 gap-0.5 mb-0.5 text-center type-mono-xs text-[var(--fg-subtle)]">
                <div />
                {COLS.map((c) => (
                  <div key={c}>{c}</div>
                ))}
              </div>
              {Array.from({ length: BS_SIZE }).map((_, r) => (
                <div key={r} className="grid grid-cols-11 gap-0.5 mb-0.5">
                  <div className="flex items-center justify-center type-mono-xs text-[var(--fg-subtle)]">{r + 1}</div>
                  {Array.from({ length: BS_SIZE }).map((__, c) => {
                    const k = `${r},${c}`;
                    const shipHere = myShipCells.has(k);
                    const shot = opp.shotsFired[k];
                    const isFresh = lastShotKey === `${opp.id}:${k}`;
                    return (
                      <div
                        key={c}
                        className={cx(
                          "relative aspect-square rounded-[4px] border border-[#141413]/30 flex items-center justify-center overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]",
                          shipHere ? "bg-gradient-to-br from-[#dde2e5] to-[#b5bcc2]" : "bg-[#2e4c68]"
                        )}
                      >
                        {isFresh && (
                          <span className="absolute inset-0 rounded-full border-2 border-[#faf9f5] animate-ripple" />
                        )}
                        {shot === "hit" && <span className="w-[62%] h-[62%] rounded-full disc-3d-ruby animate-disc-pop" />}
                        {shot === "miss" && <span className="w-[34%] h-[34%] rounded-full disc-3d-ivory animate-disc-pop" />}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Target Waters Grid */}
          <div>
            <p className="type-mono-xs text-[var(--fg-subtle)] mb-2">TARGET WATERS ({opp.name})</p>
            <div className="w-full max-w-[420px] mx-auto lg:mx-0">
              <div className="grid grid-cols-11 gap-0.5 mb-0.5 text-center type-mono-xs text-[var(--fg-subtle)]">
                <div />
                {COLS.map((c) => (
                  <div key={c}>{c}</div>
                ))}
              </div>
              {Array.from({ length: BS_SIZE }).map((_, r) => (
                <div key={r} className="grid grid-cols-11 gap-0.5 mb-0.5">
                  <div className="flex items-center justify-center type-mono-xs text-[var(--fg-subtle)]">{r + 1}</div>
                  {Array.from({ length: BS_SIZE }).map((__, c) => {
                    const k = `${r},${c}`;
                    const shot = me.shotsFired[k];
                    const sunk = oppSunkCells.has(k);
                    const isFresh = lastShotKey === `${me.id}:${k}`;
                    const clickable = canAct && state.stage === "battle" && !shot;
                    return (
                      <button
                        key={c}
                        type="button"
                        disabled={!clickable}
                        onClick={() => handleAttack(r, c)}
                        aria-label={`Fire ${COLS[c]}${r + 1}`}
                        className={cx(
                          "relative aspect-square rounded-[4px] border border-[#141413]/30 flex items-center justify-center overflow-hidden transition-colors touch-game shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]",
                          sunk ? "bg-[#5c251f]" : "bg-[#2e4c68]",
                          clickable && "cursor-pointer hover:bg-[#3d658a] active:scale-95"
                        )}
                      >
                        {isFresh && (
                          <span className="absolute inset-0 rounded-full border-2 border-[#faf9f5] animate-ripple" />
                        )}
                        {shot === "hit" && <span className="w-[62%] h-[62%] rounded-full disc-3d-ruby animate-disc-pop" />}
                        {shot === "miss" && <span className="w-[34%] h-[34%] rounded-full disc-3d-ivory animate-disc-pop" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
