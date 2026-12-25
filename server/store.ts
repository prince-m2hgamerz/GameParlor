import Redis from "ioredis";
import type { AIDifficulty, GameSlug, PlayerSeat, RecordedMove } from "@/games/types";

export interface RoomParticipant {
  uid: string;
  name: string;
  seat: number;
  color: string;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  socketId: string | null;
  isGuest: boolean;
}

export interface RoomRecord {
  sessionId: string;
  roomCode: string;
  gameId: GameSlug;
  hostUid: string;
  maxPlayers: number;
  isPrivate: boolean;
  allowSpectate: boolean;
  rated: boolean;
  variantConfig: Record<string, unknown>;
  status: "waiting" | "playing" | "finished";
  participants: RoomParticipant[];
  spectators: Array<{ uid: string; name: string; socketId: string }>;
  state: unknown | null;
  seq: number;
  moves: RecordedMove[];
  chat: Array<{ id: string; uid: string; name: string; text: string; timestamp: number }>;
  pendingRematch: string[];
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  winnerIds: string[];
  isDraw: boolean;
  endReason?: string;
  tournamentId?: string;
  tournamentMatchId?: string;
  reservedPlayerIds?: string[];
}

export interface QueueEntry {
  uid: string;
  name: string;
  socketId: string;
  gameId: GameSlug;
  maxPlayers: number;
  rated: boolean;
  isGuest: boolean;
  joinedAt: number;
}

export interface PresenceRecord {
  uid: string;
  name: string;
  socketId: string;
  status: "online" | "in_game";
  roomCode?: string;
  gameId?: GameSlug;
  updatedAt: number;
}

export interface StateStore {
  readonly backend: "memory" | "redis";
  setRoom(room: RoomRecord): Promise<void>;
  getRoomByCode(code: string): Promise<RoomRecord | null>;
  getRoomById(sessionId: string): Promise<RoomRecord | null>;
  deleteRoom(room: RoomRecord): Promise<void>;
  listPublicRooms(): Promise<RoomRecord[]>;
  countActiveRooms(): Promise<number>;

  enqueue(entry: QueueEntry): Promise<void>;
  dequeue(uid: string): Promise<void>;
  getQueue(gameId: GameSlug, maxPlayers: number, rated: boolean): Promise<QueueEntry[]>;

  setPresence(p: PresenceRecord): Promise<void>;
  removePresence(uid: string, socketId: string): Promise<void>;
  getOnlineCount(): Promise<number>;
  getOnlineUsers(): Promise<PresenceRecord[]>;
}

const DEFAULT_AI_CONFIG: { enabled: boolean; difficulty: AIDifficulty } = {
  enabled: false,
  difficulty: "medium",
};
void DEFAULT_AI_CONFIG;

class MemoryStore implements StateStore {
  readonly backend = "memory" as const;
  private roomsByCode = new Map<string, RoomRecord>();
  private roomsById = new Map<string, RoomRecord>();
  private queues = new Map<string, QueueEntry[]>();
  private presence = new Map<string, PresenceRecord>();

  private qKey(gameId: GameSlug, maxPlayers: number, rated: boolean) {
    return `${gameId}:${maxPlayers}:${rated ? "r" : "u"}`;
  }

  async setRoom(room: RoomRecord) {
    this.roomsByCode.set(room.roomCode, room);
    this.roomsById.set(room.sessionId, room);
  }

  async getRoomByCode(code: string) {
    return this.roomsByCode.get(code.toUpperCase()) ?? null;
  }

  async getRoomById(sessionId: string) {
    return this.roomsById.get(sessionId) ?? null;
  }

  async deleteRoom(room: RoomRecord) {
    this.roomsByCode.delete(room.roomCode);
    this.roomsById.delete(room.sessionId);
  }

  async listPublicRooms() {
    return Array.from(this.roomsById.values()).filter(
      (r) => !r.isPrivate && r.status !== "finished"
    );
  }

  async countActiveRooms() {
    return Array.from(this.roomsById.values()).filter((r) => r.status !== "finished").length;
  }

