"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Copy, Check, ArrowLeft, Flag, RotateCcw, Send, Users, Eye, Sparkles, RefreshCw } from "lucide-react";
import { connectAndIdentify, getSocket, type SerializedRoom } from "@/lib/socket/client";
import { useAuthStore } from "@/stores/authStore";
import { getGameMeta } from "@/games/registry";
import { getGameModule } from "@/games/all-engines";
import { BoardRenderer } from "@/components/games/BoardRenderer";
import { Button, CodeChip, EmptyState, cx } from "@/components/design-system";

const REACTIONS: Array<{ code: "gg" | "wp" | "gl" | "nice" | "thanks" | "oops"; label: string; title: string }> = [
  { code: "gl", label: "GL", title: "Good luck" },
  { code: "nice", label: "Nice", title: "Nice play" },
  { code: "wp", label: "WP", title: "Well played" },
  { code: "gg", label: "GG", title: "Good game" },
  { code: "thanks", label: "Thanks", title: "Thank you" },
  { code: "oops", label: "Oops", title: "Oops!" },
];

export function RoomClient({ roomCode }: { roomCode: string }) {
  const code = roomCode.toUpperCase();
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const guestLocalId = useAuthStore((s) => s.guestLocalId);
  const guestLocalName = useAuthStore((s) => s.guestLocalName);
  const getIdToken = useAuthStore((s) => s.getIdToken);

  const [room, setRoom] = useState<SerializedRoom | null>(null);
  const [myUid, setMyUid] = useState<string>("");
  const [role, setRole] = useState<"player" | "spectator">("player");
  const [connecting, setConnecting] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [chatText, setChatText] = useState("");
  const [copied, setCopied] = useState(false);
  const [reactionToast, setReactionToast] = useState<string | null>(null);
  const [sentCode, setSentCode] = useState<string | null>(null);
  const joinedRef = useRef(false);
  const noticeTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const sentTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((msg: string, ms = 3500) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, ms);
  }, []);

  const showReaction = useCallback((text: string, ms = 2600) => {
    setReactionToast(text);
    if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = window.setTimeout(() => {
      setReactionToast(null);
      reactionTimerRef.current = null;
    }, ms);
  }, []);

  useEffect(() => {
    let active = true;
    const socket = getSocket();

    const onState = (nextRoom: SerializedRoom) => {
      if (active) {
        setRoom(nextRoom);
        setWsConnected(true);
      }
    };
    const onError = (payload: { message: string }) => {
      if (active) showNotice(payload.message, 3500);
    };
    const onNotice = (payload: { message: string }) => {
      if (active) showNotice(payload.message, 4000);
    };
    const onChat = (msg: SerializedRoom["chat"][number]) => {
      if (active) {
        setRoom((prev) => (prev ? { ...prev, chat: [...prev.chat, msg] } : prev));
      }
    };
    const onReaction = (ev: { name: string; code: string }) => {
      if (active && ev?.code) {
        const label = REACTIONS.find((r) => r.code === ev.code)?.label || ev.code.toUpperCase();
        showReaction(`${ev.name || "Player"}: ${label}`, 2800);
      }
    };
    const onConnect = () => {
      if (active) setWsConnected(true);
    };
    const onDisconnect = () => {
      if (active) setWsConnected(false);
    };

    socket.on("room:state", onState);
    socket.on("room:error", onError);
    socket.on("room:notice", onNotice);
    socket.on("room:chat", onChat);
    socket.on("room:reaction", onReaction);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    async function connect(silent = false) {
      try {
        if (!silent) setConnecting(true);
        setError(null);
        const token = await getIdToken();
        const idRes = await connectAndIdentify({
          idToken: token,
          guestId: guestLocalId,
          guestName: profile?.displayName || user?.displayName || guestLocalName,
        });
        if (!idRes.ok || !idRes.identity) {
          throw new Error(idRes.error || "Failed to authenticate with realtime server.");
        }
        if (!active) return;
        setMyUid(idRes.identity.uid);

        socket.emit(
          "room:join",
          { roomCode: code },
          (res: { ok: boolean; error?: string; role?: "player" | "spectator" }) => {
            if (!active) return;
            setConnecting(false);
            if (!res?.ok) {
              if (!silent) setError(res?.error || "Could not join room.");
            } else {
              joinedRef.current = true;
              setWsConnected(true);
              setRole(res.role || "player");
            }
          }
        );
      } catch (err) {
        if (active) {
          setConnecting(false);
          if (!silent) {
            setError(
              err instanceof Error
                ? err.message
                : "Could not reach the multiplayer server on port 3001."
            );
          }
        }
      }
    }

    if (!joinedRef.current || !socket.connected) {
      connect(joinedRef.current);
    } else {
      setWsConnected(true);
    }

    const handleWake = () => {
      if (!active || document.visibilityState === "hidden") return;
      if (!socket.connected) {
        connect(joinedRef.current);
      }
    };
    window.addEventListener("focus", handleWake);
    window.addEventListener("online", handleWake);
    document.addEventListener("visibilitychange", handleWake);

    return () => {
      active = false;
      socket.off("room:state", onState);
      socket.off("room:error", onError);
      socket.off("room:notice", onNotice);
      socket.off("room:chat", onChat);
      socket.off("room:reaction", onReaction);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("focus", handleWake);
      window.removeEventListener("online", handleWake);
      document.removeEventListener("visibilitychange", handleWake);
    };
  }, [code, getIdToken, guestLocalId, guestLocalName, profile?.displayName, showNotice, showReaction, user?.displayName]);

  function handleCopyInvite() {
    const url = typeof window !== "undefined" ? `${window.location.origin}/rooms/${code}` : code;
    navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleMove(move: unknown) {
    if (!room) return;
    getSocket().emit("room:action", { sessionId: room.sessionId, roomCode: room.roomCode, seq: room.seq, move });
  }

  function handleSendReaction(reactionCode: (typeof REACTIONS)[number]["code"]) {
    if (!room) return;
    setSentCode(reactionCode);
    if (sentTimerRef.current !== null) window.clearTimeout(sentTimerRef.current);
    sentTimerRef.current = window.setTimeout(() => {
      setSentCode(null);
      sentTimerRef.current = null;
    }, 900);

    getSocket().emit(
      "room:reaction",
      { sessionId: room.sessionId, roomCode: room.roomCode, code: reactionCode },
      (res: { ok?: boolean; error?: string } | undefined) => {
        if (res && res.ok === false) {
          showNotice(res.error || "Could not send reaction — reconnecting...", 2500);
        }
      }
    );
  }

  function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!room || !chatText.trim()) return;
    const text = chatText.trim();
    setChatText("");
    getSocket().emit(
      "room:chat",
      { sessionId: room.sessionId, roomCode: room.roomCode, text },
      (res: { ok?: boolean; error?: string } | undefined) => {
        if (res && res.ok === false) {
          setChatText(text);
          showNotice(res.error || "Failed to send message.", 2500);
        }
      }
    );
  }

  if (connecting) {
    return (
      <div className="editorial-container py-20 text-center">
        <p className="type-mono-xs text-[var(--fg-subtle)]">ROOM {code}</p>
        <p className="type-body-serif text-[var(--fg-muted)] mt-2">Connecting to authoritative game server...</p>
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="editorial-container py-16 max-w-xl">
        <EmptyState
          title={`Room ${code} unavailable`}
          description={
            error ||
            "This room code was not found or the realtime Socket.IO server (npm run dev:server) is not currently running."
          }
          action={
            <div className="flex flex-wrap gap-3 justify-center">
              <Link href="/play" className="h-9 px-6 rounded-[10px] bg-[#141413] text-[#faf9f5] inline-flex items-center type-body">
                Back to Lobby
              </Link>
              <Link href="/games" className="h-9 px-6 rounded-[10px] bg-[var(--bg-strong)] text-[#30302e] border border-[var(--line)] inline-flex items-center type-body">
                Play AI / Local
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const meta = getGameMeta(room.gameId);
  const mod = getGameModule(room.gameId);
  const currentPlayerId = room.state && mod ? mod.getCurrentPlayerId(room.state) : null;
  const isParticipant = room.participants.some((p) => p.uid === myUid);
  const isHost = room.hostUid === myUid;
  const canAct = Boolean(
    room.status === "playing" &&
      isParticipant &&
      (currentPlayerId === myUid ||
        (room.gameId === "battleship" &&
          (room.state as { stage?: string; players?: Array<{ id: string; ready: boolean }> })?.stage === "placement" &&
          !(room.state as { players?: Array<{ id: string; ready: boolean }> })?.players?.find((p) => p.id === myUid)?.ready))
  );

  return (
    <div className="editorial-container pt-8 pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[var(--line)]">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/play" className="inline-flex items-center gap-1.5 type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)]">
            <ArrowLeft className="w-3.5 h-3.5" /> Rooms
          </Link>
          <span className="text-[var(--line-strong)]">/</span>
          <span className="type-title-sm">{meta?.name || room.gameId}</span>
          <CodeChip>{room.roomCode}</CodeChip>
          {role === "spectator" && (
            <span className="inline-flex items-center gap-1 type-mono-xs px-2 py-0.5 rounded-[4px] bg-[var(--bg-strong)] border border-[var(--line)]">
              <Eye className="w-3 h-3" /> SPECTATING
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 type-mono-xs text-[var(--fg-subtle)] mr-1">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: wsConnected ? "#4f7c58" : "#b94a3e" }}
              title={wsConnected ? "Live connection active" : "Reconnecting"}
            />
            {wsConnected ? "LIVE" : "OFFLINE"}
          </span>
          {!wsConnected && (
            <Button
              variant="small"
              onClick={() => getSocket().emit("room:join", { roomCode: room.roomCode })}
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reconnect
            </Button>
          )}
          <span className="inline-flex items-center gap-1 type-mono-xs text-[var(--fg-subtle)] mr-2">
            <Users className="w-3.5 h-3.5" /> {room.participants.length}/{room.maxPlayers}
            {room.spectatorCount > 0 ? ` · ${room.spectatorCount} WATCHING` : ""}
          </span>
          <Button variant="small" onClick={handleCopyInvite}>
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied link" : "Invite link"}
          </Button>
          {room.status === "playing" && isParticipant && (
            <Button
              variant="small"
              onClick={() =>
                getSocket().emit("room:resign", { sessionId: room.sessionId, roomCode: room.roomCode })
              }
            >
              <Flag className="w-3.5 h-3.5" /> Resign
            </Button>
          )}
        </div>
      </div>

      {/* Fixed-height status row prevents board jumps on incoming notices or reactions */}
      <div className="mt-3 h-9 flex items-center justify-between gap-2 overflow-hidden">
        {notice ? (
          <div className="rounded-[8px] bg-[var(--bg-strong)] border border-[var(--line)] px-3 py-1 type-caption truncate">
            {notice}
          </div>
        ) : (
          <span className="type-mono-xs text-[var(--fg-subtle)]">
            {room.status === "playing" ? (canAct ? "YOUR TURN TO MOVE" : "WAITING FOR OPPONENT TURN") : room.status.toUpperCase()}
          </span>
        )}
        {reactionToast && (
          <span className="inline-flex items-center gap-1.5 type-mono-xs px-3 py-1 rounded-full bg-[var(--fg-ink)] text-[var(--bg-canvas)] shrink-0 animate-fade-in">
            <Sparkles className="w-3 h-3" />
            {reactionToast}
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start board-lock">
        {/* Main Game Area */}
        <div className="lg:col-span-9">
          {room.status === "waiting" ? (
            <div className="rounded-[16px] bg-[var(--bg-card)] border border-[var(--line)] p-8 text-center space-y-6">
              <div>
                <p className="type-mono-xs text-[var(--fg-subtle)]">WAITING LOBBY</p>
                <h1 className="type-heading-lg mt-2">{meta?.name}</h1>
                <p className="type-body-serif text-[var(--fg-muted)] mt-2">
                  Share room code <CodeChip>{room.roomCode}</CodeChip> or the invite link to seat players.
                </p>
              </div>

              <div className="max-w-md mx-auto divide-y divide-[var(--line)] border-y border-[var(--line)]">
                {room.participants.map((p) => (
                  <div key={p.uid} className="py-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-[#141413]"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="type-title-sm">{p.name}</span>
                      {p.uid === room.hostUid && (
                        <span className="type-mono-xs text-[var(--fg-subtle)]">HOST</span>
                      )}
                    </div>
                    <span className="type-mono-xs text-[var(--fg-muted)]">
                      {p.connected ? "READY" : "OFFLINE"}
                    </span>
                  </div>
                ))}
              </div>

              {isHost ? (
                <Button
                  variant="primary"
                  disabled={room.participants.length < 2 && room.gameId !== "memory-match"}
                  onClick={() => getSocket().emit("room:start", { roomCode: room.roomCode })}
                >
                  Start Match
                </Button>
              ) : (
                <p className="type-caption text-[var(--fg-muted)]">Waiting for the host to start the match...</p>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {room.status === "finished" && (
                <div className="rounded-[16px] bg-[#141413] text-[#faf9f5] p-6 text-center">
                  <h2 className="type-heading-lg">
                    {room.isDraw
                      ? "Draw"
                      : room.winnerIds.includes(myUid)
                        ? "Victory!"
                        : "Match ended"}
                  </h2>
                  {room.endReason && (
                    <p className="type-body-serif text-[#b0aea5] mt-1">{room.endReason}</p>
                  )}
                  {isParticipant && (
                    <div className="mt-5 flex justify-center gap-3">
                      <Button
                        variant="light"
                        onClick={() => getSocket().emit("room:rematch", { roomCode: room.roomCode })}
                      >
                        <RotateCcw className="w-4 h-4" />
                        {room.pendingRematch.includes(myUid)
                          ? `Waiting (${room.pendingRematch.length}/${room.participants.length})`
                          : "Request Rematch"}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {room.state !== null && (
                <BoardRenderer
                  gameId={room.gameId}
                  state={room.state}
                  canAct={canAct}
                  viewerId={myUid}
                  mode="online"
                  onMove={handleMove}
                />
              )}
            </div>
          )}
        </div>

        {/* Right Chat & Players Column */}
        <div className="lg:col-span-3 space-y-4">
          <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4">
            <p className="type-mono-xs text-[var(--fg-subtle)] mb-2">PLAYERS</p>
            <div className="space-y-2">
              {room.participants.map((p) => (
                <div key={p.uid} className="flex items-center justify-between gap-2 type-caption">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.connected ? "#4f7c58" : "#b94a3e" }}
                    />
                    <span className={cx("truncate", currentPlayerId === p.uid && "font-semibold")}>
                      {p.name}
                    </span>
                  </div>
                  {currentPlayerId === p.uid && room.status === "playing" && (
                    <span className="type-mono-xs text-[var(--fg-ink)]">TURN</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 min-h-[22px]">
              <p className="type-mono-xs text-[var(--fg-subtle)]">REACTIONS</p>
              {reactionToast && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--fg-ink)] text-[var(--bg-canvas)] type-mono-xs max-w-[170px] truncate animate-fade-in">
                  <Sparkles className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{reactionToast}</span>
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {REACTIONS.map((r) => {
                const isSent = sentCode === r.code;
                return (
                  <button
                    key={r.code}
                    type="button"
                    title={r.title}
                    onClick={() => handleSendReaction(r.code)}
                    className={cx(
                      "h-9 sm:h-8 px-3 rounded-full border type-mono-xs cursor-pointer transition-all active:scale-95",
                      isSent
                        ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] border-[var(--fg-ink)]"
                        : "bg-[var(--bg-canvas)] border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--bg-strong)] text-[var(--fg-ink)]"
                    )}
                  >
                    {isSent ? `${r.label} ✓` : r.label}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[var(--line)]">
              <p className="type-mono-xs text-[var(--fg-subtle)] mb-2">TABLE CHAT</p>
              <div className="h-44 overflow-y-auto space-y-2 pr-1">
                {room.chat.length === 0 ? (
                  <p className="type-caption text-[var(--fg-muted)]">No messages yet.</p>
                ) : (
                  room.chat.map((m) => (
                    <div key={m.id} className="type-caption">
                      <span className="font-semibold">{m.name}: </span>
                      <span className="text-[var(--fg-muted)] break-words">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleSendChat} className="mt-3 flex gap-1.5">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Say hello..."
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line)] type-caption outline-none"
                />
                <Button type="submit" variant="icon" aria-label="Send message">
                  <Send className="w-3 h-3" />
                </Button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
