import crypto from "node:crypto";
import type { GameSlug, PlayerSeat } from "@/games/types";
import { getGameModule } from "@/games/all-engines";
import { getGameMeta } from "@/games/registry";
import { DEFAULT_SEAT_COLORS, type RoomRecord, type StateStore } from "./store";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(len = 6): string {
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function buildSeatsFromRoom(room: RoomRecord): PlayerSeat[] {
  return room.participants.map((p, idx) => ({
    id: p.uid,
    name: p.name,
    seat: idx,
    color: p.color || DEFAULT_SEAT_COLORS[idx % DEFAULT_SEAT_COLORS.length],
  }));
}

export function serializeRoomForViewer(room: RoomRecord, viewerUid: string | null) {
  const mod = getGameModule(room.gameId);
  const publicGameState =
    room.state && mod ? mod.serializePublicState(room.state, viewerUid) : null;

  return {
    sessionId: room.sessionId,
    roomCode: room.roomCode,
    gameId: room.gameId,
    hostUid: room.hostUid,
    maxPlayers: room.maxPlayers,
    isPrivate: room.isPrivate,
    allowSpectate: room.allowSpectate,
    rated: room.rated,
    variantConfig: room.variantConfig,
    status: room.status,
    participants: room.participants.map((p) => ({
      uid: p.uid,
      name: p.name,
      seat: p.seat,
      color: p.color,
      ready: p.ready,
      connected: p.connected,
      isGuest: p.isGuest,
    })),
    spectatorCount: room.spectators.length,
    seq: room.seq,
    state: publicGameState,
    chat: room.chat.slice(-40),
    pendingRematch: room.pendingRematch,
    winnerIds: room.winnerIds,
    isDraw: room.isDraw,
    endReason: room.endReason,
    tournamentId: room.tournamentId,
    tournamentMatchId: room.tournamentMatchId,
    startedAt: room.startedAt,
    endedAt: room.endedAt,
  };
}

export async function createRoomRecord(
  store: StateStore,
  params: {
    hostUid: string;
    hostName: string;
    hostSocketId: string;
    hostIsGuest: boolean;
    gameId: GameSlug;
    maxPlayers: number;
    isPrivate: boolean;
    rated: boolean;
    variantConfig: Record<string, unknown>;
    tournamentId?: string;
    tournamentMatchId?: string;
    reservedPlayerIds?: string[];
  }
): Promise<RoomRecord> {
  const meta = getGameMeta(params.gameId);
  if (!meta) throw new Error(`Unknown game: ${params.gameId}`);
  const allowedMax = meta.playerCounts.includes(params.maxPlayers)
    ? params.maxPlayers
    : meta.playerCounts[0];

  let roomCode = generateRoomCode();
  while (await store.getRoomByCode(roomCode)) {
    roomCode = generateRoomCode();
  }

  const room: RoomRecord = {
    sessionId: `ses_${crypto.randomUUID()}`,
    roomCode,
    gameId: params.gameId,
    hostUid: params.hostUid,
    maxPlayers: allowedMax,
    isPrivate: params.isPrivate,
    allowSpectate: meta.supportsSpectate && !params.isPrivate,
    rated: params.rated && !params.hostIsGuest && allowedMax === 2,
    variantConfig: params.variantConfig,
    status: "waiting",
    participants: [
      {
        uid: params.hostUid,
        name: params.hostName,
        seat: 0,
        color: DEFAULT_SEAT_COLORS[0],
        ready: true,
        connected: true,
        disconnectedAt: null,
        socketId: params.hostSocketId,
        isGuest: params.hostIsGuest,
      },
    ],
    spectators: [],
    state: null,
    seq: 0,
    moves: [],
    chat: [],
    pendingRematch: [],
    createdAt: Date.now(),
    startedAt: null,
    endedAt: null,
    winnerIds: [],
    isDraw: false,
    tournamentId: params.tournamentId,
    tournamentMatchId: params.tournamentMatchId,
    reservedPlayerIds: params.reservedPlayerIds,
  };

  await store.setRoom(room);
  return room;
}
