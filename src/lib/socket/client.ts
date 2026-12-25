"use client";

import { io, type Socket } from "socket.io-client";
import type { GameSlug } from "@/games/types";

export interface SerializedRoom {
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
  participants: Array<{
    uid: string;
    name: string;
    seat: number;
    color: string;
    ready: boolean;
    connected: boolean;
    isGuest: boolean;
  }>;
  spectatorCount: number;
  seq: number;
  state: unknown | null;
  chat: Array<{ id: string; uid: string; name: string; text: string; timestamp: number }>;
  pendingRematch: string[];
  winnerIds: string[];
  isDraw: boolean;
  endReason?: string;
  tournamentId?: string;
  tournamentMatchId?: string;
  startedAt: number | null;
  endedAt: number | null;
}

export interface RealtimeClient {
  readonly connected: boolean;
  connect: () => void;
  on: (event: string, cb: (...args: any[]) => void) => void;
  once: (event: string, cb: (...args: any[]) => void) => void;
  off: (event: string, cb?: (...args: any[]) => void) => void;
  emit: (event: string, payload?: unknown, ack?: (res: any) => void) => void;
}

const RAW_SOCKET_URL = (process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3001").replace(/\/$/, "");
const USE_CF_DO_WS =
  RAW_SOCKET_URL.startsWith("wss://") ||
  RAW_SOCKET_URL.includes("workers.dev") ||
  RAW_SOCKET_URL.includes("ws.m2hwebsolution.in");

/** Lightweight native WebSocket adapter matching Cloudflare Durable Objects Hibernation protocol. */
class CloudflareRealtimeAdapter implements RealtimeClient {
  private ws: WebSocket | null = null;
  private tourWs: WebSocket | null = null;
  private currentPath = "/ws/lobby";
  private activeRoomCode: string | null = null;
  private lastIdentityPayload: { idToken?: string; guestId?: string; guestName?: string } | null = null;
  private listeners = new Map<string, Set<(...args: any[]) => void>>();
  private acks = new Map<number, (res: any) => void>();
  private seq = 1;
  private openPromise: Promise<void> | null = null;
  private pingTimer: number | null = null;

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  private clearPing() {
    if (this.pingTimer !== null && typeof window !== "undefined") {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private wsBase(): string {
    return RAW_SOCKET_URL.replace(/^https:\/\//, "wss://").replace(/^http:\/\//, "ws://");
  }

  private dispatch(ev: string, data?: any) {
    const set = this.listeners.get(ev);
    if (!set) return;
    for (const cb of Array.from(set)) cb(data);
  }

  on(ev: string, cb: (...args: any[]) => void) {
    const set = this.listeners.get(ev) || new Set();
    set.add(cb);
    this.listeners.set(ev, set);
  }

  once(ev: string, cb: (...args: any[]) => void) {
    const wrap = (...args: any[]) => {
      this.off(ev, wrap);
      cb(...args);
    };
    this.on(ev, wrap);
  }

  off(ev: string, cb?: (...args: any[]) => void) {
    if (!cb) {
      this.listeners.delete(ev);
      return;
    }
    this.listeners.get(ev)?.delete(cb);
  }

  connect(targetPath = "/ws/lobby") {
    if (this.ws && this.currentPath === targetPath && this.ws.readyState <= WebSocket.OPEN) {
      return;
    }
    const prev = this.ws;
    this.clearPing();
    this.currentPath = targetPath;
    this.activeRoomCode = targetPath.startsWith("/ws/room/")
      ? targetPath.slice("/ws/room/".length).toUpperCase()
      : null;

    const sock = new WebSocket(`${this.wsBase()}${targetPath}`);
    this.ws = sock;

    if (prev && prev !== sock) {
      try { prev.close(); } catch { /* ignore */ }
    }

    this.openPromise = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Realtime server unreachable.")), 6000);
      sock.onopen = () => {
        clearTimeout(timer);
        if (this.ws !== sock) {
          resolve();
          return;
        }
        this.clearPing();
        if (typeof window !== "undefined") {
          this.pingTimer = window.setInterval(() => {
            if (this.ws === sock && sock.readyState === WebSocket.OPEN) {
              try { sock.send("ping"); } catch { /* ignore */ }
            }
          }, 30_000);
        }
        this.dispatch("connect");
        resolve();
      };
      sock.onerror = () => {
        clearTimeout(timer);
        if (this.ws === sock) {
          this.dispatch("connect_error", new Error("WebSocket connection error."));
        }
        reject(new Error("WebSocket connection error."));
      };
    });

    sock.onmessage = (e) => {
      if (this.ws !== sock) return;
      if (typeof e.data !== "string" || e.data === "pong") return;
      try {
        const msg = JSON.parse(e.data) as { ev: string; id?: number; data?: any };
        if (msg.ev === "__ack" && msg.id !== undefined) {
          const cb = this.acks.get(msg.id);
          if (cb) {
            this.acks.delete(msg.id);
            cb(msg.data);
          }
          return;
        }
        this.dispatch(msg.ev, msg.data);
      } catch {
        // ignore malformed frames
      }
    };

    sock.onclose = () => {
      if (this.ws !== sock) return;
      this.clearPing();
      this.dispatch("disconnect");
    };
  }

  private async ensurePath(targetPath: string): Promise<boolean> {
    const switched = !this.ws || this.currentPath !== targetPath || this.ws.readyState > WebSocket.OPEN;
    if (switched) {
      this.connect(targetPath);
    }
    if (this.openPromise) await this.openPromise;
    if (this.lastIdentityPayload && this.ws && this.ws.readyState === WebSocket.OPEN && switched) {
      await this.rawSend("auth:identify", this.lastIdentityPayload);
    }
    return switched;
  }

  private async ensureRoomConnected(roomCode?: string): Promise<void> {
    const targetCode = (roomCode || this.activeRoomCode || "").toUpperCase();
    if (!targetCode) return;
    const switched = await this.ensurePath(`/ws/room/${targetCode}`);
    if (switched) {
      await this.rawSend("room:join", { roomCode: targetCode }, true);
    }
  }

  private rawSend(ev: string, data?: unknown, wantAck = true): Promise<any> {
    const id = wantAck ? this.seq++ : undefined;
    return new Promise((resolve) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        resolve({ ok: false, error: "Not connected" });
        return;
      }
      if (id !== undefined) {
        const timeout = setTimeout(() => {
          this.acks.delete(id);
          resolve({ ok: false, error: "Request timed out." });
        }, 8000);
        this.acks.set(id, (res) => {
          clearTimeout(timeout);
          resolve(res);
        });
      }
      this.ws.send(JSON.stringify(id !== undefined ? { ev, id, data } : { ev, data }));
      if (!wantAck) resolve(undefined);
    });
  }

  emit(ev: string, payload?: unknown, ack?: (res: any) => void) {
    if (ev === "tournament:watch") {
      const tId = (payload as { tournamentId?: string })?.tournamentId;
      if (!tId) return;
      if (this.tourWs) {
        try { this.tourWs.close(); } catch { /* ignore */ }
      }
      const tws = new WebSocket(`${this.wsBase()}/ws/tournament/${tId}`);
      this.tourWs = tws;
      tws.onmessage = (e) => {
        if (typeof e.data !== "string" || e.data === "pong") return;
        try {
          const msg = JSON.parse(e.data) as { ev: string; data?: any };
          this.dispatch(msg.ev, msg.data);
        } catch { /* ignore */ }
      };
      return;
    }

    if (ev === "tournament:unwatch") {
      if (this.tourWs) {
        try { this.tourWs.close(); } catch { /* ignore */ }
        this.tourWs = null;
      }
      return;
    }

    if (ev === "auth:identify") {
      this.lastIdentityPayload = (payload as { idToken?: string; guestId?: string; guestName?: string }) || null;
      this.rawSend(ev, payload, true).then((res) => ack?.(res));
      return;
    }

    if (ev === "room:join") {
      const code = String((payload as { roomCode?: string })?.roomCode || "").toUpperCase();
      this.ensurePath(`/ws/room/${code}`)
        .then(() => this.rawSend(ev, payload, true))
        .then((res) => ack?.(res))
        .catch((err) => ack?.({ ok: false, error: err instanceof Error ? err.message : "Could not connect." }));
      return;
    }

    if (ev === "room:create" || ev === "queue:join" || ev === "queue:leave") {
      this.ensurePath("/ws/lobby")
        .then(() => this.rawSend(ev, payload, Boolean(ack)))
        .then((res) => ack?.(res))
        .catch((err) => ack?.({ ok: false, error: err instanceof Error ? err.message : "Could not connect." }));
      return;
    }

    if (
      ev === "room:reaction" ||
      ev === "room:chat" ||
      ev === "room:action" ||
      ev === "room:start" ||
      ev === "room:resign" ||
      ev === "room:rematch"
    ) {
      const roomCode = (payload as { roomCode?: string })?.roomCode;
      this.ensureRoomConnected(roomCode)
        .then(() => this.rawSend(ev, payload, Boolean(ack)))
        .then((res) => ack?.(res))
        .catch((err) => ack?.({ ok: false, error: err instanceof Error ? err.message : "Connection lost." }));
      return;
    }

    this.rawSend(ev, payload, Boolean(ack)).then((res) => ack?.(res));
  }
}

