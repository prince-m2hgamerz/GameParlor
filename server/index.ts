import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { Server, type Socket } from "socket.io";

// Load .env.local automatically for the standalone Socket.IO Node process
const envFile = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

import { getFirebaseAdmin } from "../src/lib/firebase/admin";
import { getGameModule } from "../src/games/all-engines";
import { generateGuestName, isGenericGuestName } from "../src/lib/guest-names";
import {
  ChatMessageSchema,
  CreateRoomSchema,
  JoinRoomSchema,
  QueueJoinSchema,
  ReactionSchema,
  RoomActionSchema,
  RoomCodeSchema,
} from "../src/lib/validation/schemas";
import { createStateStore, DEFAULT_SEAT_COLORS, type RoomRecord } from "./store";
import { RateLimiter } from "./rate-limit";
import { buildSeatsFromRoom, createRoomRecord, serializeRoomForViewer } from "./room-manager";
import { persistMatchCompletion, persistMove, persistSessionSnapshot } from "./persistence";

interface SocketIdentity {
  uid: string;
  name: string;
  isGuest: boolean;
}

const PORT = Number(process.env.SOCKET_PORT || 3001);
const CORS_ORIGIN = (process.env.CORS_ORIGIN || "http://localhost:3000").split(",").map((s) => s.trim());
const DISCONNECT_GRACE_MS = 30_000;
const INTERNAL_SECRET = process.env.INTERNAL_SOCKET_SECRET || "";

function isLocalInternalRequest(req: http.IncomingMessage): boolean {
  if (INTERNAL_SECRET && req.headers["x-internal-secret"] === INTERNAL_SECRET) return true;
  if (INTERNAL_SECRET) return false;
  const addr = req.socket.remoteAddress || "";
  return addr === "127.0.0.1" || addr === "::1" || addr === "::ffff:127.0.0.1";
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 100_000) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

const store = createStateStore();
const limiter = new RateLimiter();
const socketIdentities = new Map<string, SocketIdentity>();
const socketToRoom = new Map<string, string>();
const disconnectTimers = new Map<string, NodeJS.Timeout>();

function broadcastRoom(io: Server, room: RoomRecord) {
  for (const p of room.participants) {
    if (p.socketId) {
      io.to(p.socketId).emit("room:state", serializeRoomForViewer(room, p.uid));
    }
  }
  for (const s of room.spectators) {
    io.to(s.socketId).emit("room:state", serializeRoomForViewer(room, null));
  }
}

