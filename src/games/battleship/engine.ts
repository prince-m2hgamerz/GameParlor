import type {
  AIDifficulty,
  GameMetadata,
  GameModule,
  GameStatus,
  MoveResult,
  MoveValidationResult,
  PlayerSeat,
} from "@/games/types";
import { GAMES_BY_SLUG } from "@/games/registry";

export const BS_SIZE = 10;

export interface ShipSpec {
  id: string;
  name: string;
  length: number;
}

export const FLEET_SPECS: ShipSpec[] = [
  { id: "carrier", name: "Carrier", length: 5 },
  { id: "battleship", name: "Battleship", length: 4 },
  { id: "cruiser", name: "Cruiser", length: 3 },
  { id: "submarine", name: "Submarine", length: 3 },
  { id: "destroyer", name: "Destroyer", length: 2 },
];

export interface PlacedShip {
  id: string;
  name: string;
  length: number;
  cells: Array<[number, number]>;
  hits: Array<[number, number]>;
  sunk: boolean;
}

export interface BattleshipPlayerData {
  id: string;
  name: string;
  ships: PlacedShip[];
  ready: boolean;
  /** Attacks THIS player has fired on opponent: "r,c" -> "hit" | "miss" */
  shotsFired: Record<string, "hit" | "miss">;
}

export interface BattleshipState {
  players: [BattleshipPlayerData, BattleshipPlayerData];
  turnPlayerId: string;
  stage: "placement" | "battle" | "finished";
  winnerId: string | null;
  lastEvent: string;
  history: Array<{ attackerId: string; row: number; col: number; result: "hit" | "miss" | "sunk"; shipName?: string }>;
}

export interface BattleshipPublicPlayer {
  id: string;
  name: string;
  ready: boolean;
  shotsFired: Record<string, "hit" | "miss">;
  /** Own ships if viewer === this player OR game finished; otherwise ONLY sunk ships! */
  ships: PlacedShip[];
  shipsRemaining: number;
}

export interface BattleshipPublicState {
  players: [BattleshipPublicPlayer, BattleshipPublicPlayer];
  turnPlayerId: string;
  stage: "placement" | "battle" | "finished";
  winnerId: string | null;
  lastEvent: string;
  history: BattleshipState["history"];
}

export type BattleshipMove =
  | { type: "place_fleet"; ships: Array<{ id: string; row: number; col: number; orientation: "h" | "v" }> }
  | { type: "attack"; row: number; col: number };

export function buildPlacedShip(
  spec: ShipSpec,
  row: number,
  col: number,
  orientation: "h" | "v"
): PlacedShip | null {
  const cells: Array<[number, number]> = [];
  for (let i = 0; i < spec.length; i++) {
    const r = orientation === "v" ? row + i : row;
    const c = orientation === "h" ? col + i : col;
    if (r < 0 || r >= BS_SIZE || c < 0 || c >= BS_SIZE) return null;
    cells.push([r, c]);
  }
  return { id: spec.id, name: spec.name, length: spec.length, cells, hits: [], sunk: false };
}

export function validateFleetPlacement(
  placements: Array<{ id: string; row: number; col: number; orientation: "h" | "v" }>
): PlacedShip[] | null {
  if (!Array.isArray(placements) || placements.length !== FLEET_SPECS.length) return null;
  const occupied = new Set<string>();
  const built: PlacedShip[] = [];

  for (const spec of FLEET_SPECS) {
    const entry = placements.find((p) => p.id === spec.id);
    if (!entry) return null;
    if (entry.orientation !== "h" && entry.orientation !== "v") return null;
    const ship = buildPlacedShip(spec, entry.row, entry.col, entry.orientation);
    if (!ship) return null;
    for (const [r, c] of ship.cells) {
      const k = `${r},${c}`;
      if (occupied.has(k)) return null;
      occupied.add(k);
    }
    built.push(ship);
  }
  return built;
}