let socketInstance: Socket | CloudflareRealtimeAdapter | null = null;

export type RealtimeFeedStatus = "live" | "connecting" | "offline";

type GlobalFeedPayload = { tournamentId?: string; event?: string; timestamp?: number };
const feedListeners = new Set<(payload: GlobalFeedPayload) => void>();
const feedStatusListeners = new Set<(status: RealtimeFeedStatus) => void>();
let feedStatus: RealtimeFeedStatus = "offline";
let feedWs: WebSocket | null = null;
let feedReconnectTimer: number | null = null;
let feedPingTimer: number | null = null;
let feedAttempts = 0;
let feedClosing = false;
let feedIoHandler: ((payload: GlobalFeedPayload) => void) | null = null;
let feedIoConnectHandler: (() => void) | null = null;
let feedIoDisconnectHandler: (() => void) | null = null;
let feedOnlineHandler: (() => void) | null = null;

function setFeedStatus(next: RealtimeFeedStatus) {
  if (feedStatus === next) return;
  feedStatus = next;
  for (const cb of Array.from(feedStatusListeners)) cb(next);
}

function clearFeedTimers() {
  if (feedReconnectTimer !== null) {
    window.clearTimeout(feedReconnectTimer);
    feedReconnectTimer = null;
  }
  if (feedPingTimer !== null) {
    window.clearInterval(feedPingTimer);
    feedPingTimer = null;
  }
}