async function startRoomGame(io: Server, room: RoomRecord) {
  const mod = getGameModule(room.gameId);
  if (!mod) throw new Error(`Game engine missing for ${room.gameId}`);
  const seats = buildSeatsFromRoom(room);
  const initial = mod.createInitialState(seats, room.variantConfig, Date.now());
  room.state = initial;
  room.status = "playing";
  room.seq = 0;
  room.moves = [];
  room.winnerIds = [];
  room.isDraw = false;
  room.endReason = undefined;
  room.pendingRematch = [];
  room.startedAt = Date.now();
  room.endedAt = null;
  await store.setRoom(room);
  broadcastRoom(io, room);
  const pub = mod.serializePublicState(initial, null);
  void persistSessionSnapshot(room, pub);
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && (CORS_ORIGIN.includes(origin) || CORS_ORIGIN.includes("*"))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Content-Type", "application/json");

  if (req.url === "/health") {
    const [onlinePlayers, activeRooms] = await Promise.all([
      store.getOnlineCount(),
      store.countActiveRooms(),
    ]);
    res.writeHead(200);
    res.end(
      JSON.stringify({
        ok: true,
        backend: store.backend,
        onlinePlayers,
        activeRooms,
        timestamp: Date.now(),
      })
    );
    return;
  }

  if (req.url === "/rooms") {
    const rooms = await store.listPublicRooms();
    res.writeHead(200);
    res.end(
      JSON.stringify({
        rooms: rooms.map((r) => ({
          roomCode: r.roomCode,
          gameId: r.gameId,
          status: r.status,
          players: r.participants.length,
          maxPlayers: r.maxPlayers,
          rated: r.rated,
        })),
      })
    );
    return;
  }

  if (req.method === "POST" && req.url === "/internal/tournament-event") {
    if (!isLocalInternalRequest(req)) {
      res.writeHead(403);
      res.end(JSON.stringify({ error: "Forbidden" }));
      return;
    }
    try {
      const body = await readJsonBody(req);
      const tId = String(body.tournamentId || "");
      if (tId) {
        io.to(`tour:${tId}`).emit("tournament:changed", {
          tournamentId: tId,
          event: body.event || "updated",
          timestamp: Date.now(),
        });
        io.to("tournaments:feed").emit("tournaments:feed_changed", {
          tournamentId: tId,
          event: body.event || "updated",
        });
      }
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true }));
    } catch {
      res.writeHead(400);
      res.end(JSON.stringify({ error: "Bad payload" }));
    }
    return;
  }

  if (req.method === "POST" && req.url === "/internal/tournament-room") {
    if (!isLocalInternalRequest(req)) {
      res.writeHead(403);
      res.end(JSON.stringify({ error: "Forbidden" }));
      return;
    }
    try {
      const body = await readJsonBody(req);
      const tournamentId = String(body.tournamentId || "");
      const matchId = String(body.matchId || "");
      const gameId = String(body.gameId || "") as import("../src/games/types").GameSlug;
      const hostUid = String(body.hostUid || "");
      const hostName = String(body.hostName || "Host");
      const reservedPlayerIds = Array.isArray(body.playerIds)
        ? body.playerIds.map((u) => String(u)).slice(0, 4)
        : [];

      const room = await createRoomRecord(store, {
        hostUid,
        hostName,
        hostSocketId: "",
        hostIsGuest: false,
        gameId,
        maxPlayers: Math.max(2, reservedPlayerIds.length),
        isPrivate: false,
        rated: false,
        variantConfig: {},
        tournamentId,
        tournamentMatchId: matchId,
        reservedPlayerIds,
      });
      // Replace initial placeholder host participant so only reserved match players sit when joining
      room.participants = [];
      await store.setRoom(room);

      res.writeHead(200);
      res.end(JSON.stringify({ ok: true, roomCode: room.roomCode, sessionId: room.sessionId }));
    } catch (err) {
      res.writeHead(400);
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : "Could not create tournament room" }));
    }
    return;
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: "Not found" }));
});

const io = new Server(server, {
  cors: {
    origin: CORS_ORIGIN.includes("*") ? true : CORS_ORIGIN,
    methods: ["GET", "POST"],
    credentials: true,
  },
  transports: ["websocket", "polling"],
});

function getIdentity(socket: Socket): SocketIdentity | null {
  return socketIdentities.get(socket.id) ?? null;
}

function handleError(socket: Socket, message: string, code = "BAD_REQUEST") {
  socket.emit("room:error", { code, message });
}

