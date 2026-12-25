import { DurableObject } from "cloudflare:workers";
import { getGameModule } from "../../../src/games/all-engines";
import { getGameMeta } from "../../../src/games/registry";
import type { GameSlug, PlayerSeat, RecordedMove } from "../../../src/games/types";

export interface Env {
  LOBBY_DO: DurableObjectNamespace<LobbyDO>;
  GAME_ROOM_DO: DurableObjectNamespace<GameRoomDO>;
  TOURNAMENT_FEED_DO: DurableObjectNamespace<TournamentFeedDO>;
  FIREBASE_PROJECT_ID: string;
  APP_URL: string;
  CORS_ORIGIN: string;
  INTERNAL_SOCKET_SECRET: string;
}

const DEFAULT_SEAT_COLORS = ["#b94a3e", "#4f7c58", "#d4a63a", "#3d6b99"];
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DISCONNECT_GRACE_MS = 30_000;

interface Identity {
  uid: string;
  name: string;
  isGuest: boolean;
}

interface RoomParticipant {
  uid: string;
  name: string;
  seat: number;
  color: string;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  isGuest: boolean;
}

interface RoomRecord {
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
  spectators: Array<{ uid: string; name: string }>;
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
  resultReported?: boolean;
}

interface QueueEntry {
  uid: string;
  name: string;
  gameId: GameSlug;
  maxPlayers: number;
  rated: boolean;
  isGuest: boolean;
  joinedAt: number;
}

interface WsEnvelope {
  ev: string;
  id?: number;
  data?: Record<string, unknown>;
}

// ---------- Helpers ----------

