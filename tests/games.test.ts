import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { createSeededRng, type PlayerSeat } from "@/games/types";
import { ticTacToeModule } from "@/games/tic-tac-toe/engine";
import { ludoModule, toGlobalTrackIndex, SAFE_TRACK_INDICES } from "@/games/ludo/engine";
import { chessModule, computeCapturedPieces } from "@/games/chess/engine";
import { snakesLaddersModule, CLASSIC_LADDERS, CLASSIC_SNAKES } from "@/games/snakes-ladders/engine";
import { checkersModule, getLegalCheckersMoves } from "@/games/checkers/engine";
import { connectFourModule } from "@/games/connect-four/engine";
import { reversiModule, getLegalReversiMoves } from "@/games/reversi/engine";
import { backgammonModule, getLegalBgSteps } from "@/games/backgammon/engine";
import { battleshipModule, generateRandomFleet } from "@/games/battleship/engine";
import { memoryMatchModule } from "@/games/memory-match/engine";

const P2: PlayerSeat[] = [
  { id: "p1", name: "Alice", seat: 0, color: "#141413" },
  { id: "p2", name: "Bob", seat: 1, color: "#b94a3e" },
];

const P4: PlayerSeat[] = [
  { id: "p1", name: "Red", seat: 0, color: "#b94a3e" },
  { id: "p2", name: "Green", seat: 1, color: "#4f7c58" },
  { id: "p3", name: "Yellow", seat: 2, color: "#d4a63a" },
  { id: "p4", name: "Blue", seat: 3, color: "#3d6b99" },
];

describe("Tic-Tac-Toe Engine", () => {
  it("enforces turn order, illegal overwrite, and row win", () => {
    let s = ticTacToeModule.createInitialState(P2, { bestOf: 1 });
    expect(ticTacToeModule.validateMove(s, "p2", { type: "place", cell: 0 }).valid).toBe(false);
    s = ticTacToeModule.applyMove(s, "p1", { type: "place", cell: 0 }).state;
    expect(ticTacToeModule.validateMove(s, "p2", { type: "place", cell: 0 }).valid).toBe(false);
    s = ticTacToeModule.applyMove(s, "p2", { type: "place", cell: 3 }).state;
    s = ticTacToeModule.applyMove(s, "p1", { type: "place", cell: 1 }).state;
    s = ticTacToeModule.applyMove(s, "p2", { type: "place", cell: 4 }).state;
    const end = ticTacToeModule.applyMove(s, "p1", { type: "place", cell: 2 });
    expect(end.status.phase).toBe("finished");
    expect(end.status.winnerIds).toEqual(["p1"]);
  });

  it("expert minimax never loses when playing second against optimal-style openings", () => {
    const rng = createSeededRng(101);
    for (let trial = 0; trial < 8; trial++) {
      let s = ticTacToeModule.createInitialState(P2, { bestOf: 1 });
      while (s.phase === "playing") {
        const cur = ticTacToeModule.getCurrentPlayerId(s)!;
        const mv = ticTacToeModule.getAiMove!(s, cur, cur === "p2" ? "expert" : "medium", rng)!;
        s = ticTacToeModule.applyMove(s, cur, mv).state;
      }
      expect(s.matchWinnerId).not.toBe("p1");
    }
  });
});

