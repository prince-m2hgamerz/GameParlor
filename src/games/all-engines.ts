import type { GameModule, MultiplayerGameSlug } from "./types";
import { ticTacToeModule } from "./tic-tac-toe/engine";
import { ludoModule } from "./ludo/engine";
import { chessModule } from "./chess/engine";
import { snakesLaddersModule } from "./snakes-ladders/engine";
import { checkersModule } from "./checkers/engine";
import { connectFourModule } from "./connect-four/engine";
import { reversiModule } from "./reversi/engine";
import { backgammonModule } from "./backgammon/engine";
import { battleshipModule } from "./battleship/engine";
import { memoryMatchModule } from "./memory-match/engine";

export const GAME_MODULES: Record<MultiplayerGameSlug, GameModule<any, any, any>> = {
  "tic-tac-toe": ticTacToeModule,
  ludo: ludoModule,
  chess: chessModule,
  "snakes-ladders": snakesLaddersModule,
  checkers: checkersModule,
  "connect-four": connectFourModule,
  reversi: reversiModule,
  backgammon: backgammonModule,
  battleship: battleshipModule,
  "memory-match": memoryMatchModule,
};

export function getGameModule(slug: string): GameModule<any, any, any> | undefined {
  return (GAME_MODULES as Record<string, GameModule<any, any, any> | undefined>)[slug];
}
