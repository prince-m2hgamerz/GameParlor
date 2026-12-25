"use client";

import React, { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

interface PCard { r: number; s: "♠" | "♥" | "♦" | "♣"; }
const SUITS: PCard["s"][] = ["♠", "♥", "♦", "♣"];
const R_LABEL: Record<number, string> = { 14: "A", 13: "K", 12: "Q", 11: "J" };

function buildDeck(): PCard[] {
  const deck: PCard[] = [];
  for (const s of SUITS) for (let r = 2; r <= 14; r++) deck.push({ r, s });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function eval5(cards: PCard[]): number {
  const ranks = cards.map((c) => c.r).sort((a, b) => b - a);
  const suits = new Set(cards.map((c) => c.s));
  const flush = suits.size === 1;
  const counts = new Map<number, number>();
  ranks.forEach((r) => counts.set(r, (counts.get(r) || 0) + 1));
  const groups = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  let straight = ranks[0] - ranks[4] === 4 && counts.size === 5;
  let straightHigh = ranks[0];
  if (!straight && ranks.join(",") === "14,5,4,3,2") {
    straight = true;
    straightHigh = 5;
  }

  let cat = 0;
  if (straight && flush) cat = 8;
  else if (groups[0][1] === 4) cat = 7;
  else if (groups[0][1] === 3 && groups[1]?.[1] === 2) cat = 6;
  else if (flush) cat = 5;
  else if (straight) cat = 4;
  else if (groups[0][1] === 3) cat = 3;
  else if (groups[0][1] === 2 && groups[1]?.[1] === 2) cat = 2;
  else if (groups[0][1] === 2) cat = 1;

  const tie = straight
    ? [straightHigh, 0, 0, 0, 0]
    : [...groups.flatMap(([r, cnt]) => Array(cnt).fill(r)), 0, 0, 0, 0, 0].slice(0, 5);
  return cat * 1e10 + tie[0] * 1e8 + tie[1] * 1e6 + tie[2] * 1e4 + tie[3] * 1e2 + tie[4];
}

function bestOf7(cards: PCard[]): { score: number; label: string } {
  let best = 0;
  const n = cards.length;
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      for (let c = b + 1; c < n; c++) {
        for (let d = c + 1; d < n; d++) {
          for (let e = d + 1; e < n; e++) {
            const sc = eval5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (sc > best) best = sc;
          }
        }
      }
    }
  }
  const cat = Math.floor(best / 1e10);
  const NAMES = ["High Card", "Pair", "Two Pair", "Trips", "Straight", "Flush", "Full House", "Quads", "Straight Flush"];
  return { score: best, label: NAMES[cat] || "Hand" };
}

function MiniCard({ card, hidden }: { card: PCard; hidden?: boolean }) {
  if (hidden) {
    return (
      <div className="w-11 h-16 sm:w-14 sm:h-20 rounded-[7px] card-back-pattern border border-[#141413] shrink-0" />
    );
  }
  const red = card.s === "♥" || card.s === "♦";
  return (
    <div
      className={cx(
        "w-11 h-16 sm:w-14 sm:h-20 rounded-[7px] card-linen border border-[#c2beb0] p-1 sm:p-1.5 flex flex-col justify-between shrink-0 animate-disc-pop",
        red ? "text-[#b63c32]" : "text-[#141413]"
      )}
    >
      <span className="font-bold text-xs leading-none">{R_LABEL[card.r] || card.r}</span>
      <span className="text-lg sm:text-xl text-center leading-none">{card.s}</span>
      <span className="font-bold text-xs leading-none self-end rotate-180">{R_LABEL[card.r] || card.r}</span>
    </div>
  );
}

interface BotSeat {
  name: string;
  chips: number;
  cards: [PCard, PCard];
  folded: boolean;
  style: "tight" | "balanced" | "bold";
}

type Street = "preflop" | "flop" | "turn" | "river" | "showdown";