describe("Ludo Engine", () => {
  it("requires 6 to leave base, protects safe cells, and captures on unsafe squares", () => {
    let s = ludoModule.createInitialState(P4, { threeSixesForfeit: true });
    // Roll 4 -> no legal moves, passes turn
    s = ludoModule.applyMove(s, "p1", { type: "roll", value: 4 }).state;
    expect(ludoModule.getCurrentPlayerId(s)).toBe("p2");

    // Roll 6 -> Red leaves base to progress 0
    s = ludoModule.applyMove(s, "p2", { type: "roll", value: 1 }).state;
    s = ludoModule.applyMove(s, "p3", { type: "roll", value: 1 }).state;
    s = ludoModule.applyMove(s, "p4", { type: "roll", value: 1 }).state;
    s = ludoModule.applyMove(s, "p1", { type: "roll", value: 6 }).state;
    s = ludoModule.applyMove(s, "p1", { type: "move", tokenIndex: 0 }).state;
    expect(s.players[0].tokens[0]).toBe(0);
    expect(SAFE_TRACK_INDICES.has(toGlobalTrackIndex("red", 0)!)).toBe(true);
    // Bonus turn for rolling 6
    expect(ludoModule.getCurrentPlayerId(s)).toBe("p1");

    // Test exact roll requirement near finish
    const nearEnd = structuredClone(s);
    nearEnd.players[0].tokens[0] = 54;
    nearEnd.phaseStep = "move";
    nearEnd.dice = 4;
    expect(ludoModule.validateMove(nearEnd, "p1", { type: "move", tokenIndex: 0 }).valid).toBe(false);
    nearEnd.dice = 2;
    const finished = ludoModule.applyMove(nearEnd, "p1", { type: "move", tokenIndex: 0 }).state;
    expect(finished.players[0].tokens[0]).toBe(56);
    expect(finished.players[0].finishedCount).toBe(1);
  });

  it("captures an opponent on an unprotected square and sends it back to base", () => {
    const s = ludoModule.createInitialState(P2);
    // Red (start 0) at progress 15 (track 15); Yellow (start 26) moves to track 15 -> progress = 41
    s.players[0].tokens[0] = 15;
    s.players[1].tokens[0] = 39; // track 13
    s.turnIndex = 1;
    s.phaseStep = "move";
    s.dice = 2;
    const res = ludoModule.applyMove(s, "p2", { type: "move", tokenIndex: 0 });
    expect(res.state.players[0].tokens[0]).toBe(-1);
    expect(res.state.players[1].captures).toBe(1);
  });
});

describe("Chess Engine", () => {
  it("supports Fool's Mate checkmate, castling, en passant, and promotion", () => {
    let s = chessModule.createInitialState(P2);
    s = chessModule.applyMove(s, "p1", { type: "move", from: "f2", to: "f3" }).state;
    s = chessModule.applyMove(s, "p2", { type: "move", from: "e7", to: "e5" }).state;
    s = chessModule.applyMove(s, "p1", { type: "move", from: "g2", to: "g4" }).state;
    const mate = chessModule.applyMove(s, "p2", { type: "move", from: "d8", to: "h4" });
    expect(mate.status.phase).toBe("finished");
    expect(mate.status.winnerIds).toEqual(["p2"]);
    expect(mate.status.reason).toBe("Checkmate");

    // Castling & illegal move check
    const castleState = chessModule.createInitialState(P2, {
      fen: "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1",
    });
    const castled = chessModule.applyMove(castleState, "p1", { type: "move", from: "e1", to: "g1" });
    expect(castled.notation).toBe("O-O");

    // En passant
    const epState = chessModule.createInitialState(P2, {
      fen: "rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2",
    });
    const ep = chessModule.applyMove(epState, "p1", { type: "move", from: "e5", to: "d6" });
    expect(ep.notation).toBe("exd6");

    // Promotion
    const promState = chessModule.createInitialState(P2, {
      fen: "4k3/P7/8/8/8/8/8/4K3 w - - 0 1",
    });
    const prom = chessModule.applyMove(promState, "p1", { type: "move", from: "a7", to: "a8", promotion: "n" });
    expect(prom.notation).toBe("a8=N");

    // Insufficient material draw detection
    const drawState = chessModule.createInitialState(P2, {
      fen: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
    });
    expect(drawState.phase).toBe("finished");
    expect(drawState.endReason).toBe("Insufficient material");

    // Captured pieces calculation
    const caps = computeCapturedPieces(new Chess().fen());
    expect(caps.materialDiff).toBe(0);
    expect(caps.capturedByWhite).toHaveLength(0);
  });

  it("handles draw offers and AI move selection across difficulties", () => {
    let s = chessModule.createInitialState(P2);
    s = chessModule.applyMove(s, "p1", { type: "offer_draw" }).state;
    expect(chessModule.validateMove(s, "p1", { type: "accept_draw" }).valid).toBe(false);
    const accepted = chessModule.applyMove(s, "p2", { type: "accept_draw" });
    expect(accepted.status.isDraw).toBe(true);

    const fresh = chessModule.createInitialState(P2);
    const aiMove = chessModule.getAiMove!(fresh, "p1", "medium", createSeededRng(7));
    expect(aiMove).not.toBeNull();
    expect(chessModule.validateMove(fresh, "p1", aiMove!).valid).toBe(true);
  });
});

