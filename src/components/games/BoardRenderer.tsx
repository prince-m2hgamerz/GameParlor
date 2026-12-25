"use client";

import React from "react";
import dynamic from "next/dynamic";
import type { GameSlug } from "@/games/types";

const loadingFallback = () => (
  <div className="w-full py-20 text-center type-caption text-[var(--fg-muted)]">
    Loading board...
  </div>
);

const TicTacToeBoard = dynamic(
  () => import("./TicTacToeBoard").then((m) => m.TicTacToeBoard),
  { ssr: false, loading: loadingFallback }
);
const LudoBoard = dynamic(
  () => import("./LudoBoard").then((m) => m.LudoBoard),
  { ssr: false, loading: loadingFallback }
);
const ChessBoard = dynamic(
  () => import("./ChessBoard").then((m) => m.ChessBoard),
  { ssr: false, loading: loadingFallback }
);
const SnakesLaddersBoard = dynamic(
  () => import("./SnakesLaddersBoard").then((m) => m.SnakesLaddersBoard),
  { ssr: false, loading: loadingFallback }
);
const CheckersBoard = dynamic(
  () => import("./CheckersBoard").then((m) => m.CheckersBoard),
  { ssr: false, loading: loadingFallback }
);
const ConnectFourBoard = dynamic(
  () => import("./ConnectFourBoard").then((m) => m.ConnectFourBoard),
  { ssr: false, loading: loadingFallback }
);
const ReversiBoard = dynamic(
  () => import("./ReversiBoard").then((m) => m.ReversiBoard),
  { ssr: false, loading: loadingFallback }
);
const BackgammonBoard = dynamic(
  () => import("./BackgammonBoard").then((m) => m.BackgammonBoard),
  { ssr: false, loading: loadingFallback }
);
const BattleshipBoard = dynamic(
  () => import("./BattleshipBoard").then((m) => m.BattleshipBoard),
  { ssr: false, loading: loadingFallback }
);
const MemoryMatchBoard = dynamic(
  () => import("./MemoryMatchBoard").then((m) => m.MemoryMatchBoard),
  { ssr: false, loading: loadingFallback }
);

export function BoardRenderer({
  gameId,
  state,
  canAct,
  viewerId,
  mode,
  clocksDisplay,
  onMove,
  onUndo,
  onLoadFen,
  onAnimationChange,
}: {
  gameId: GameSlug;
  state: unknown;
  canAct: boolean;
  viewerId: string | null;
  mode: "ai" | "local" | "online";
  clocksDisplay?: Record<string, number>;
  onMove: (move: unknown) => void;
  onUndo?: () => void;
  onLoadFen?: (fen: string) => void;
  onAnimationChange?: (animating: boolean) => void;
}) {
  switch (gameId) {
    case "tic-tac-toe":
      return <TicTacToeBoard state={state as never} canAct={canAct} viewerId={viewerId} onMove={onMove as never} />;
    case "ludo":
      return <LudoBoard state={state as never} canAct={canAct} onMove={onMove as never} onAnimationChange={onAnimationChange} />;
    case "chess":
      return (
        <ChessBoard
          state={state as never}
          canAct={canAct}
          viewerId={viewerId}
          mode={mode}
          clocksDisplay={clocksDisplay}
          onMove={onMove as never}
          onUndo={onUndo}
          onLoadFen={onLoadFen}
          onAnimationChange={onAnimationChange}
        />
      );
    case "snakes-ladders":
      return <SnakesLaddersBoard state={state as never} canAct={canAct} onMove={onMove as never} onAnimationChange={onAnimationChange} />;
    case "checkers":
      return <CheckersBoard state={state as never} canAct={canAct} onMove={onMove as never} onAnimationChange={onAnimationChange} />;
    case "connect-four":
      return <ConnectFourBoard state={state as never} canAct={canAct} onMove={onMove as never} onAnimationChange={onAnimationChange} />;
    case "reversi":
      return <ReversiBoard state={state as never} canAct={canAct} onMove={onMove as never} onAnimationChange={onAnimationChange} />;
    case "backgammon":
      return <BackgammonBoard state={state as never} canAct={canAct} onMove={onMove as never} onAnimationChange={onAnimationChange} />;
    case "battleship":
      return <BattleshipBoard state={state as never} canAct={canAct} viewerId={viewerId} onMove={onMove as never} onAnimationChange={onAnimationChange} />;
    case "memory-match":
      return <MemoryMatchBoard state={state as never} canAct={canAct} onMove={onMove as never} onAnimationChange={onAnimationChange} />;
  }
}
