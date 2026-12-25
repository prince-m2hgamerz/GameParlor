"use client";

import React, { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

type Suit = "♠" | "♥" | "♦" | "♣";
interface SCard { id: string; rank: number; suit: Suit; faceUp: boolean; }
const SUITS: Suit[] = ["♠", "♥", "♦", "♣"];
const RANK_LABEL: Record<number, string> = { 1: "A", 11: "J", 12: "Q", 13: "K" };
const isRed = (s: Suit) => s === "♥" || s === "♦";

function newKlondike() {
  const deck: SCard[] = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ id: `${suit}${rank}`, rank, suit, faceUp: false });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const tableau: SCard[][] = [];
  for (let c = 0; c < 7; c++) {
    const col: SCard[] = [];
    for (let r = 0; r <= c; r++) {
      const card = deck.pop()!;
      if (r === c) card.faceUp = true;
      col.push(card);
    }
    tableau.push(col);
  }
  return {
    stock: deck,
    waste: [] as SCard[],
    foundations: [[], [], [], []] as SCard[][],
    tableau,
  };
}

type Selection =
  | { from: "waste" }
  | { from: "tab"; col: number; idx: number };

export function SolitaireGame() {
  const [game, setGame] = useState(newKlondike);
  const [sel, setSel] = useState<Selection | null>(null);
  const [moves, setMoves] = useState(0);

  const won = game.foundations.every((f) => f.length === 13);

  function reset() {
    setGame(newKlondike());
    setSel(null);
    setMoves(0);
  }

  function drawStock() {
    setSel(null);
    setGame((g) => {
      if (g.stock.length === 0) {
        return { ...g, stock: [...g.waste].reverse().map((c) => ({ ...c, faceUp: false })), waste: [] };
      }
      const nextStock = [...g.stock];
      const top = { ...nextStock.pop()!, faceUp: true };
      return { ...g, stock: nextStock, waste: [...g.waste, top] };
    });
    sfx.flip();
  }

  function getSelectedCards(): SCard[] {
    if (!sel) return [];
    if (sel.from === "waste") return game.waste.length ? [game.waste[game.waste.length - 1]] : [];
    return game.tableau[sel.col].slice(sel.idx);
  }

  function tryMoveToFoundation(card: SCard, fIdx: number, source: Selection): boolean {
    const pile = game.foundations[fIdx];
    const ok = pile.length === 0 ? card.rank === 1 : pile[pile.length - 1].suit === card.suit && card.rank === pile[pile.length - 1].rank + 1;
    if (!ok) return false;
    setGame((g) => {
      const nextF = g.foundations.map((p) => [...p]);
      nextF[fIdx].push(card);
      const nextT = g.tableau.map((p) => [...p]);
      let nextW = [...g.waste];
      if (source.from === "waste") nextW = nextW.slice(0, -1);
      else {
        nextT[source.col].pop();
        const col = nextT[source.col];
        if (col.length > 0) col[col.length - 1] = { ...col[col.length - 1], faceUp: true };
      }
      return { ...g, foundations: nextF, tableau: nextT, waste: nextW };
    });
    setMoves((m) => m + 1);
    setSel(null);
    sfx.flip();
    return true;
  }

  function autoSend(source: Selection, card: SCard) {
    for (let i = 0; i < 4; i++) {
      if (tryMoveToFoundation(card, i, source)) return true;
    }
    return false;
  }

  function moveToTableau(targetCol: number) {
    if (!sel) return;
    const moving = getSelectedCards();
    if (moving.length === 0) return;
    const lead = moving[0];
    const dest = game.tableau[targetCol];
    const ok = dest.length === 0
      ? lead.rank === 13
      : isRed(lead.suit) !== isRed(dest[dest.length - 1].suit) && lead.rank === dest[dest.length - 1].rank - 1;
    if (!ok) return;

    setGame((g) => {
      const nextT = g.tableau.map((p) => [...p]);
      let nextW = [...g.waste];
      if (sel.from === "waste") nextW = nextW.slice(0, -1);
      else {
        if (sel.col === targetCol) return g;
        nextT[sel.col] = nextT[sel.col].slice(0, sel.idx);
        const src = nextT[sel.col];
        if (src.length > 0) src[src.length - 1] = { ...src[src.length - 1], faceUp: true };
      }
      nextT[targetCol] = [...nextT[targetCol], ...moving];
      return { ...g, tableau: nextT, waste: nextW };
    });
    setMoves((m) => m + 1);
    setSel(null);
    sfx.place();
  }

  return (
    <div className="w-full max-w-[660px] mx-auto flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span className="type-mono-xs text-[var(--fg-muted)]">MOVES: {moves} {won ? "· SOLVED!" : ""}</span>
        <Button variant="small" onClick={reset}><RotateCcw className="w-3.5 h-3.5" /> New deal</Button>
      </div>

      <div className="rounded-[16px] felt-board border-[4px] border-[#3c2f26] p-2 sm:p-5 space-y-4 sm:space-y-5 overflow-hidden touch-game">
        {/* Top Row: Stock, Waste, Spacer & 4 Foundations on unified 7-col grid */}
        <div className="grid grid-cols-7 gap-1 sm:gap-2 w-full">
          <button
            type="button"
            onClick={drawStock}
            aria-label="Draw from stock"
            className={cx(
              "w-full aspect-[5/7] rounded-[6px] sm:rounded-[7px] text-[#faf9f5] type-mono-xs cursor-pointer transition-transform active:scale-95 flex items-center justify-center touch-game",
              game.stock.length > 0
                ? "card-back-pattern border border-[#141413]"
                : "bg-[#1f422f]/60 border border-dashed border-[#faf9f5]/45 text-base sm:text-lg"
            )}
          >
            <span className={cx(game.stock.length > 0 && "px-1 py-0.5 rounded bg-[#141413]/75 text-[10px]")}>
              {game.stock.length > 0 ? game.stock.length : "↻"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (game.waste.length === 0) return;
              const top = game.waste[game.waste.length - 1];
              if (sel?.from === "waste") {
                if (!autoSend({ from: "waste" }, top)) setSel(null);
              } else {
                setSel({ from: "waste" });
              }
            }}
            className={cx(
              "w-full aspect-[5/7] rounded-[6px] sm:rounded-[7px] border flex flex-col items-center justify-center cursor-pointer transition-all touch-game min-w-0",
              game.waste.length === 0
                ? "bg-transparent border-dashed border-[#faf9f5]/40"
                : sel?.from === "waste"
                  ? "card-linen border-[#141413] ring-2 ring-[#f1cf6d] -translate-y-1"
                  : "card-linen border-[#c2beb0]"
            )}
          >
            {game.waste.length > 0 && (() => {
              const c = game.waste[game.waste.length - 1];
              return <span className={cx("font-bold text-[11px] sm:text-base leading-none", isRed(c.suit) ? "text-[#b63c32]" : "text-[#141413]")}>{RANK_LABEL[c.rank] || c.rank}{c.suit}</span>;
            })()}
          </button>

          {/* Empty spacer separating stock/waste from 4 foundations */}
          <div aria-hidden="true" />

          {game.foundations.map((pile, fIdx) => {
            const top = pile[pile.length - 1];
            return (
              <button
                key={fIdx}
                type="button"
                onClick={() => {
                  const moving = getSelectedCards();
                  if (sel && moving.length === 1) tryMoveToFoundation(moving[0], fIdx, sel);
                }}
                aria-label={`Foundation ${SUITS[fIdx]}`}
                className={cx(
                  "w-full aspect-[5/7] rounded-[6px] sm:rounded-[7px] border flex items-center justify-center cursor-pointer transition-all touch-game min-w-0",
                  top ? "card-linen border-[#c2beb0]" : "bg-[#1e3f2d]/65 border-dashed border-[#faf9f5]/45 text-[#faf9f5]/55"
                )}
              >
                {top ? (
                  <span className={cx("font-bold text-[11px] sm:text-base leading-none", isRed(top.suit) ? "text-[#b63c32]" : "text-[#141413]")}>
                    {RANK_LABEL[top.rank] || top.rank}{top.suit}
                  </span>
                ) : (
                  <span className="text-sm sm:text-lg">{SUITS[fIdx]}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* 7 Tableau Columns */}
        <div className="grid grid-cols-7 gap-1 sm:gap-2 w-full min-h-[260px]">
          {game.tableau.map((col, cIdx) => (
            <div key={cIdx} className="flex flex-col min-w-0">
              {col.length === 0 ? (
                <button
                  type="button"
                  onClick={() => moveToTableau(cIdx)}
                  className="w-full h-16 sm:h-20 rounded-[7px] border border-dashed border-[#faf9f5]/40 bg-[#1e3f2d]/45 cursor-pointer touch-game"
                  aria-label={`Empty column ${cIdx + 1}`}
                />
              ) : (
                col.map((card, idx) => {
                  const isSelected = sel?.from === "tab" && sel.col === cIdx && idx >= sel.idx;
                  const isTop = idx === col.length - 1;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        if (!card.faceUp) return;
                        if (sel) {
                          if (sel.from === "tab" && sel.col === cIdx && sel.idx === idx && isTop) {
                            if (!autoSend({ from: "tab", col: cIdx, idx }, card)) setSel(null);
                            return;
                          }
                          if (isTop && !(sel.from === "tab" && sel.col === cIdx)) {
                            moveToTableau(cIdx);
                            return;
                          }
                        }
                        setSel({ from: "tab", col: cIdx, idx });
                      }}
                      className={cx(
                        "w-full h-[54px] sm:h-16 rounded-[7px] border px-1 pt-1 text-left flex items-start justify-between cursor-pointer -mt-8 first:mt-0 transition-all touch-game",
                        card.faceUp
                          ? isSelected
                            ? "card-linen border-[#141413] ring-2 ring-[#f1cf6d] -translate-y-0.5 z-10"
                            : "card-linen border-[#c2beb0] hover:brightness-98"
                          : "card-back-pattern border-[#141413]"
                      )}
                    >
                      {card.faceUp && (
                        <span className={cx("font-bold text-[10px] sm:text-xs leading-none", isRed(card.suit) ? "text-[#b63c32]" : "text-[#141413]")}>
                          {RANK_LABEL[card.rank] || card.rank}{card.suit}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          ))}
        </div>
      </div>
      <p className="type-mono-xs text-[var(--fg-subtle)] text-center">TAP TO SELECT · TAP TWICE TO AUTO-STACK TO FOUNDATION</p>
    </div>
  );
}