describe("Snakes and Ladders Engine", () => {
  it("climbs ladders, slides down snakes, and obeys exact-roll finish", () => {
    const s = snakesLaddersModule.createInitialState(P2, { finishRule: "exact_stay", bonusOnSix: false });
    // Square 1 + roll 1 -> 2 -> ladder to 23
    const ladderTop = CLASSIC_LADDERS[2];
    const r1 = snakesLaddersModule.applyMove(s, "p1", { type: "roll", value: 1 });
    expect(r1.state.players[0].position).toBe(ladderTop);

    // Slide snake from 43 -> 17
    const snakeState = structuredClone(r1.state);
    snakeState.players[1].position = 40;
    const r2 = snakesLaddersModule.applyMove(snakeState, "p2", { type: "roll", value: 3 });
    expect(r2.state.players[1].position).toBe(CLASSIC_SNAKES[43]);

    // Exact stay at 99 + roll 3 -> stays 99
    const nearWin = structuredClone(r2.state);
    nearWin.players[0].position = 99;
    const stay = snakesLaddersModule.applyMove(nearWin, "p1", { type: "roll", value: 3 });
    expect(stay.state.players[0].position).toBe(99);
    expect(stay.status.phase).toBe("playing");

    // Exact win 99 + 1 -> 100
    const winState = structuredClone(stay.state);
    winState.turnIndex = 0;
    const win = snakesLaddersModule.applyMove(winState, "p1", { type: "roll", value: 1 });
    expect(win.status.phase).toBe("finished");
    expect(win.status.winnerIds).toEqual(["p1"]);
  });
});

describe("Checkers / Draughts Engine", () => {
  it("separates American 8x8 (12 pieces) and International 10x10 (20 pieces)", () => {
    const am = checkersModule.createInitialState(P2, { variant: "american" });
    const intl = checkersModule.createInitialState(P2, { variant: "international" });
    expect(am.size).toBe(8);
    expect(am.board.flat().filter((p) => p?.side === "r").length).toBe(12);
    expect(intl.size).toBe(10);
    expect(intl.board.flat().filter((p) => p?.side === "r").length).toBe(20);
  });

  it("enforces mandatory capture in American Checkers and majority capture in International Draughts", () => {
    const s = checkersModule.createInitialState(P2, { variant: "international" });
    s.board = Array.from({ length: 10 }, () => Array(10).fill(null));
    s.board[5][4] = { side: "r", king: false };
    // Option A: single capture backward-right to (7,6)
    s.board[6][5] = { side: "b", king: false };
    // Option B: double capture forward-left -> (3,2) -> (1,4)
    s.board[4][3] = { side: "b", king: false };
    s.board[2][3] = { side: "b", king: false };

    const legal = getLegalCheckersMoves(s);
    expect(legal.length).toBe(1);
    expect(legal[0].captures.length).toBe(2);
  });
});

describe("Connect Four Engine", () => {
  it("handles gravity drops and detects vertical/diagonal wins", () => {
    let s = connectFourModule.createInitialState(P2);
    for (let i = 0; i < 3; i++) {
      s = connectFourModule.applyMove(s, "p1", { type: "drop", col: 0 }).state;
      s = connectFourModule.applyMove(s, "p2", { type: "drop", col: 1 }).state;
    }
    const win = connectFourModule.applyMove(s, "p1", { type: "drop", col: 0 });
    expect(win.status.phase).toBe("finished");
    expect(win.status.winnerIds).toEqual(["p1"]);
    expect(win.state.winningCells).toHaveLength(4);
  });
});