export function PokerPracticeGame() {
  const [youChips, setYouChips] = useState(1000);
  const [deck, setDeck] = useState<PCard[]>([]);
  const [youCards, setYouCards] = useState<PCard[]>([]);
  const [bots, setBots] = useState<BotSeat[]>([]);
  const [board, setBoard] = useState<PCard[]>([]);
  const [pot, setPot] = useState(0);
  const [street, setStreet] = useState<Street>("showdown");
  const [youFolded, setYouFolded] = useState(false);
  const [msg, setMsg] = useState("Free virtual points only — tap Deal Hand.");

  function dealHand() {
    const ante = 20;
    const baseStack = youChips < ante ? 1000 : youChips;
    const d = buildDeck();
    const yc: PCard[] = [d.pop()!, d.pop()!];
    const b: BotSeat[] = [
      { name: "Rook Bot", chips: 980, cards: [d.pop()!, d.pop()!], folded: false, style: "balanced" },
      { name: "Viper Bot", chips: 980, cards: [d.pop()!, d.pop()!], folded: false, style: "bold" },
      { name: "Owl Bot", chips: 980, cards: [d.pop()!, d.pop()!], folded: false, style: "tight" },
    ];
    const fullBoard: PCard[] = [d.pop()!, d.pop()!, d.pop()!, d.pop()!, d.pop()!];
    setDeck(fullBoard);
    setBoard([]);
    setYouCards(yc);
    setBots(b);
    setYouChips(baseStack - ante);
    setPot(ante * 4);
    setYouFolded(false);
    setStreet("preflop");
    sfx.flip();
    setMsg("Pre-Flop — Check, Bet +40, or Fold.");
  }

  function advanceStreet(addedBet: number, nextBots: BotSeat[], nextPot: number, nextFolded: boolean) {
    if (nextFolded) {
      setStreet("showdown");
      setBoard(deck);
      setMsg("Folded — Bots split the pot.");
      sfx.lose();
      return;
    }

    if (street === "preflop") {
      setBoard(deck.slice(0, 3));
      setStreet("flop");
      setMsg(`Flop dealt${addedBet > 0 ? ` (+${addedBet} bet)` : ""}. Your move.`);
      sfx.flip();
    } else if (street === "flop") {
      setBoard(deck.slice(0, 4));
      setStreet("turn");
      setMsg("Turn card dealt. Check, Bet +40, or Fold.");
      sfx.flip();
    } else if (street === "turn") {
      setBoard(deck.slice(0, 5));
      setStreet("river");
      setMsg("River card dealt! Final action before Showdown.");
      sfx.flip();
    } else if (street === "river") {
      const fullBoard = deck.slice(0, 5);
      setBoard(fullBoard);
      setStreet("showdown");
      const youEval = bestOf7([...youCards, ...fullBoard]);
      const activeBots = nextBots.filter((bt) => !bt.folded);
      let topScore = youEval.score;
      let winner = `You (${youEval.label})`;
      let won = true;

      for (const bt of activeBots) {
        const be = bestOf7([...bt.cards, ...fullBoard]);
        if (be.score > topScore) {
          topScore = be.score;
          winner = `${bt.name} (${be.label})`;
          won = false;
        }
      }
      if (won) {
        setYouChips((c) => c + nextPot);
        sfx.win();
      } else sfx.lose();
      setMsg(`Showdown: ${winner} wins ${nextPot} virtual pts!`);
    }
  }

  function act(kind: "check" | "bet" | "fold") {
    if (street === "showdown" || youCards.length === 0) return;
    if (kind === "fold") {
      setYouFolded(true);
      advanceStreet(0, bots, pot, true);
      return;
    }
    const betAmt = kind === "bet" ? Math.min(40, youChips) : 0;
    if (betAmt > 0) setYouChips((c) => c - betAmt);

    let extraPot = betAmt;
    const nextBots = bots.map((bt) => {
      if (bt.folded) return bt;
      if (betAmt > 0) {
        const foldChance = bt.style === "tight" ? 0.35 : bt.style === "balanced" ? 0.2 : 0.1;
        if (Math.random() < foldChance) return { ...bt, folded: true };
        extraPot += betAmt;
      }
      return bt;
    });

    setBots(nextBots);
    setPot((p) => p + extraPot);
    advanceStreet(betAmt, nextBots, pot + extraPot, false);
  }

  const yourHandLabel =
    youCards.length === 2 ? bestOf7([...youCards, ...board]).label : "Ready";

  return (
    <div className="w-full max-w-[660px] mx-auto flex flex-col gap-4 board-lock touch-game">
      <div className="h-9 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 flex items-center justify-between gap-2">
        <span className="type-caption truncate">{msg}</span>
        <span className="type-mono-xs text-[var(--fg-muted)] shrink-0">
          VIRTUAL PTS: {youChips} · POT: {pot}
        </span>
      </div>

      {/* Felt Poker Table */}
      <div className="rounded-[18px] felt-board border-[4px] border-[#3c2f26] p-4 sm:p-6 space-y-5 text-[#faf9f5]">
        {/* Bot Opponents */}
        <div className="grid grid-cols-3 gap-2">
          {bots.map((bt) => (
            <div
              key={bt.name}
              className={cx(
                "rounded-[10px] bg-[#1e402d]/75 border border-[#faf9f5]/20 p-2 flex flex-col items-center gap-1.5",
                bt.folded && "opacity-45"
              )}
            >
              <span className="type-mono-xs truncate max-w-full">
                {bt.name} {bt.folded ? "(FOLD)" : ""}
              </span>
              <div className="flex gap-1">
                {bt.cards.map((c, idx) => (
                  <MiniCard key={idx} card={c} hidden={street !== "showdown" || bt.folded} />
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Community Board */}
        <div className="rounded-[12px] bg-[#1b3a29]/65 border border-[#faf9f5]/15 py-3 px-2 flex flex-col items-center gap-2 min-h-[112px]">
          <span className="type-mono-xs text-[#e8e6dc]">
            {street.toUpperCase()} · VIRTUAL POT {pot}
          </span>
          <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2 min-h-[76px] items-center">
            {board.map((c, idx) => (
              <MiniCard key={idx} card={c} />
            ))}
          </div>
        </div>

        {/* Player Hole Cards */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2.5">
            {youCards.map((c, idx) => (
              <MiniCard key={idx} card={c} hidden={youFolded} />
            ))}
            <div>
              <p className="type-mono-xs text-[#e8e6dc]">YOUR HAND</p>
              <p className="type-title-sm">{yourHandLabel}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {street === "showdown" || youCards.length === 0 ? (
              <Button variant="light" onClick={dealHand}>
                <RotateCcw className="w-3.5 h-3.5" /> Deal Hand
              </Button>
            ) : (
              <>
                <Button variant="light" onClick={() => act("check")}>Check / Call</Button>
                <Button variant="graphite" disabled={youChips < 40} onClick={() => act("bet")}>Bet +40</Button>
                <Button variant="small-dark" onClick={() => act("fold")}>Fold</Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