io.on("connection", (socket) => {
  socket.on("auth:identify", async (payload: { idToken?: string; guestId?: string; guestName?: string }, ack?: (res: unknown) => void) => {
    try {
      if (payload?.idToken) {
        const admin = getFirebaseAdmin();
        if (admin) {
          const decoded = await admin.auth.verifyIdToken(payload.idToken);
          const identity: SocketIdentity = {
            uid: decoded.uid,
            name: (decoded.name || payload.guestName || "Player").slice(0, 28),
            isGuest: decoded.firebase?.sign_in_provider === "anonymous",
          };
          socketIdentities.set(socket.id, identity);
          await store.setPresence({
            uid: identity.uid,
            name: identity.name,
            socketId: socket.id,
            status: "online",
            updatedAt: Date.now(),
          });
          io.emit("presence:count", { count: await store.getOnlineCount() });
          ack?.({ ok: true, identity });
          return;
        }
      }

      // Guest fallback for unrated local/private play when Firebase Admin isn't configured
      const rawGuestId = (payload?.guestId || `guest_${socket.id.slice(0, 8)}`).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
      const safeName = (!isGenericGuestName(payload?.guestName) ? payload!.guestName! : generateGuestName(rawGuestId)).trim().slice(0, 24);
      const identity: SocketIdentity = { uid: rawGuestId, name: safeName, isGuest: true };
      socketIdentities.set(socket.id, identity);
      await store.setPresence({
        uid: identity.uid,
        name: identity.name,
        socketId: socket.id,
        status: "online",
        updatedAt: Date.now(),
      });
      io.emit("presence:count", { count: await store.getOnlineCount() });
      ack?.({ ok: true, identity });
    } catch {
      ack?.({ ok: false, error: "Authentication failed." });
    }
  });

  socket.on("tournament:watch", (raw: { tournamentId?: string }) => {
    const tId = String(raw?.tournamentId || "").slice(0, 120);
    if (tId) socket.join(`tour:${tId}`);
    else socket.join("tournaments:feed");
  });

  socket.on("tournament:unwatch", (raw: { tournamentId?: string }) => {
    const tId = String(raw?.tournamentId || "").slice(0, 120);
    if (tId) socket.leave(`tour:${tId}`);
    else socket.leave("tournaments:feed");
  });

  socket.on("room:create", async (raw, ack?: (res: unknown) => void) => {
    const id = getIdentity(socket);
    if (!id) return handleError(socket, "Identify first.", "UNAUTHENTICATED");
    if (!limiter.allow(`create:${id.uid}`, 10, 60_000)) {
      return handleError(socket, "Too many rooms created recently. Wait a moment.", "RATE_LIMITED");
    }
    const parsed = CreateRoomSchema.safeParse(raw);
    if (!parsed.success) return handleError(socket, parsed.error.issues[0]?.message || "Invalid room settings.");
    try {
      const room = await createRoomRecord(store, {
        hostUid: id.uid,
        hostName: id.name,
        hostSocketId: socket.id,
        hostIsGuest: id.isGuest,
        ...parsed.data,
      });
      socket.join(room.roomCode);
      socketToRoom.set(socket.id, room.roomCode);
      const view = serializeRoomForViewer(room, id.uid);
      socket.emit("room:state", view);
      ack?.({ ok: true, roomCode: room.roomCode, sessionId: room.sessionId });
    } catch (err) {
      handleError(socket, err instanceof Error ? err.message : "Could not create room.");
    }
  });

  socket.on("room:join", async (raw, ack?: (res: unknown) => void) => {
    const id = getIdentity(socket);
    if (!id) return handleError(socket, "Identify first.", "UNAUTHENTICATED");
    const parsed = JoinRoomSchema.safeParse(raw);
    if (!parsed.success) return handleError(socket, "Invalid room code format.");
    const room = await store.getRoomByCode(parsed.data.roomCode);
    if (!room) {
      ack?.({ ok: false, error: "Room not found or expired." });
      return handleError(socket, "Room not found or expired.", "NOT_FOUND");
    }

    // Reconnection path if already a participant
    const existing = room.participants.find((p) => p.uid === id.uid);
    if (existing) {
      const timerKey = `${room.roomCode}:${id.uid}`;
      const timer = disconnectTimers.get(timerKey);
      if (timer) {
        clearTimeout(timer);
        disconnectTimers.delete(timerKey);
      }
      existing.connected = true;
      existing.disconnectedAt = null;
      existing.socketId = socket.id;
      existing.name = id.name;
      socket.join(room.roomCode);
      socketToRoom.set(socket.id, room.roomCode);
      await store.setRoom(room);
      broadcastRoom(io, room);
      ack?.({ ok: true, roomCode: room.roomCode, role: "player", reconnected: true });
      return;
    }

    // Join as new player if room waiting and has open slot (respecting tournament reservations)
    const allowedSeat = !room.reservedPlayerIds || room.reservedPlayerIds.length === 0 || room.reservedPlayerIds.includes(id.uid);
    if (room.status === "waiting" && room.participants.length < room.maxPlayers && allowedSeat) {
      room.participants.push({
        uid: id.uid,
        name: id.name,
        seat: room.participants.length,
        color: DEFAULT_SEAT_COLORS[room.participants.length % DEFAULT_SEAT_COLORS.length],
        ready: true,
        connected: true,
        disconnectedAt: null,
        socketId: socket.id,
        isGuest: id.isGuest,
      });
      socket.join(room.roomCode);
      socketToRoom.set(socket.id, room.roomCode);
      // Auto-assign hostUid to first reserved player who enters a tournament room so they can start
      if (room.tournamentId && room.participants.length === 1) {
        room.hostUid = id.uid;
      }
      await store.setRoom(room);
      broadcastRoom(io, room);
      // Auto-start tournament matches once all reserved players have arrived
      if (room.tournamentId && room.reservedPlayerIds && room.participants.length >= room.reservedPlayerIds.length) {
        try {
          await startRoomGame(io, room);
        } catch (err) {
          console.warn("[parlor-ws] tournament auto-start failed:", err instanceof Error ? err.message : err);
        }
      }
      ack?.({ ok: true, roomCode: room.roomCode, role: "player" });
      return;
    }

    // Otherwise try spectator if permitted
    if (room.allowSpectate) {
      if (!room.spectators.some((s) => s.uid === id.uid)) {
        room.spectators.push({ uid: id.uid, name: id.name, socketId: socket.id });
      }
      socket.join(room.roomCode);
      socketToRoom.set(socket.id, room.roomCode);
      await store.setRoom(room);
      broadcastRoom(io, room);
      ack?.({ ok: true, roomCode: room.roomCode, role: "spectator" });
      return;
    }

    ack?.({ ok: false, error: "Room is full." });
    handleError(socket, "Room is full and spectators are disabled.", "ROOM_FULL");
  });

  socket.on("room:start", async (raw: { roomCode?: string }) => {
    const id = getIdentity(socket);
    if (!id) return handleError(socket, "Unauthenticated.");
    const parsedCode = RoomCodeSchema.safeParse(raw?.roomCode);
    if (!parsedCode.success) return handleError(socket, "Invalid room code.");
    const room = await store.getRoomByCode(parsedCode.data);
    if (!room) return handleError(socket, "Room not found.");
    if (room.hostUid !== id.uid) return handleError(socket, "Only the room host can start the game.", "FORBIDDEN");
    if (room.status !== "waiting") return handleError(socket, "Game already started.");
    if (room.participants.length < 2 && room.gameId !== "memory-match") {
      return handleError(socket, "Waiting for at least 2 players to start.");
    }
    try {
      await startRoomGame(io, room);
    } catch (err) {
      handleError(socket, err instanceof Error ? err.message : "Could not start game.");
    }
  });

  socket.on("room:action", async (raw, ack?: (res: unknown) => void) => {
    const id = getIdentity(socket);
    if (!id) return handleError(socket, "Unauthenticated.");
    if (!limiter.allow(`action:${id.uid}`, 25, 3_000)) {
      ack?.({ ok: false, error: "Too many moves sent rapidly." });
      return handleError(socket, "Slow down — too many actions.", "RATE_LIMITED");
    }
    const parsed = RoomActionSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid move payload." });
      return handleError(socket, "Invalid move payload.");
    }
    const room = await store.getRoomById(parsed.data.sessionId);
    if (!room || room.status !== "playing" || !room.state) {
      ack?.({ ok: false, error: "Active game session not found." });
      return handleError(socket, "Active game session not found.");
    }
    // Verify participant seat
    if (!room.participants.some((p) => p.uid === id.uid)) {
      ack?.({ ok: false, error: "Spectators cannot submit moves." });
      return handleError(socket, "Spectators cannot submit moves.", "FORBIDDEN");
    }
    // Anti-duplicate / ordering check
    if (parsed.data.seq !== room.seq) {
      ack?.({ ok: false, error: "Stale or duplicate move sequence. Syncing state..." });
      socket.emit("room:state", serializeRoomForViewer(room, id.uid));
      return;
    }

    const mod = getGameModule(room.gameId);
    if (!mod) return handleError(socket, "Game engine unavailable.");

    const validation = mod.validateMove(room.state, id.uid, parsed.data.move);
    if (!validation.valid) {
      ack?.({ ok: false, error: validation.reason || "Illegal move." });
      return handleError(socket, validation.reason || "Illegal move.", "ILLEGAL_MOVE");
    }

    try {
      const result = mod.applyMove(room.state, id.uid, parsed.data.move);
      const moveSeq = room.seq + 1;
      room.state = result.state;
      room.seq = moveSeq;
      room.moves.push({
        seq: moveSeq,
        playerId: id.uid,
        move: parsed.data.move,
        notation: result.notation,
        timestamp: Date.now(),
      });

      if (result.status.phase === "finished") {
        room.status = "finished";
        room.winnerIds = result.status.winnerIds;
        room.isDraw = result.status.isDraw;
        room.endReason = result.status.reason;
        room.endedAt = Date.now();
        void persistMatchCompletion(room);
      }

      await store.setRoom(room);
      broadcastRoom(io, room);
      io.to(room.roomCode).emit("room:events", { events: result.events, seq: moveSeq });
      void persistMove(room.sessionId, moveSeq, id.uid, parsed.data.move, result.notation);
      void persistSessionSnapshot(room, mod.serializePublicState(room.state, null));
      ack?.({ ok: true, seq: moveSeq });
    } catch (err) {
      ack?.({ ok: false, error: err instanceof Error ? err.message : "Move execution failed." });
      handleError(socket, err instanceof Error ? err.message : "Move execution failed.");
    }
  });

  socket.on("room:resign", async (raw: { sessionId?: string }) => {
    const id = getIdentity(socket);
    if (!id || !raw?.sessionId) return;
    const room = await store.getRoomById(raw.sessionId);
    if (!room || room.status !== "playing") return;
    if (!room.participants.some((p) => p.uid === id.uid)) return;
    room.status = "finished";
    room.winnerIds = room.participants.filter((p) => p.uid !== id.uid).map((p) => p.uid);
    room.isDraw = false;
    room.endReason = `${id.name} resigned`;
    room.endedAt = Date.now();
    await store.setRoom(room);
    broadcastRoom(io, room);
    void persistMatchCompletion(room);
  });

  socket.on("room:rematch", async (raw: { roomCode?: string }) => {
    const id = getIdentity(socket);
    if (!id || !raw?.roomCode) return;
    const room = await store.getRoomByCode(raw.roomCode);
    if (!room || room.status !== "finished") return;
    if (!room.participants.some((p) => p.uid === id.uid)) return;
    if (!room.pendingRematch.includes(id.uid)) {
      room.pendingRematch.push(id.uid);
    }
    if (room.pendingRematch.length >= room.participants.length) {
      // Rotate seat order fairly for rematch
      room.participants.push(room.participants.shift()!);
      room.participants.forEach((p, idx) => {
        p.seat = idx;
      });
      await startRoomGame(io, room);
    } else {
      await store.setRoom(room);
      broadcastRoom(io, room);
    }
  });

  socket.on("room:chat", async (raw, ack?: (res: unknown) => void) => {
    const id = getIdentity(socket);
    if (!id) {
      ack?.({ ok: false, error: "Identify first." });
      return;
    }
    if (!limiter.allow(`chat:${id.uid}`, 6, 5_000)) {
      ack?.({ ok: false, error: "Sending too fast." });
      return;
    }
    const parsed = ChatMessageSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid message." });
      return;
    }
    const room = await store.getRoomById(parsed.data.sessionId);
    if (!room) {
      ack?.({ ok: false, error: "Room not found." });
      return;
    }
    const msg = {
      id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      uid: id.uid,
      name: id.name,
      text: parsed.data.text,
      timestamp: Date.now(),
    };
    room.chat.push(msg);
    if (room.chat.length > 60) room.chat = room.chat.slice(-60);
    await store.setRoom(room);
    io.to(room.roomCode).emit("room:chat", msg);
    ack?.({ ok: true });
  });

  socket.on("room:reaction", async (raw, ack?: (res: unknown) => void) => {
    const id = getIdentity(socket);
    if (!id) {
      ack?.({ ok: false, error: "Identify first." });
      return;
    }
    if (!limiter.allow(`react:${id.uid}`, 8, 4_000)) {
      ack?.({ ok: false, error: "Wait a moment before reacting again." });
      return;
    }
    const parsed = ReactionSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: "Invalid reaction." });
      return;
    }
    const room = await store.getRoomById(parsed.data.sessionId);
    if (!room) {
      ack?.({ ok: false, error: "Room not found." });
      return;
    }
    io.to(room.roomCode).emit("room:reaction", {
      uid: id.uid,
      name: id.name,
      code: parsed.data.code,
      timestamp: Date.now(),
    });
    ack?.({ ok: true, code: parsed.data.code });
  });

  socket.on("queue:join", async (raw, ack?: (res: unknown) => void) => {
    const id = getIdentity(socket);
    if (!id) return handleError(socket, "Identify first.");
    const parsed = QueueJoinSchema.safeParse(raw);
    if (!parsed.success) return handleError(socket, "Invalid matchmaking request.");
    const { gameId, maxPlayers, rated } = parsed.data;
    const safeRated = rated && !id.isGuest;
    await store.enqueue({
      uid: id.uid,
      name: id.name,
      socketId: socket.id,
      gameId,
      maxPlayers,
      rated: safeRated,
      isGuest: id.isGuest,
      joinedAt: Date.now(),
    });
    ack?.({ ok: true, queued: true });

    const queue = await store.getQueue(gameId, maxPlayers, safeRated);
    if (queue.length >= maxPlayers) {
      const matched = queue.slice(0, maxPlayers);
      for (const m of matched) await store.dequeue(m.uid);
      const [host, ...others] = matched;
      const room = await createRoomRecord(store, {
        hostUid: host.uid,
        hostName: host.name,
        hostSocketId: host.socketId,
        hostIsGuest: host.isGuest,
        gameId,
        maxPlayers,
        isPrivate: false,
        rated: safeRated,
        variantConfig: {},
      });
      io.sockets.sockets.get(host.socketId)?.join(room.roomCode);
      socketToRoom.set(host.socketId, room.roomCode);

      for (const p of others) {
        room.participants.push({
          uid: p.uid,
          name: p.name,
          seat: room.participants.length,
          color: DEFAULT_SEAT_COLORS[room.participants.length % DEFAULT_SEAT_COLORS.length],
          ready: true,
          connected: true,
          disconnectedAt: null,
          socketId: p.socketId,
          isGuest: p.isGuest,
        });
        io.sockets.sockets.get(p.socketId)?.join(room.roomCode);
        socketToRoom.set(p.socketId, room.roomCode);
      }
      await startRoomGame(io, room);
      for (const p of matched) {
        io.to(p.socketId).emit("queue:matched", { roomCode: room.roomCode, gameId });
      }
    }
  });

  socket.on("queue:leave", async () => {
    const id = getIdentity(socket);
    if (!id) return;
    await store.dequeue(id.uid);
  });

  socket.on("disconnect", async () => {
    const id = getIdentity(socket);
    const roomCode = socketToRoom.get(socket.id);
    socketToRoom.delete(socket.id);
    socketIdentities.delete(socket.id);

    if (id) {
      await store.dequeue(id.uid);
      await store.removePresence(id.uid, socket.id);
      io.emit("presence:count", { count: await store.getOnlineCount() });
    }

    if (id && roomCode) {
      const room = await store.getRoomByCode(roomCode);
      if (!room) return;
      room.spectators = room.spectators.filter((s) => s.socketId !== socket.id);
      const participant = room.participants.find((p) => p.uid === id.uid);
      if (participant) {
        participant.connected = false;
        participant.disconnectedAt = Date.now();
        participant.socketId = null;
        await store.setRoom(room);
        broadcastRoom(io, room);
        io.to(room.roomCode).emit("room:notice", {
          message: `${participant.name} disconnected. Holding seat for 30s...`,
        });

        const timerKey = `${room.roomCode}:${id.uid}`;
        const existingTimer = disconnectTimers.get(timerKey);
        if (existingTimer) clearTimeout(existingTimer);
        disconnectTimers.set(
          timerKey,
          setTimeout(async () => {
            disconnectTimers.delete(timerKey);
            const latest = await store.getRoomByCode(roomCode);
            if (!latest) return;
            const target = latest.participants.find((p) => p.uid === id.uid);
            if (!target || target.connected) return;
            if (latest.status === "playing") {
              latest.status = "finished";
              latest.winnerIds = latest.participants.filter((p) => p.uid !== id.uid).map((p) => p.uid);
              latest.isDraw = false;
              latest.endReason = `${target.name} disconnected`;
              latest.endedAt = Date.now();
              await store.setRoom(latest);
              broadcastRoom(io, latest);
              void persistMatchCompletion(latest);
            }
          }, DISCONNECT_GRACE_MS)
        );
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`[parlor-ws] Authoritative Socket.IO server listening on http://localhost:${PORT}`);
});
