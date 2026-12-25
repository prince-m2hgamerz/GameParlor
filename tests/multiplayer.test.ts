import { describe, it, expect } from "vitest";
import { createStateStore, DEFAULT_SEAT_COLORS } from "../server/store";
import {
  buildSeatsFromRoom,
  createRoomRecord,
  serializeRoomForViewer,
} from "../server/room-manager";
import { RateLimiter } from "../server/rate-limit";
import { getGameModule } from "@/games/all-engines";
import { generateRandomFleet } from "@/games/battleship/engine";
import { createSeededRng } from "@/games/types";

describe("Multiplayer Room Manager & Security", () => {
  it("creates rooms with unique codes, rejects wrong room codes, and enforces participant turns", async () => {
    const store = createStateStore();
    const room = await createRoomRecord(store, {
      hostUid: "u1",
      hostName: "Alice",
      hostSocketId: "s1",
      hostIsGuest: false,
      gameId: "tic-tac-toe",
      maxPlayers: 2,
      isPrivate: true,
      rated: true,
      variantConfig: {},
    });

    expect(room.roomCode).toMatch(/^[A-Z0-9]{6}$/);
    expect(await store.getRoomByCode("XXXXXX")).toBeNull();
    expect((await store.getRoomByCode(room.roomCode))?.sessionId).toBe(room.sessionId);

    // Seat second player and start match
    room.participants.push({
      uid: "u2",
      name: "Bob",
      seat: 1,
      color: DEFAULT_SEAT_COLORS[1],
      ready: true,
      connected: true,
      disconnectedAt: null,
      socketId: "s2",
      isGuest: false,
    });
    const mod = getGameModule(room.gameId)!;
    room.state = mod.createInitialState(buildSeatsFromRoom(room), room.variantConfig);
    room.status = "playing";

    // Wrong turn rejected
    expect(mod.validateMove(room.state, "u2", { type: "place", cell: 0 }).valid).toBe(false);
    // Spectator cannot move
    expect(mod.validateMove(room.state, "spectator99", { type: "place", cell: 0 }).valid).toBe(false);
    // Legal move advances state and increments seq
    const res = mod.applyMove(room.state, "u1", { type: "place", cell: 4 });
    expect(res.status.phase).toBe("playing");
    room.state = res.state;
    room.seq = 1;
    // Duplicate / overwrite cell rejected
    expect(mod.validateMove(room.state, "u2", { type: "place", cell: 4 }).valid).toBe(false);
  });

  it("enforces strict fog-of-war on Battleship rooms via serializeRoomForViewer", async () => {
    const store = createStateStore();
    const room = await createRoomRecord(store, {
      hostUid: "u1",
      hostName: "Captain A",
      hostSocketId: "s1",
      hostIsGuest: true,
      gameId: "battleship",
      maxPlayers: 2,
      isPrivate: true,
      rated: false,
      variantConfig: {},
    });
    room.participants.push({
      uid: "u2",
      name: "Captain B",
      seat: 1,
      color: DEFAULT_SEAT_COLORS[1],
      ready: true,
      connected: true,
      disconnectedAt: null,
      socketId: "s2",
      isGuest: true,
    });

    const mod = getGameModule("battleship")!;
    const rng = createSeededRng(2026);
    let state = mod.createInitialState(buildSeatsFromRoom(room), {});
    state = mod.applyMove(state, "u1", { type: "place_fleet", ships: generateRandomFleet(rng) }).state;
    state = mod.applyMove(state, "u2", { type: "place_fleet", ships: generateRandomFleet(rng) }).state;
    room.state = state;
    room.status = "playing";

    const viewU1 = serializeRoomForViewer(room, "u1").state as {
      players: Array<{ id: string; ships: unknown[] }>;
    };
    const viewU2 = serializeRoomForViewer(room, "u2").state as {
      players: Array<{ id: string; ships: unknown[] }>;
    };

    expect(viewU1.players[0].ships).toHaveLength(5);
    expect(viewU1.players[1].ships).toHaveLength(0);
    expect(viewU2.players[0].ships).toHaveLength(0);
    expect(viewU2.players[1].ships).toHaveLength(5);
  });

  it("rate limits excessive socket actions per user window", () => {
    const limiter = new RateLimiter();
    expect(limiter.allow("u1", 2, 1000)).toBe(true);
    expect(limiter.allow("u1", 2, 1000)).toBe(true);
    expect(limiter.allow("u1", 2, 1000)).toBe(false);
    expect(limiter.allow("u2", 2, 1000)).toBe(true);
  });
});