  async enqueue(entry: QueueEntry) {
    await this.dequeue(entry.uid);
    const key = this.qKey(entry.gameId, entry.maxPlayers, entry.rated);
    const list = this.queues.get(key) ?? [];
    list.push(entry);
    this.queues.set(key, list);
  }

  async dequeue(uid: string) {
    for (const [k, list] of this.queues.entries()) {
      const next = list.filter((e) => e.uid !== uid);
      if (next.length === 0) this.queues.delete(k);
      else this.queues.set(k, next);
    }
  }

  async getQueue(gameId: GameSlug, maxPlayers: number, rated: boolean) {
    return [...(this.queues.get(this.qKey(gameId, maxPlayers, rated)) ?? [])];
  }

  async setPresence(p: PresenceRecord) {
    this.presence.set(p.uid, p);
  }

  async removePresence(uid: string, socketId: string) {
    const existing = this.presence.get(uid);
    if (existing && existing.socketId === socketId) {
      this.presence.delete(uid);
    }
  }

  async getOnlineCount() {
    return this.presence.size;
  }

  async getOnlineUsers() {
    return Array.from(this.presence.values());
  }
}

class RedisStore implements StateStore {
  readonly backend = "redis" as const;
  private redis: Redis;
  private fallback = new MemoryStore();

  constructor(url: string) {
    this.redis = new Redis(url, {
      maxRetriesPerRequest: 2,
      lazyConnect: false,
    });
    this.redis.on("error", (err) => {
      console.warn("[redis] Error:", err.message);
    });
  }

  async setRoom(room: RoomRecord) {
    await this.fallback.setRoom(room);
    await this.redis.set(`parlor:room:code:${room.roomCode}`, JSON.stringify(room), "EX", 86400);
    await this.redis.set(`parlor:room:id:${room.sessionId}`, room.roomCode, "EX", 86400);
  }

  async getRoomByCode(code: string) {
    const raw = await this.redis.get(`parlor:room:code:${code.toUpperCase()}`);
    if (raw) return JSON.parse(raw) as RoomRecord;
    return this.fallback.getRoomByCode(code);
  }

  async getRoomById(sessionId: string) {
    const code = await this.redis.get(`parlor:room:id:${sessionId}`);
    if (code) return this.getRoomByCode(code);
    return this.fallback.getRoomById(sessionId);
  }

  async deleteRoom(room: RoomRecord) {
    await this.fallback.deleteRoom(room);
    await this.redis.del(`parlor:room:code:${room.roomCode}`, `parlor:room:id:${room.sessionId}`);
  }

  async listPublicRooms() {
    return this.fallback.listPublicRooms();
  }

  async countActiveRooms() {
    return this.fallback.countActiveRooms();
  }

  async enqueue(entry: QueueEntry) {
    await this.fallback.enqueue(entry);
    await this.redis.hset("parlor:queue", entry.uid, JSON.stringify(entry));
  }

  async dequeue(uid: string) {
    await this.fallback.dequeue(uid);
    await this.redis.hdel("parlor:queue", uid);
  }

  async getQueue(gameId: GameSlug, maxPlayers: number, rated: boolean) {
    return this.fallback.getQueue(gameId, maxPlayers, rated);
  }

  async setPresence(p: PresenceRecord) {
    await this.fallback.setPresence(p);
    await this.redis.hset("parlor:presence", p.uid, JSON.stringify(p));
  }

  async removePresence(uid: string, socketId: string) {
    await this.fallback.removePresence(uid, socketId);
    await this.redis.hdel("parlor:presence", uid);
  }

  async getOnlineCount() {
    return this.fallback.getOnlineCount();
  }

  async getOnlineUsers() {
    return this.fallback.getOnlineUsers();
  }
}

export function createStateStore(): StateStore {
  const url = process.env.REDIS_URL?.trim();
  if (url) {
    console.log("[store] Using Redis backend");
    return new RedisStore(url);
  }
  console.log("[store] Using in-memory store (set REDIS_URL for distributed scaling)");
  return new MemoryStore();
}

export type SeatColor = PlayerSeat["color"];
export const DEFAULT_SEAT_COLORS: SeatColor[] = ["#b94a3e", "#4f7c58", "#d4a63a", "#3d6b99"];