function openGlobalCfFeed() {
  if (typeof window === "undefined" || feedListeners.size === 0) return;
  if (feedWs && feedWs.readyState <= WebSocket.OPEN) return;

  feedClosing = false;
  clearFeedTimers();
  setFeedStatus("connecting");
  const base = RAW_SOCKET_URL.replace(/^https:\/\//, "wss://").replace(/^http:\/\//, "ws://");
  const ws = new WebSocket(`${base}/ws/tournament/global`);
  feedWs = ws;

  ws.onopen = () => {
    feedAttempts = 0;
    setFeedStatus("live");
    feedPingTimer = window.setInterval(() => {
      if (document.visibilityState === "visible" && ws.readyState === WebSocket.OPEN) {
        try { ws.send("ping"); } catch { /* ignore */ }
      }
    }, 45_000);
  };

  ws.onmessage = (e) => {
    if (typeof e.data !== "string" || e.data === "pong") return;
    try {
      const msg = JSON.parse(e.data) as { ev?: string; data?: GlobalFeedPayload };
      if (msg.ev === "tournament:changed") {
        const payload = msg.data || {};
        for (const cb of Array.from(feedListeners)) cb(payload);
      }
    } catch {
      // ignore malformed frames
    }
  };

  ws.onerror = () => {
    // onclose will handle backoff reconnect
  };

  ws.onclose = () => {
    if (feedPingTimer !== null) {
      window.clearInterval(feedPingTimer);
      feedPingTimer = null;
    }
    feedWs = null;
    if (feedClosing || feedListeners.size === 0) {
      setFeedStatus("offline");
      return;
    }
    setFeedStatus("connecting");
    const delay = Math.min(12_000, 1500 * Math.pow(1.6, feedAttempts)) + Math.floor(Math.random() * 450);
    feedAttempts += 1;
    feedReconnectTimer = window.setTimeout(openGlobalCfFeed, delay);
  };
}

export function getRealtimeFeedStatus(): RealtimeFeedStatus {
  return feedStatus;
}

/**
 * Subscribe to the shared zero-sleep global event feed (Cloudflare DO `tour:global`
 * or Socket.IO `tour:global`) without interfering with any active game room socket.
 */
export function subscribeGlobalFeed(
  onChange: (payload: GlobalFeedPayload) => void,
  onStatus?: (status: RealtimeFeedStatus) => void
): () => void {
  if (typeof window === "undefined") return () => undefined;

  feedListeners.add(onChange);
  if (onStatus) {
    feedStatusListeners.add(onStatus);
    onStatus(feedStatus);
  }

  if (USE_CF_DO_WS) {
    if (!feedOnlineHandler) {
      feedOnlineHandler = () => {
        if (feedListeners.size > 0 && (!feedWs || feedWs.readyState > WebSocket.OPEN)) {
          feedAttempts = 0;
          openGlobalCfFeed();
        }
      };
      window.addEventListener("online", feedOnlineHandler);
    }
    openGlobalCfFeed();
  } else {
    const sock = getSocket();
    if (!feedIoHandler) {
      feedIoHandler = (payload: GlobalFeedPayload) => {
        for (const cb of Array.from(feedListeners)) cb(payload);
      };
      feedIoConnectHandler = () => {
        setFeedStatus("live");
        sock.emit("tournament:watch", { tournamentId: "global" });
      };
      feedIoDisconnectHandler = () => setFeedStatus("connecting");
      sock.on("tournament:changed", feedIoHandler);
      sock.on("connect", feedIoConnectHandler);
      sock.on("disconnect", feedIoDisconnectHandler);
      if (sock.connected) {
        setFeedStatus("live");
        sock.emit("tournament:watch", { tournamentId: "global" });
      } else {
        setFeedStatus("connecting");
        sock.connect();
      }
    }
  }

  return () => {
    feedListeners.delete(onChange);
    if (onStatus) feedStatusListeners.delete(onStatus);
    if (feedListeners.size === 0) {
      feedClosing = true;
      clearFeedTimers();
      if (USE_CF_DO_WS) {
        if (feedWs) {
          try { feedWs.close(); } catch { /* ignore */ }
          feedWs = null;
        }
        if (feedOnlineHandler) {
          window.removeEventListener("online", feedOnlineHandler);
          feedOnlineHandler = null;
        }
      } else if (socketInstance && feedIoHandler) {
        const sock = getSocket();
        sock.off("tournament:changed", feedIoHandler);
        if (feedIoConnectHandler) sock.off("connect", feedIoConnectHandler);
        if (feedIoDisconnectHandler) sock.off("disconnect", feedIoDisconnectHandler);
        sock.emit("tournament:unwatch", { tournamentId: "global" });
        feedIoHandler = null;
        feedIoConnectHandler = null;
        feedIoDisconnectHandler = null;
      }
      setFeedStatus("offline");
    }
  };
}

export function getSocket(): RealtimeClient {
  if (!socketInstance) {
    if (USE_CF_DO_WS) {
      socketInstance = new CloudflareRealtimeAdapter();
    } else {
      socketInstance = io(RAW_SOCKET_URL, {
        autoConnect: false,
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        transports: ["websocket", "polling"],
      });
    }
  }
  return socketInstance as unknown as RealtimeClient;
}

export async function connectAndIdentify(params: {
  idToken: string | null;
  guestId: string;
  guestName: string;
}): Promise<{ ok: boolean; identity?: { uid: string; name: string; isGuest: boolean }; error?: string }> {
  const socket = getSocket();
  if (!socket.connected) {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Realtime server unreachable.")), 6000);
      socket.once("connect", () => {
        clearTimeout(timer);
        resolve();
      });
      socket.once("connect_error", (err: Error) => {
        clearTimeout(timer);
        reject(err);
      });
      socket.connect();
    });
  }

  return new Promise((resolve) => {
    socket.emit(
      "auth:identify",
      {
        idToken: params.idToken || undefined,
        guestId: params.guestId,
        guestName: params.guestName,
      },
      (res: { ok: boolean; identity?: { uid: string; name: string; isGuest: boolean }; error?: string }) => {
        resolve(res ?? { ok: false, error: "No response from realtime server." });
      }
    );
  });
}
