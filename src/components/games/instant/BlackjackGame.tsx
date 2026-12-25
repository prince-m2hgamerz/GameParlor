"use client";

import React, { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

interface Card { rank: string; suit: "♠" | "♥" | "♦" | "♣"; value: number; }
const RANKS: Array<[string, number]> = [
  ["A", 11], ["2", 2], ["3", 3], ["4", 4], ["5", 5], ["6", 6], ["7", 7], ["8", 8], ["9", 9], ["10", 10], ["J", 10], ["Q", 10], ["K", 10],
];
const SUITS: Card["suit"][] = ["♠", "♥", "♦", "♣"];

function freshDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) for (const [rank, value] of RANKS) deck.push({ rank, suit, value });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function handTotal(cards: Card[]): number {
  let total = cards.reduce((s, c) => s + c.value, 0);
  let aces = cards.filter((c) => c.rank === "A").length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

function CardView({ card, hidden }: { card: Card; hidden?: boolean }) {
  const red = card.suit === "♥" || card.suit === "♦";
  if (hidden) {
    return (
      <div className="w-[62px] h-[92px] sm:w-20 sm:h-[116px] rounded-[9px] card-back-pattern border border-[#141413] flex items-center justify-center shrink-0 animate-disc-pop">
        <span className="w-6 h-6 rounded-full border border-[#faf9f5]/45 bg-[#1f3347]/80 flex items-center justify-center">
          <span className="w-2 h-2 rounded-full bg-[#e6c77a]/85" />
        </span>
      </div>
    );
  }
  return (
    <div
      className={cx(
        "w-[62px] h-[92px] sm:w-20 sm:h-[116px] rounded-[9px] card-linen border border-[#c8c4b6] p-1.5 sm:p-2 flex flex-col justify-between shrink-0 animate-disc-pop select-none",
        red ? "text-[#b63c32]" : "text-[#141413]"
      )}
    >
      <div className="flex flex-col leading-none">
        <span className="font-bold text-xs sm:text-sm">{card.rank}</span>
        <span className="text-[10px] sm:text-xs -mt-0.5">{card.suit}</span>
      </div>
      <span className="text-2xl sm:text-3xl text-center leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.75)]">
        {card.suit}
      </span>
      <div className="flex flex-col leading-none self-end rotate-180">
        <span className="font-bold text-xs sm:text-sm">{card.rank}</span>
        <span className="text-[10px] sm:text-xs -mt-0.5">{card.suit}</span>
      </div>
    </div>
  );
}

export function BlackjackGame() {
  const [chips, setChips] = useState(500);
  const [bet, setBet] = useState(25);
  const [deck, setDeck] = useState<Card[]>([]);
  const [player, setPlayer] = useState<Card[]>([]);
  const [dealer, setDealer] = useState<Card[]>([]);
  const [stage, setStage] = useState<"bet" | "play" | "done">("bet");
  const [msg, setMsg] = useState("Virtual chips only — pick stake and Deal.");

  function deal() {
    const stake = Math.min(bet, Math.max(25, chips));
    const d = freshDeck();
    const p = [d.pop()!, d.pop()!];
    const dl = [d.pop()!, d.pop()!];
    setChips((c) => c - stake);
    setBet(stake);
    setDeck(d);
    setPlayer(p);
    setDealer(dl);
    sfx.flip();
    if (handTotal(p) === 21) {
      const winAmt = Math.round(stake * 2.5);
      setChips((c) => c + winAmt);
      setStage("done");
      setMsg("Blackjack 21! (+2.5×)");
      sfx.win();
    } else {
      setStage("play");
      setMsg("Hit or Stand.");
    }
  }

  function hit() {
    if (stage !== "play") return;
    const d = [...deck];
    const next = [...player, d.pop()!];
    setDeck(d);
    setPlayer(next);
    sfx.flip();
    if (handTotal(next) > 21) {
      setStage("done");
      setMsg("Bust! Dealer wins.");
      sfx.lose();
    }
  }

  function resolveDealer(curPlayer: Card[], curDeck: Card[], curBet: number) {
    const d = [...curDeck];
    const dl = [...dealer];
    while (handTotal(dl) < 17) dl.push(d.pop()!);
    const pt = handTotal(curPlayer);
    const dt = handTotal(dl);
    setDeck(d);
    setDealer(dl);
    setStage("done");
    if (dt > 21 || pt > dt) {
      setChips((c) => c + curBet * 2);
      setMsg(dt > 21 ? "Dealer busted — You win!" : "You win!");
      sfx.win();
    } else if (pt === dt) {
      setChips((c) => c + curBet);
      setMsg("Push (Tie).");
    } else {
      setMsg("Dealer wins.");
      sfx.lose();
    }
  }

  function doubleDown() {
    if (stage !== "play" || player.length !== 2 || chips < bet) return;
    setChips((c) => c - bet);
    const d = [...deck];
    const next = [...player, d.pop()!];
    setPlayer(next);
    if (handTotal(next) > 21) {
      setDeck(d);
      setStage("done");
      setMsg("Bust on double!");
      sfx.lose();
    } else {
      resolveDealer(next, d, bet * 2);
    }
  }

  return (
    <div className="w-full max-w-[540px] mx-auto flex flex-col gap-4">
      <div className="flex items-center justify-between rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] px-4 py-3">
        <div>
          <span className="type-mono-xs text-[var(--fg-subtle)]">VIRTUAL CHIPS ONLY</span>
          <div className="type-title-sm">{msg}</div>
        </div>
        <div className="text-right">
          <div className="type-heading-md">{chips}</div>
          {chips === 0 && stage !== "play" && (
            <button type="button" onClick={() => setChips(500)} className="type-mono-xs underline cursor-pointer">Refill 500</button>
          )}
        </div>
      </div>

      {/* Felt Table */}
      <div className="rounded-[18px] felt-board border-[4px] border-[#3c2f26] p-4 sm:p-6 space-y-6 text-[#faf9f5] touch-game">
        <div>
          <p className="type-mono-xs text-[#e8e6dc] mb-2">
            DEALER {stage === "play" ? "" : dealer.length > 0 ? `· ${handTotal(dealer)}` : ""}
          </p>
          <div className="flex flex-wrap gap-2 min-h-[112px]">
            {dealer.map((c, i) => <CardView key={i} card={c} hidden={stage === "play" && i === 1} />)}
          </div>
        </div>

        <div>
          <p className="type-mono-xs text-[#e8e6dc] mb-2">
            YOU {player.length > 0 ? `· ${handTotal(player)}` : ""}
          </p>
          <div className="flex flex-wrap gap-2 min-h-[112px]">
            {player.map((c, i) => <CardView key={i} card={c} />)}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {stage === "bet" || stage === "done" ? (
          <>
            <div className="flex gap-1.5">
              {[25, 50, 100].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setBet(val)}
                  className={cx(
                    "h-8 px-3 rounded-full type-mono-xs border cursor-pointer",
                    bet === val ? "bg-[#141413] text-[#faf9f5] border-[#141413]" : "bg-[var(--bg-card)] border-[var(--line)]"
                  )}
                >
                  {val}
                </button>
              ))}
            </div>
            <Button variant="primary" disabled={chips < 25} onClick={deal}>
              <RotateCcw className="w-3.5 h-3.5" /> Deal
            </Button>
          </>
        ) : (
          <div className="flex flex-wrap gap-2 w-full justify-end">
            <Button variant="primary" onClick={hit}>Hit</Button>
            <Button variant="secondary" onClick={() => resolveDealer(player, deck, bet)}>Stand</Button>
            <Button variant="secondary" disabled={player.length !== 2 || chips < bet} onClick={doubleDown}>Double</Button>
          </div>
        )}
      </div>
    </div>
  );
}