function makeRoomCode(len = 6): string {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

function corsHeaders(req: Request, env: Env): Headers {
  const h = new Headers();
  const origin = req.headers.get("Origin") || "";
  const allowed = (env.CORS_ORIGIN || "https://play.m2hwebsolution.in,http://localhost:3000")
    .split(",")
    .map((s) => s.trim());
  if (origin && (allowed.includes("*") || allowed.includes(origin))) {
    h.set("Access-Control-Allow-Origin", origin);
  } else {
    h.set("Access-Control-Allow-Origin", allowed[0] || "*");
  }
  h.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  h.set("Access-Control-Allow-Headers", "Content-Type,Authorization,x-internal-secret");
  return h;
}

function jsonResp(data: unknown, status: number, req: Request, env: Env): Response {
  const h = corsHeaders(req, env);
  h.set("Content-Type", "application/json");
  return new Response(JSON.stringify(data), { status, headers: h });
}

function isInternalAuthorized(req: Request, env: Env): boolean {
  const expected = env.INTERNAL_SOCKET_SECRET || "";
  const given = req.headers.get("x-internal-secret") || "";
  if (!expected || !given || expected.length !== given.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

// Cached Google JWK certs for Firebase ID Token verification via Web Crypto
let cachedJwks: { keys: Record<string, JsonWebKey>; fetchedAt: number } | null = null;

function b64UrlToBytes(b64u: string): Uint8Array<ArrayBuffer> {
  const padded = b64u.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(b64u.length / 4) * 4, "=");
  const bin = atob(padded);
  const buf = new ArrayBuffer(bin.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function verifyFirebaseToken(token: string, projectId: string): Promise<Identity | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const header = JSON.parse(new TextDecoder().decode(b64UrlToBytes(parts[0]))) as { kid?: string; alg?: string };
    const payload = JSON.parse(new TextDecoder().decode(b64UrlToBytes(parts[1]))) as {
      iss?: string;
      aud?: string;
      exp?: number;
      sub?: string;
      name?: string;
      email?: string;
      firebase?: { sign_in_provider?: string };
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (header.alg !== "RS256" || !header.kid) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (payload.aud !== projectId) return null;
    if (!payload.sub || !payload.exp || payload.exp <= nowSec) return null;

    if (!cachedJwks || Date.now() - cachedJwks.fetchedAt > 3_600_000) {
      const res = await fetch(
        "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
      );
      if (!res.ok) return null;
      const body = (await res.json()) as { keys: Array<JsonWebKey & { kid?: string }> };
      const map: Record<string, JsonWebKey> = {};
      for (const k of body.keys || []) if (k.kid) map[k.kid] = k;
      cachedJwks = { keys: map, fetchedAt: Date.now() };
    }

    const jwk = cachedJwks.keys[header.kid];
    if (!jwk) return null;
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const sigOk = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      b64UrlToBytes(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
    if (!sigOk) return null;

    return {
      uid: payload.sub,
      name: String(payload.name || payload.email?.split("@")[0] || "Player").slice(0, 28),
      isGuest: payload.firebase?.sign_in_provider === "anonymous",
    };
  } catch {
    return null;
  }
}

const GUEST_ADJ = ["Swift", "Silver", "Bold", "Clever", "Ember", "Cobalt", "Velvet", "Nimble", "Lucky", "Shadow"];
const GUEST_NOUN = ["Fox", "Rook", "Otter", "Pawn", "Owl", "Knight", "Lynx", "Badger", "Finch", "Crane"];
function randomGuestAlias(seedId: string): string {
  let h = 2166136261;
  for (let i = 0; i < seedId.length; i++) { h ^= seedId.charCodeAt(i); h = Math.imul(h, 16777619); }
  h >>>= 0;
  return `${GUEST_ADJ[h % GUEST_ADJ.length]}${GUEST_NOUN[(h >>> 4) % GUEST_NOUN.length]}_${100 + ((h >>> 9) % 900)}`;
}

async function resolveIdentity(
  payload: { idToken?: string; guestId?: string; guestName?: string },
  env: Env
): Promise<Identity> {
  if (payload.idToken && env.FIREBASE_PROJECT_ID) {
    const verified = await verifyFirebaseToken(payload.idToken, env.FIREBASE_PROJECT_ID);
    if (verified) {
      const provided = String(payload.guestName || "").trim();
      const validCustom = provided && provided.toLowerCase() !== "guest player" && provided.toLowerCase() !== "guest";
      return {
        ...verified,
        name: verified.isGuest
          ? (validCustom ? provided.slice(0, 24) : randomGuestAlias(verified.uid))
          : verified.name,
      };
    }
  }
  const safeId = String(payload.guestId || `guest_${crypto.randomUUID().slice(0, 8)}`)
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 40);
  const rawProvided = String(payload.guestName || "").trim();
  const isGeneric = !rawProvided || rawProvided.toLowerCase() === "guest player" || rawProvided.toLowerCase() === "guest";
  const safeName = (isGeneric ? randomGuestAlias(safeId) : rawProvided).slice(0, 24);
  return { uid: safeId, name: safeName, isGuest: true };
}

function sendWs(ws: WebSocket, ev: string, data: unknown, id?: number) {
  try {
    ws.send(JSON.stringify(id !== undefined ? { ev, id, data } : { ev, data }));
  } catch {
    // closed socket
  }
}

function serializeRoom(room: RoomRecord, viewerUid: string | null) {
  const mod = getGameModule(room.gameId);
  const pubState = room.state && mod ? mod.serializePublicState(room.state, viewerUid) : null;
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
    state: pubState,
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

function buildSeats(room: RoomRecord): PlayerSeat[] {
  return room.participants.map((p, idx) => ({
    id: p.uid,
    name: p.name,
    seat: idx,
    color: p.color || DEFAULT_SEAT_COLORS[idx % DEFAULT_SEAT_COLORS.length],
  }));
}

// ---------- 1. GameRoomDO — One isolated SQLite DO per room ----------

export class GameRoomDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  private async getRoom(): Promise<RoomRecord | null> {
    return (await this.ctx.storage.get<RoomRecord>("room")) ?? null;
  }

  private async saveRoom(room: RoomRecord): Promise<void> {
    await this.ctx.storage.put("room", room);
  }

  private async reportCompletionToVercel(room: RoomRecord): Promise<void> {
    if (room.resultReported || !this.env.APP_URL || !this.env.INTERNAL_SOCKET_SECRET) return;
    room.resultReported = true;
    await this.saveRoom(room);
    const endedAt = room.endedAt || Date.now();
    try {
      await fetch(`${this.env.APP_URL.replace(/\/$/, "")}/api/internal/match-result`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-internal-secret": this.env.INTERNAL_SOCKET_SECRET,
        },
        body: JSON.stringify({
          sessionId: room.sessionId,
          roomCode: room.roomCode,
          gameId: room.gameId,
          rated: room.rated,
          participants: room.participants.map((p) => ({
            uid: p.uid,
            name: p.name,
            seat: p.seat,
            isGuest: p.isGuest,
          })),
          winnerIds: room.winnerIds,
          isDraw: room.isDraw,
          endReason: room.endReason,
          movesCount: room.moves.length,
          durationMs: room.startedAt ? Math.max(0, endedAt - room.startedAt) : 0,
          endedAt,
          tournamentId: room.tournamentId,
          tournamentMatchId: room.tournamentMatchId,
        }),
      });
    } catch (err) {
      console.error("[GameRoomDO] Failed to report match result:", err);
    }
    await this.notifyLobby(room);
  }

  private async notifyLobby(room: RoomRecord): Promise<void> {
    try {
      const lobby = this.env.LOBBY_DO.getByName("lobby");
      await lobby.fetch("https://internal/room-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomCode: room.roomCode,
          gameId: room.gameId,
          status: room.status,
          players: room.participants.length,
          maxPlayers: room.maxPlayers,
          rated: room.rated,
          isPrivate: room.isPrivate,
        }),
      });
    } catch {
      // non-fatal
    }
  }

  private broadcastState(room: RoomRecord) {
    for (const ws of this.ctx.getWebSockets()) {
      const att = (ws.deserializeAttachment() || {}) as { identity?: Identity };
      const uid = att.identity?.uid ?? null;
      sendWs(ws, "room:state", serializeRoom(room, uid));
    }
  }

  private broadcast(ev: string, data: unknown) {
    for (const ws of this.ctx.getWebSockets()) sendWs(ws, ev, data);
  }

  private async startGame(room: RoomRecord): Promise<void> {
    const mod = getGameModule(room.gameId);
    if (!mod) throw new Error(`Missing game engine: ${room.gameId}`);
    const seats = buildSeats(room);
    room.state = mod.createInitialState(seats, room.variantConfig, Date.now());
    room.status = "playing";
    room.seq = 0;
    room.moves = [];
    room.winnerIds = [];
    room.isDraw = false;
    room.endReason = undefined;
    room.pendingRematch = [];
    room.resultReported = false;
    room.startedAt = Date.now();
    room.endedAt = null;
    await this.saveRoom(room);
    this.broadcastState(room);
    await this.notifyLobby(room);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Internal initialization called by LobbyDO
    if (request.method === "POST" && url.pathname === "/init") {
      const room = (await request.json()) as RoomRecord;
      await this.saveRoom(room);
      return Response.json({ ok: true, roomCode: room.roomCode, sessionId: room.sessionId });
    }

    if (request.headers.get("Upgrade") !== "websocket") {
      const room = await this.getRoom();
      return Response.json({ exists: Boolean(room), status: room?.status || null });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ identity: null });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, rawMsg: string | ArrayBuffer): Promise<void> {
    if (typeof rawMsg !== "string") return;
    let msg: WsEnvelope;
    try {
      msg = JSON.parse(rawMsg) as WsEnvelope;
    } catch {
      return;
    }
    const { ev, id, data = {} } = msg;
    const att = (ws.deserializeAttachment() || {}) as { identity?: Identity | null };
    const ack = (payload: unknown) => {
      if (id !== undefined) sendWs(ws, "__ack", payload, id);
    };

    if (ev === "auth:identify") {
      const identity = await resolveIdentity(data as { idToken?: string; guestId?: string; guestName?: string }, this.env);
      ws.serializeAttachment({ identity });
      ack({ ok: true, identity });
      return;
    }

    const identity = att.identity;
    if (!identity) {
      sendWs(ws, "room:error", { message: "Identify first." });
      ack({ ok: false, error: "Unauthenticated" });
      return;
    }

    const room = await this.getRoom();
    if (!room) {
      sendWs(ws, "room:error", { message: "Room not found or expired." });
      ack({ ok: false, error: "Room not found or expired." });
      return;
    }

    if (ev === "room:join") {
      const existing = room.participants.find((p) => p.uid === identity.uid);
      if (existing) {
        existing.connected = true;
        existing.disconnectedAt = null;
        existing.name = identity.name;
        await this.ctx.storage.deleteAlarm();
        await this.saveRoom(room);
        this.broadcastState(room);
        ack({ ok: true, roomCode: room.roomCode, role: "player", reconnected: true });
        return;
      }

      const allowedSeat =
        !room.reservedPlayerIds ||
        room.reservedPlayerIds.length === 0 ||
        room.reservedPlayerIds.includes(identity.uid);

      if (room.status === "waiting" && room.participants.length < room.maxPlayers && allowedSeat) {
        room.participants.push({
          uid: identity.uid,
          name: identity.name,
          seat: room.participants.length,
          color: DEFAULT_SEAT_COLORS[room.participants.length % DEFAULT_SEAT_COLORS.length],
          ready: true,
          connected: true,
          disconnectedAt: null,
          isGuest: identity.isGuest,
        });
        if (room.tournamentId && room.participants.length === 1) room.hostUid = identity.uid;
        await this.saveRoom(room);
        this.broadcastState(room);
        await this.notifyLobby(room);
        if (room.tournamentId && room.reservedPlayerIds && room.participants.length >= room.reservedPlayerIds.length) {
          await this.startGame(room);
        }
        ack({ ok: true, roomCode: room.roomCode, role: "player" });
        return;
      }

      if (room.allowSpectate) {
        if (!room.spectators.some((s) => s.uid === identity.uid)) {
          room.spectators.push({ uid: identity.uid, name: identity.name });
        }
        await this.saveRoom(room);
        this.broadcastState(room);
        ack({ ok: true, roomCode: room.roomCode, role: "spectator" });
        return;
      }

      ack({ ok: false, error: "Room is full." });
      return;
    }

    if (ev === "room:start") {
      if (room.hostUid !== identity.uid) {
        sendWs(ws, "room:error", { message: "Only the room host can start the game." });
        return;
      }
      if (room.status !== "waiting") return;
      if (room.participants.length < 2 && room.gameId !== "memory-match") {
        sendWs(ws, "room:error", { message: "Waiting for at least 2 players to start." });
        return;
      }
      await this.startGame(room);
      return;
    }

    if (ev === "room:action") {
      if (room.status !== "playing" || !room.state) return;
      if (!room.participants.some((p) => p.uid === identity.uid)) {
        sendWs(ws, "room:error", { message: "Spectators cannot submit moves." });
        ack({ ok: false, error: "Forbidden" });
        return;
      }
      if (data.seq !== room.seq) {
        sendWs(ws, "room:state", serializeRoom(room, identity.uid));
        ack({ ok: false, error: "Stale sequence — synced." });
        return;
      }
      const mod = getGameModule(room.gameId);
      if (!mod) return;
      const validation = mod.validateMove(room.state, identity.uid, data.move);
      if (!validation.valid) {
        sendWs(ws, "room:error", { message: validation.reason || "Illegal move." });
        ack({ ok: false, error: validation.reason || "Illegal move." });
        return;
      }
      const result = mod.applyMove(room.state, identity.uid, data.move);
      const nextSeq = room.seq + 1;
      room.state = result.state;
      room.seq = nextSeq;
      room.moves.push({
        seq: nextSeq,
        playerId: identity.uid,
        move: data.move,
        notation: result.notation,
        timestamp: Date.now(),
      });
      if (result.status.phase === "finished") {
        room.status = "finished";
        room.winnerIds = result.status.winnerIds;
        room.isDraw = result.status.isDraw;
        room.endReason = result.status.reason;
        room.endedAt = Date.now();
      }
      await this.saveRoom(room);
      this.broadcastState(room);
      this.broadcast("room:events", { events: result.events, seq: nextSeq });
      ack({ ok: true, seq: nextSeq });
      if (room.status === "finished") {
        this.ctx.waitUntil(this.reportCompletionToVercel(room));
      }
      return;
    }

    if (ev === "room:resign") {
      if (room.status !== "playing") return;
      if (!room.participants.some((p) => p.uid === identity.uid)) return;
      room.status = "finished";
      room.winnerIds = room.participants.filter((p) => p.uid !== identity.uid).map((p) => p.uid);
      room.isDraw = false;
      room.endReason = `${identity.name} resigned`;
      room.endedAt = Date.now();
      await this.saveRoom(room);
      this.broadcastState(room);
      this.ctx.waitUntil(this.reportCompletionToVercel(room));
      return;
    }

    if (ev === "room:rematch") {
      if (room.status !== "finished") return;
      if (!room.participants.some((p) => p.uid === identity.uid)) return;
      if (!room.pendingRematch.includes(identity.uid)) room.pendingRematch.push(identity.uid);
      if (room.pendingRematch.length >= room.participants.length) {
        room.participants.push(room.participants.shift()!);
        room.participants.forEach((p, idx) => { p.seat = idx; });
        await this.startGame(room);
      } else {
        await this.saveRoom(room);
        this.broadcastState(room);
      }
      return;
    }

    if (ev === "room:chat") {
      const text = String(data.text || "").trim().slice(0, 280);
      if (!text) {
        ack({ ok: false, error: "Empty message." });
        return;
      }
      const chatMsg = {
        id: `m_${Date.now()}_${crypto.randomUUID().slice(0, 4)}`,
        uid: identity.uid,
        name: identity.name,
        text,
        timestamp: Date.now(),
      };
      room.chat = [...room.chat.slice(-59), chatMsg];
      await this.saveRoom(room);
      this.broadcast("room:chat", chatMsg);
      ack({ ok: true });
      return;
    }

    if (ev === "room:reaction") {
      const code = String(data.code || "").trim().toLowerCase();
      if (!["gg", "wp", "gl", "nice", "thanks", "oops"].includes(code)) {
        ack({ ok: false, error: "Invalid reaction." });
        return;
      }
      this.broadcast("room:reaction", {
        uid: identity.uid,
        name: identity.name,
        code,
        timestamp: Date.now(),
      });
      ack({ ok: true, code });
      return;
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const att = (ws.deserializeAttachment() || {}) as { identity?: Identity | null };
    const id = att.identity;
    if (!id) return;
    const room = await this.getRoom();
    if (!room) return;
    const part = room.participants.find((p) => p.uid === id.uid);
    if (!part) return;

    // Check if player still has another open socket in this room
    const stillConnected = this.ctx
      .getWebSockets()
      .some((other) => other !== ws && ((other.deserializeAttachment() as { identity?: Identity })?.identity?.uid === id.uid));
    if (stillConnected) return;

    part.connected = false;
    part.disconnectedAt = Date.now();
    await this.saveRoom(room);
    this.broadcastState(room);
    this.broadcast("room:notice", { message: `${part.name} disconnected. Holding seat for 30s...` });
    if (room.status === "playing") {
      await this.ctx.storage.setAlarm(Date.now() + DISCONNECT_GRACE_MS);
    }
  }

  async alarm(): Promise<void> {
    const room = await this.getRoom();
    if (!room || room.status !== "playing") return;
    const stale = room.participants.find((p) => !p.connected && p.disconnectedAt && Date.now() - p.disconnectedAt >= DISCONNECT_GRACE_MS - 500);
    if (!stale) return;
    room.status = "finished";
    room.winnerIds = room.participants.filter((p) => p.uid !== stale.uid).map((p) => p.uid);
    room.isDraw = false;
    room.endReason = `${stale.name} disconnected`;
    room.endedAt = Date.now();
    await this.saveRoom(room);
    this.broadcastState(room);
    await this.reportCompletionToVercel(room);
  }

  webSocketError(ws: WebSocket): void {
    try { ws.close(); } catch { /* ignore */ }
  }
}