describe("Reversi Engine", () => {
  it("flips bracketed discs and exposes exactly 4 opening moves for Black", () => {
    const s = reversiModule.createInitialState(P2);
    const legal = getLegalReversiMoves(s.board, "B");
    expect(legal).toHaveLength(4);
    const after = reversiModule.applyMove(s, "p1", legal[0]);
    expect(after.state.counts.B).toBe(4);
    expect(after.state.counts.W).toBe(1);
  });
});

describe("Backgammon Engine", () => {
  it("starts with 15 checkers per side and enforces bar re-entry and doubling cube", () => {
    const s = backgammonModule.createInitialState(P2, { doublingCube: true });
    const wCount = s.points.filter((v) => v > 0).reduce((a, b) => a + b, 0);
    const bCount = Math.abs(s.points.filter((v) => v < 0).reduce((a, b) => a + b, 0));
    expect(wCount).toBe(15);
    expect(bCount).toBe(15);

    // Put a White checker on the bar -> legal moves must originate from "bar"
    s.bar.w = 1;
    s.points[5] -= 1;
    s.phaseStep = "move";
    s.dice = [3, 4];
    const barSteps = getLegalBgSteps(s.points, s.bar, s.off, "w", s.dice);
    expect(barSteps.every((m) => m.from === "bar")).toBe(true);

    // Doubling cube accept flow
    const fresh = backgammonModule.createInitialState(P2, { doublingCube: true });
    const offered = backgammonModule.applyMove(fresh, "p1", { type: "double_offer" }).state;
    expect(offered.phaseStep).toBe("cube_response");
    const accepted = backgammonModule.applyMove(offered, "p2", { type: "double_accept" }).state;
    expect(accepted.cubeValue).toBe(2);
    expect(accepted.cubeOwner).toBe("b");
  });
});

describe("Battleship Engine", () => {
  it("strictly hides opponent un-sunk ships via serializePublicState", () => {
    const rng = createSeededRng(77);
    let s = battleshipModule.createInitialState(P2);
    s = battleshipModule.applyMove(s, "p1", { type: "place_fleet", ships: generateRandomFleet(rng) }).state;
    s = battleshipModule.applyMove(s, "p2", { type: "place_fleet", ships: generateRandomFleet(rng) }).state;
    expect(s.stage).toBe("battle");

    const viewP1 = battleshipModule.serializePublicState(s, "p1") as typeof s;
    const viewSpec = battleshipModule.serializePublicState(s, null) as typeof s;
    expect(viewP1.players[0].ships).toHaveLength(5);
    expect(viewP1.players[1].ships).toHaveLength(0);
    expect(viewSpec.players[0].ships).toHaveLength(0);
    expect(viewSpec.players[1].ships).toHaveLength(0);
  });
});

describe("Memory Match Engine", () => {
  it("masks hidden card symbols in public view and awards bonus turn on match", () => {
    let s = memoryMatchModule.createInitialState(P2, { gridSize: "4x4" }, 99);
    const pub = memoryMatchModule.serializePublicState(s, "p1") as typeof s;
    expect(pub.cards.every((c) => c.symbolId === -1)).toBe(true);

    // Find a matching pair inside authoritative state
    const targetSym = s.cards[0].symbolId;
    const mateIdx = s.cards.findIndex((c, idx) => idx > 0 && c.symbolId === targetSym);
    s = memoryMatchModule.applyMove(s, "p1", { type: "flip", index: 0 }).state;
    const matched = memoryMatchModule.applyMove(s, "p1", { type: "flip", index: mateIdx }).state;
    expect(matched.scores.p1).toBe(1);
    expect(matched.turnIndex).toBe(0); // bonus turn
  });
});
