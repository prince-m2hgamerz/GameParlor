"use client";

import React from "react";
import dynamic from "next/dynamic";
import type { InstantGameSlug } from "@/games/types";

const loading = () => (
  <div className="w-full max-w-[520px] mx-auto aspect-square rounded-[14px] bg-[var(--bg-strong)] animate-pulse flex items-center justify-center type-mono-xs text-[var(--fg-subtle)]">
    LOADING GAME...
  </div>
);

const LevelDevilGame = dynamic(() => import("./LevelDevilGame").then((m) => m.LevelDevilGame), { ssr: false, loading });
const MinesweeperGame = dynamic(() => import("./MinesweeperGame").then((m) => m.MinesweeperGame), { ssr: false, loading });
const SudokuGame = dynamic(() => import("./SudokuGame").then((m) => m.SudokuGame), { ssr: false, loading });
const Game2048 = dynamic(() => import("./Game2048").then((m) => m.Game2048), { ssr: false, loading });
const SnakeGame = dynamic(() => import("./SnakeGame").then((m) => m.SnakeGame), { ssr: false, loading });
const BrickBreakerGame = dynamic(() => import("./BrickBreakerGame").then((m) => m.BrickBreakerGame), { ssr: false, loading });
const PongDuelGame = dynamic(() => import("./PongDuelGame").then((m) => m.PongDuelGame), { ssr: false, loading });
const PenaltyShootoutGame = dynamic(() => import("./PenaltyShootoutGame").then((m) => m.PenaltyShootoutGame), { ssr: false, loading });
const DotsBoxesGame = dynamic(() => import("./DotsBoxesGame").then((m) => m.DotsBoxesGame), { ssr: false, loading });
const GomokuGame = dynamic(() => import("./GomokuGame").then((m) => m.GomokuGame), { ssr: false, loading });
const BlackjackGame = dynamic(() => import("./BlackjackGame").then((m) => m.BlackjackGame), { ssr: false, loading });
const SolitaireGame = dynamic(() => import("./SolitaireGame").then((m) => m.SolitaireGame), { ssr: false, loading });
const SimonEchoGame = dynamic(() => import("./SimonEchoGame").then((m) => m.SimonEchoGame), { ssr: false, loading });
const WhackATileGame = dynamic(() => import("./WhackATileGame").then((m) => m.WhackATileGame), { ssr: false, loading });
const WordGuessGame = dynamic(() => import("./WordGuessGame").then((m) => m.WordGuessGame), { ssr: false, loading });
const QuickMathGame = dynamic(() => import("./QuickMathGame").then((m) => m.QuickMathGame), { ssr: false, loading });
const MancalaGame = dynamic(() => import("./MancalaGame").then((m) => m.MancalaGame), { ssr: false, loading });
const GoGame = dynamic(() => import("./GoGame").then((m) => m.GoGame), { ssr: false, loading });
const MahjongSolitaireGame = dynamic(() => import("./MahjongSolitaireGame").then((m) => m.MahjongSolitaireGame), { ssr: false, loading });
const MicroCircuitGame = dynamic(() => import("./MicroCircuitGame").then((m) => m.MicroCircuitGame), { ssr: false, loading });
const PokerPracticeGame = dynamic(() => import("./PokerPracticeGame").then((m) => m.PokerPracticeGame), { ssr: false, loading });
const EchoLabyrinthGame = dynamic(() => import("./EchoLabyrinthGame").then((m) => m.EchoLabyrinthGame), { ssr: false, loading });
const DontTrustUIGame = dynamic(() => import("./DontTrustUIGame").then((m) => m.DontTrustUIGame), { ssr: false, loading });
const RageFlappyGame = dynamic(() => import("./RageFlappyGame").then((m) => m.RageFlappyGame), { ssr: false, loading });
const TrollQuizGame = dynamic(() => import("./TrollQuizGame").then((m) => m.TrollQuizGame), { ssr: false, loading });
const LyingMazeGame = dynamic(() => import("./LyingMazeGame").then((m) => m.LyingMazeGame), { ssr: false, loading });
const RageSnakeGame = dynamic(() => import("./RageSnakeGame").then((m) => m.RageSnakeGame), { ssr: false, loading });

export function InstantGameRenderer({ slug }: { slug: InstantGameSlug }) {
  switch (slug) {
    case "level-devil":
      return <LevelDevilGame />;
    case "minesweeper":
      return <MinesweeperGame />;
    case "sudoku":
      return <SudokuGame />;
    case "2048":
      return <Game2048 />;
    case "snake":
      return <SnakeGame />;
    case "brick-breaker":
      return <BrickBreakerGame />;
    case "pong-duel":
      return <PongDuelGame />;
    case "penalty-shootout":
      return <PenaltyShootoutGame />;
    case "dots-and-boxes":
      return <DotsBoxesGame />;
    case "gomoku":
      return <GomokuGame />;
    case "blackjack-21":
      return <BlackjackGame />;
    case "solitaire":
      return <SolitaireGame />;
    case "simon-echo":
      return <SimonEchoGame />;
    case "whack-a-tile":
      return <WhackATileGame />;
    case "word-guess":
      return <WordGuessGame />;
    case "quick-math":
      return <QuickMathGame />;
    case "mancala":
      return <MancalaGame />;
    case "go-9x9":
      return <GoGame />;
    case "mahjong-solitaire":
      return <MahjongSolitaireGame />;
    case "micro-circuit":
      return <MicroCircuitGame />;
    case "poker-practice":
      return <PokerPracticeGame />;
    case "echo-labyrinth":
      return <EchoLabyrinthGame />;
    case "dont-trust-ui":
      return <DontTrustUIGame />;
    case "rage-flappy":
      return <RageFlappyGame />;
    case "troll-quiz":
      return <TrollQuizGame />;
    case "lying-maze":
      return <LyingMazeGame />;
    case "rage-snake":
      return <RageSnakeGame />;
    default:
      return null;
  }
}