// ---------- 2. TournamentFeedDO — Instant live bracket/standings push ----------

export class TournamentFeedDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/broadcast") {
      const payload = await request.json();
      for (const ws of this.ctx.getWebSockets()) {
        sendWs(ws, "tournament:changed", payload);
      }
      return Response.json({ ok: true, watchers: this.ctx.getWebSockets().length });
    }
    if (request.headers.get("Upgrade") !== "websocket") {
      return Response.json({ ok: true, watchers: this.ctx.getWebSockets().length });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(): void {
    // Watch-only broadcast feed
  }
  webSocketClose(ws: WebSocket): void {
    try { ws.close(); } catch { /* ignore */ }
  }
}

// ---------- 3. LobbyDO — Public rooms list & Matchmaking queues ----------

interface RoomSummary {
  roomCode: string;
  gameId: GameSlug;
  status: string;
  players: number;
  maxPlayers: number;
  rated: boolean;
  isPrivate: boolean;
  updatedAt: number;
}

export class LobbyDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  private async getRooms(): Promise<Record<string, RoomSummary>> {
    return (await this.ctx.storage.get<Record<string, RoomSummary>>("rooms")) || {};
  }

  private async getQueues(): Promise<Record<string, QueueEntry[]>> {
    return (await this.ctx.storage.get<Record<string, QueueEntry[]>>("queues")) || {};
  }

  private async createRoomInternal(params: {
    hostUid: string;
    hostName: string;
    hostIsGuest: boolean;
    gameId: GameSlug;
    maxPlayers: number;
    isPrivate: boolean;
    rated: boolean;
    variantConfig?: Record<string, unknown>;
    tournamentId?: string;
    tournamentMatchId?: string;
    reservedPlayerIds?: string[];
    preseatPlayers?: Array<{ uid: string; name: string; isGuest: boolean }>;
  }): Promise<RoomRecord> {
    const meta = getGameMeta(params.gameId);
    if (!meta) throw new Error(`Unknown game: ${params.gameId}`);
    const allowedMax = meta.playerCounts.includes(params.maxPlayers) ? params.maxPlayers : meta.playerCounts[0];

    const rooms = await this.getRooms();
    let code = makeRoomCode();
    while (rooms[code]) code = makeRoomCode();

    const room: RoomRecord = {
      sessionId: `ses_${crypto.randomUUID()}`,
      roomCode: code,
      gameId: params.gameId,
      hostUid: params.hostUid,
      maxPlayers: params.reservedPlayerIds?.length ? Math.max(2, params.reservedPlayerIds.length) : allowedMax,
      isPrivate: params.isPrivate,
      allowSpectate: meta.supportsSpectate && !params.isPrivate,
      rated: params.rated && !params.hostIsGuest && allowedMax === 2,
      variantConfig: params.variantConfig || {},
      status: "waiting",
      participants: (params.preseatPlayers || []).map((p, idx) => ({
        uid: p.uid,
        name: p.name,
        seat: idx,
        color: DEFAULT_SEAT_COLORS[idx % DEFAULT_SEAT_COLORS.length],
        ready: true,
        connected: false,
        disconnectedAt: null,
        isGuest: p.isGuest,
      })),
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

    const roomStub = this.env.GAME_ROOM_DO.getByName(`room:${code}`);
    await roomStub.fetch("https://internal/init", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(room),
    });

    rooms[code] = {
      roomCode: code,
      gameId: room.gameId,
      status: room.status,
      players: room.participants.length,
      maxPlayers: room.maxPlayers,
      rated: room.rated,
      isPrivate: room.isPrivate,
      updatedAt: Date.now(),
    };
    await this.ctx.storage.put("rooms", rooms);
    return room;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      const rooms = await this.getRooms();
      const activeRooms = Object.values(rooms).filter((r) => r.status !== "finished" && Date.now() - r.updatedAt < 6 * 3_600_000).length;
      return Response.json({
        ok: true,
        backend: "cloudflare-do",
        onlinePlayers: this.ctx.getWebSockets().length,
        activeRooms,
        timestamp: Date.now(),
      });
    }

    if (url.pathname === "/rooms") {
      const rooms = await this.getRooms();
      const open = Object.values(rooms).filter(
        (r) => !r.isPrivate && r.status !== "finished" && Date.now() - r.updatedAt < 6 * 3_600_000
      );
      return Response.json({ rooms: open });
    }

    if (request.method === "POST" && url.pathname === "/room-summary") {
      const sum = (await request.json()) as RoomSummary;
      const rooms = await this.getRooms();
      if (sum.status === "finished") delete rooms[sum.roomCode];
      else rooms[sum.roomCode] = { ...sum, updatedAt: Date.now() };
      await this.ctx.storage.put("rooms", rooms);
      return Response.json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/create-room") {
      try {
        const body = (await request.json()) as Record<string, unknown>;
        const room = await this.createRoomInternal({
          hostUid: String(body.hostUid),
          hostName: String(body.hostName || "Host"),
          hostIsGuest: Boolean(body.hostIsGuest),
          gameId: body.gameId as GameSlug,
          maxPlayers: Number(body.maxPlayers || 2),
          isPrivate: Boolean(body.isPrivate),
          rated: Boolean(body.rated),
          variantConfig: (body.variantConfig as Record<string, unknown>) || {},
          tournamentId: body.tournamentId ? String(body.tournamentId) : undefined,
          tournamentMatchId: body.tournamentMatchId ? String(body.tournamentMatchId) : undefined,
          reservedPlayerIds: Array.isArray(body.reservedPlayerIds) ? body.reservedPlayerIds.map(String) : undefined,
        });
        return Response.json({ ok: true, roomCode: room.roomCode, sessionId: room.sessionId });
      } catch (err) {
        return Response.json({ ok: false, error: err instanceof Error ? err.message : "Bad request" }, { status: 400 });
      }
    }

    if (request.headers.get("Upgrade") === "websocket") {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ identity: null });
      return new Response(null, { status: 101, webSocket: client });
    }

    return Response.json({ error: "Not found" }, { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, rawMsg: string | ArrayBuffer): Promise<void> {
    if (typeof rawMsg !== "string") return;
    let msg: WsEnvelope;
    try { msg = JSON.parse(rawMsg) as WsEnvelope; } catch { return; }
    const { ev, id, data = {} } = msg;
    const ack = (payload: unknown) => {
      if (id !== undefined) sendWs(ws, "__ack", payload, id);
    };

    if (ev === "auth:identify") {
      const identity = await resolveIdentity(data as { idToken?: string; guestId?: string; guestName?: string }, this.env);
      ws.serializeAttachment({ identity });
      ack({ ok: true, identity });
      return;
    }

    const att = (ws.deserializeAttachment() || {}) as { identity?: Identity | null };
    const identity = att.identity;
    if (!identity) { ack({ ok: false, error: "Unauthenticated" }); return; }

    if (ev === "room:create") {
      try {
        const room = await this.createRoomInternal({
          hostUid: identity.uid,
          hostName: identity.name,
          hostIsGuest: identity.isGuest,
          gameId: data.gameId as GameSlug,
          maxPlayers: Number(data.maxPlayers || 2),
          isPrivate: Boolean(data.isPrivate),
          rated: Boolean(data.rated),
          variantConfig: (data.variantConfig as Record<string, unknown>) || {},
        });
        ack({ ok: true, roomCode: room.roomCode, sessionId: room.sessionId });
      } catch (err) {
        ack({ ok: false, error: err instanceof Error ? err.message : "Could not create room." });
      }
      return;
    }

    if (ev === "queue:join") {
      const gameId = data.gameId as GameSlug;
      const maxPlayers = Math.max(2, Number(data.maxPlayers || 2));
      const rated = Boolean(data.rated) && !identity.isGuest;
      const qKey = `${gameId}:${maxPlayers}:${rated ? "r" : "u"}`;
      const queues = await this.getQueues();
      // Remove duplicates first
      for (const k of Object.keys(queues)) queues[k] = queues[k].filter((e) => e.uid !== identity.uid);
      const list = queues[qKey] || [];
      list.push({ uid: identity.uid, name: identity.name, gameId, maxPlayers, rated, isGuest: identity.isGuest, joinedAt: Date.now() });
      queues[qKey] = list;
      ack({ ok: true, queued: true });

      if (list.length >= maxPlayers) {
        const matched = list.splice(0, maxPlayers);
        queues[qKey] = list;
        const room = await this.createRoomInternal({
          hostUid: matched[0].uid,
          hostName: matched[0].name,
          hostIsGuest: matched[0].isGuest,
          gameId,
          maxPlayers,
          isPrivate: false,
          rated,
          reservedPlayerIds: matched.map((m) => m.uid),
        });
        // Notify matched sockets
        for (const s of this.ctx.getWebSockets()) {
          const sa = (s.deserializeAttachment() || {}) as { identity?: Identity };
          if (sa.identity && matched.some((m) => m.uid === sa.identity!.uid)) {
            sendWs(s, "queue:matched", { roomCode: room.roomCode, gameId });
          }
        }
      }
      await this.ctx.storage.put("queues", queues);
      return;
    }

    if (ev === "queue:leave") {
      const queues = await this.getQueues();
      for (const k of Object.keys(queues)) queues[k] = queues[k].filter((e) => e.uid !== identity.uid);
      await this.ctx.storage.put("queues", queues);
      return;
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const att = (ws.deserializeAttachment() || {}) as { identity?: Identity | null };
    if (att.identity) {
      const queues = await this.getQueues();
      for (const k of Object.keys(queues)) queues[k] = queues[k].filter((e) => e.uid !== att.identity!.uid);
      await this.ctx.storage.put("queues", queues);
    }
  }
}

// ---------- Worker Router ----------

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // Health & public lobby endpoints
    if (path === "/health" || path === "/rooms") {
      const stub = env.LOBBY_DO.getByName("lobby");
      const res = await stub.fetch(request);
      const data = await res.json();
      return jsonResp(data, res.status, request, env);
    }

    // Internal Vercel -> Worker tournament push
    if (request.method === "POST" && path === "/internal/tournament-event") {
      if (!isInternalAuthorized(request, env)) return jsonResp({ error: "Forbidden" }, 403, request, env);
      const body = (await request.json()) as { tournamentId?: string };
      if (!body.tournamentId) return jsonResp({ error: "Missing tournamentId" }, 400, request, env);
      const feed = env.TOURNAMENT_FEED_DO.getByName(`tour:${body.tournamentId}`);
      await feed.fetch("https://internal/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return jsonResp({ ok: true }, 200, request, env);
    }

    // Internal Vercel -> Worker tournament room creation
    if (request.method === "POST" && path === "/internal/tournament-room") {
      if (!isInternalAuthorized(request, env)) return jsonResp({ error: "Forbidden" }, 403, request, env);
      const body = (await request.json()) as {
        tournamentId?: string;
        matchId?: string;
        gameId?: GameSlug;
        hostUid?: string;
        hostName?: string;
        playerIds?: string[];
      };
      const lobby = env.LOBBY_DO.getByName("lobby");
      const res = await lobby.fetch("https://internal/create-room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostUid: body.hostUid || "system",
          hostName: body.hostName || "Host",
          hostIsGuest: false,
          gameId: body.gameId,
          maxPlayers: Math.max(2, body.playerIds?.length || 2),
          isPrivate: false,
          rated: false,
          tournamentId: body.tournamentId,
          tournamentMatchId: body.matchId,
          reservedPlayerIds: body.playerIds || [],
        }),
      });
      return jsonResp(await res.json(), res.status, request, env);
    }

    // WebSocket routes (24x7 zero-sleep Hibernation Durable Objects)
    if (path === "/ws/lobby") {
      return env.LOBBY_DO.getByName("lobby").fetch(request);
    }
    const roomMatch = path.match(/^\/ws\/room\/([A-Za-z0-9]{4,10})$/);
    if (roomMatch) {
      return env.GAME_ROOM_DO.getByName(`room:${roomMatch[1].toUpperCase()}`).fetch(request);
    }
    const tourMatch = path.match(/^\/ws\/tournament\/([A-Za-z0-9_-]{3,120})$/);
    if (tourMatch) {
      return env.TOURNAMENT_FEED_DO.getByName(`tour:${tourMatch[1]}`).fetch(request);
    }

    return jsonResp({ service: "parlor-ws", backend: "cloudflare-do", ok: true }, 200, request, env);
  },
} satisfies ExportedHandler<Env>;