export function generateRandomFleet(rng: () => number = Math.random): Array<{
  id: string;
  row: number;
  col: number;
  orientation: "h" | "v";
}> {
  const occupied = new Set<string>();
  const result: Array<{ id: string; row: number; col: number; orientation: "h" | "v" }> = [];
  for (const spec of FLEET_SPECS) {
    let placed = false;
    for (let attempt = 0; attempt < 300; attempt++) {
      const orientation: "h" | "v" = rng() < 0.5 ? "h" : "v";
      const row = Math.floor(rng() * (orientation === "v" ? BS_SIZE - spec.length + 1 : BS_SIZE));
      const col = Math.floor(rng() * (orientation === "h" ? BS_SIZE - spec.length + 1 : BS_SIZE));
      const ship = buildPlacedShip(spec, row, col, orientation);
      if (!ship) continue;
      if (ship.cells.some(([r, c]) => occupied.has(`${r},${c}`))) continue;
      for (const [r, c] of ship.cells) occupied.add(`${r},${c}`);
      result.push({ id: spec.id, row, col, orientation });
      placed = true;
      break;
    }
    if (!placed) throw new Error("Failed to place fleet randomly");
  }
  return result;
}

function chooseBattleshipTarget(
  shots: Record<string, "hit" | "miss">,
  sunkCells: Set<string>,
  remainingLengths: number[],
  difficulty: AIDifficulty,
  rng: () => number
): { row: number; col: number } | null {
  const unshot: Array<[number, number]> = [];
  for (let r = 0; r < BS_SIZE; r++) {
    for (let c = 0; c < BS_SIZE; c++) {
      if (!shots[`${r},${c}`]) unshot.push([r, c]);
    }
  }
  if (unshot.length === 0) return null;

  if (difficulty === "easy" || difficulty === "beginner") {
    const [row, col] = unshot[Math.floor(rng() * unshot.length)];
    return { row, col };
  }

  // Target mode: look for adjacent cells around unsunk hits
  const activeHits: Array<[number, number]> = [];
  for (const [k, res] of Object.entries(shots)) {
    if (res === "hit" && !sunkCells.has(k)) {
      const [r, c] = k.split(",").map(Number);
      activeHits.push([r, c]);
    }
  }

  if (activeHits.length > 0) {
    const candidates: Array<[number, number]> = [];
    for (const [hr, hc] of activeHits) {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nr = hr + dr;
        const nc = hc + dc;
        if (nr >= 0 && nr < BS_SIZE && nc >= 0 && nc < BS_SIZE && !shots[`${nr},${nc}`]) {
          candidates.push([nr, nc]);
        }
      }
    }
    if (candidates.length > 0) {
      const [row, col] = candidates[Math.floor(rng() * candidates.length)];
      return { row, col };
    }
  }

  if (difficulty === "medium") {
    const parity = unshot.filter(([r, c]) => (r + c) % 2 === 0);
    const pool = parity.length > 0 ? parity : unshot;
    const [row, col] = pool[Math.floor(rng() * pool.length)];
    return { row, col };
  }

  // Hard: probability density map across remaining ship lengths
  const heat = Array.from({ length: BS_SIZE }, () => Array(BS_SIZE).fill(0));
  for (const len of remainingLengths) {
    for (let r = 0; r < BS_SIZE; r++) {
      for (let c = 0; c <= BS_SIZE - len; c++) {
        let valid = true;
        for (let i = 0; i < len; i++) {
          const k = `${r},${c + i}`;
          if (shots[k] === "miss" || sunkCells.has(k)) {
            valid = false;
            break;
          }
        }
        if (valid) {
          for (let i = 0; i < len; i++) if (!shots[`${r},${c + i}`]) heat[r][c + i]++;
        }
      }
    }
    for (let c = 0; c < BS_SIZE; c++) {
      for (let r = 0; r <= BS_SIZE - len; r++) {
        let valid = true;
        for (let i = 0; i < len; i++) {
          const k = `${r + i},${c}`;
          if (shots[k] === "miss" || sunkCells.has(k)) {
            valid = false;
            break;
          }
        }
        if (valid) {
          for (let i = 0; i < len; i++) if (!shots[`${r + i},${c}`]) heat[r + i][c]++;
        }
      }
    }
  }

  let bestScore = -1;
  let bestCells: Array<[number, number]> = [];
  for (const [r, c] of unshot) {
    if (heat[r][c] > bestScore) {
      bestScore = heat[r][c];
      bestCells = [[r, c]];
    } else if (heat[r][c] === bestScore) {
      bestCells.push([r, c]);
    }
  }
  const [row, col] = bestCells[Math.floor(rng() * bestCells.length)];
  return { row, col };
}

export const battleshipModule: GameModule<BattleshipState, BattleshipMove> = {
  meta: GAMES_BY_SLUG.battleship as GameMetadata,

  createInitialState(players: PlayerSeat[]) {
    if (players.length !== 2) throw new Error("Battleship requires exactly 2 players.");
    return {
      players: [
        { id: players[0].id, name: players[0].name, ships: [], ready: false, shotsFired: {} },
        { id: players[1].id, name: players[1].name, ships: [], ready: false, shotsFired: {} },
      ],
      turnPlayerId: players[0].id,
      stage: "placement",
      winnerId: null,
      lastEvent: "Place your five-ship fleet to begin.",
      history: [],
    };
  },

  getCurrentPlayerId(state) {
    if (state.stage === "finished") return null;
    if (state.stage === "placement") {
      const waiting = state.players.find((p) => !p.ready);
      return waiting?.id ?? state.turnPlayerId;
    }
    return state.turnPlayerId;
  },

  getLegalMoves(state, playerId) {
    if (state.stage === "finished") return [];
    const me = state.players.find((p) => p.id === playerId);
    if (!me) return [];
    if (state.stage === "placement") return [];
    if (state.turnPlayerId !== playerId) return [];
    const moves: BattleshipMove[] = [];
    for (let r = 0; r < BS_SIZE; r++) {
      for (let c = 0; c < BS_SIZE; c++) {
        if (!me.shotsFired[`${r},${c}`]) moves.push({ type: "attack", row: r, col: c });
      }
    }
    return moves;
  },

  validateMove(state, playerId, move): MoveValidationResult {
    if (state.stage === "finished") return { valid: false, reason: "Game is already finished." };
    const me = state.players.find((p) => p.id === playerId);
    if (!me) return { valid: false, reason: "Not a participant." };
    if (!move || typeof move !== "object") return { valid: false, reason: "Malformed move." };

    if (move.type === "place_fleet") {
      if (state.stage !== "placement") return { valid: false, reason: "Battle already started." };
      if (me.ready) return { valid: false, reason: "Fleet already locked in." };
      if (!validateFleetPlacement(move.ships)) {
        return { valid: false, reason: "Invalid fleet placement (check bounds, overlap, and ship lengths)." };
      }
      return { valid: true };
    }

    if (move.type === "attack") {
      if (state.stage !== "battle") return { valid: false, reason: "Both fleets must be placed first." };
      if (state.turnPlayerId !== playerId) return { valid: false, reason: "It is not your turn." };
      if (!Number.isInteger(move.row) || !Number.isInteger(move.col) || move.row < 0 || move.row >= BS_SIZE || move.col < 0 || move.col >= BS_SIZE) {
        return { valid: false, reason: "Target out of bounds." };
      }
      if (me.shotsFired[`${move.row},${move.col}`]) {
        return { valid: false, reason: "Coordinate already targeted." };
      }
      return { valid: true };
    }

    return { valid: false, reason: "Unknown Battleship action." };
  },

  applyMove(state, playerId, move): MoveResult<BattleshipState> {
    const check = battleshipModule.validateMove(state, playerId, move);
    if (!check.valid) throw new Error(check.reason || "Invalid Battleship move");

    const players: [BattleshipPlayerData, BattleshipPlayerData] = [
      {
        ...state.players[0],
        ships: state.players[0].ships.map((s) => ({ ...s, hits: [...s.hits] })),
        shotsFired: { ...state.players[0].shotsFired },
      },
      {
        ...state.players[1],
        ships: state.players[1].ships.map((s) => ({ ...s, hits: [...s.hits] })),
        shotsFired: { ...state.players[1].shotsFired },
      },
    ];

    const meIdx = players[0].id === playerId ? 0 : 1;
    const oppIdx = meIdx === 0 ? 1 : 0;
    const me = players[meIdx];
    const opp = players[oppIdx];

    if (move.type === "place_fleet") {
      const built = validateFleetPlacement(move.ships)!;
      me.ships = built;
      me.ready = true;
      const bothReady = players[0].ready && players[1].ready;
      const next: BattleshipState = {
        ...state,
        players,
        stage: bothReady ? "battle" : "placement",
        turnPlayerId: players[0].id,
        lastEvent: bothReady
          ? `Both fleets positioned. ${players[0].name} fires first!`
          : `${me.name} locked in their fleet. Waiting for ${opp.name}.`,
      };
      return {
        state: next,
        events: [{ type: "ready", message: next.lastEvent }],
        status: battleshipModule.getStatus(next),
      };
    }

    const key = `${move.row},${move.col}`;
    let result: "hit" | "miss" | "sunk" = "miss";
    let sunkName: string | undefined;

    for (const ship of opp.ships) {
      if (ship.cells.some(([r, c]) => r === move.row && c === move.col)) {
        ship.hits.push([move.row, move.col]);
        result = "hit";
        if (ship.hits.length >= ship.length) {
          ship.sunk = true;
          result = "sunk";
          sunkName = ship.name;
        }
        break;
      }
    }

    me.shotsFired[key] = result === "miss" ? "miss" : "hit";
    const allSunk = opp.ships.every((s) => s.sunk);
    const coord = `${String.fromCharCode(65 + move.col)}${move.row + 1}`;
    const msg = allSunk
      ? `${me.name} sank ${opp.name}'s ${sunkName} at ${coord} and won!`
      : result === "sunk"
        ? `${me.name} fired ${coord} — SUNK ${sunkName}!`
        : result === "hit"
          ? `${me.name} fired ${coord} — HIT!`
          : `${me.name} fired ${coord} — miss.`;

    const next: BattleshipState = {
      ...state,
      players,
      stage: allSunk ? "finished" : "battle",
      winnerId: allSunk ? me.id : null,
      turnPlayerId: allSunk ? state.turnPlayerId : opp.id,
      lastEvent: msg,
      history: [...state.history, { attackerId: me.id, row: move.row, col: move.col, result, shipName: sunkName }],
    };

    return {
      state: next,
      events: [{ type: result, message: msg }],
      status: battleshipModule.getStatus(next),
      notation: `${coord}:${result.toUpperCase()}`,
    };
  },

  getStatus(state): GameStatus {
    if (state.stage === "finished") {
      return {
        phase: "finished",
        winnerIds: state.winnerId ? [state.winnerId] : [],
        isDraw: false,
        reason: "All enemy ships sunk",
      };
    }
    return { phase: state.stage === "placement" ? "setup" : "playing", winnerIds: [], isDraw: false };
  },

  /** STRICT FOG-OF-WAR: Never leak opponent ship coordinates while alive! */
  serializePublicState(state, viewerId): BattleshipPublicState {
    const sanitize = (p: BattleshipPlayerData): BattleshipPublicPlayer => {
      const revealAll = state.stage === "finished" || p.id === viewerId;
      return {
        id: p.id,
        name: p.name,
        ready: p.ready,
        shotsFired: p.shotsFired,
        ships: revealAll ? p.ships : p.ships.filter((s) => s.sunk),
        shipsRemaining: p.ships.filter((s) => !s.sunk).length,
      };
    };
    return {
      players: [sanitize(state.players[0]), sanitize(state.players[1])],
      turnPlayerId: state.turnPlayerId,
      stage: state.stage,
      winnerId: state.winnerId,
      lastEvent: state.lastEvent,
      history: state.history,
    };
  },

  getAiMove(state, playerId, difficulty: AIDifficulty, rng = Math.random) {
    if (state.stage === "finished") return null;
    const me = state.players.find((p) => p.id === playerId);
    const opp = state.players.find((p) => p.id !== playerId);
    if (!me || !opp) return null;
    if (state.stage === "placement") {
      if (me.ready) return null;
      return { type: "place_fleet", ships: generateRandomFleet(rng) };
    }
    if (state.turnPlayerId !== playerId) return null;
    const sunkCells = new Set<string>();
    const remainingLengths: number[] = [];
    for (const s of opp.ships) {
      if (s.sunk) {
        for (const [r, c] of s.cells) sunkCells.add(`${r},${c}`);
      } else {
        remainingLengths.push(s.length);
      }
    }
    const target = chooseBattleshipTarget(me.shotsFired, sunkCells, remainingLengths, difficulty, rng);
    return target ? { type: "attack", ...target } : null;
  },
};
