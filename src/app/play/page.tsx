"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, RefreshCw } from "lucide-react";
import { MULTIPLAYER_GAMES } from "@/games/registry";
import type { GameSlug } from "@/games/types";
import { connectAndIdentify, getSocket } from "@/lib/socket/client";
import { useAuthStore } from "@/stores/authStore";
import { GameArtwork } from "@/components/artwork/GameArtwork";
import { LiveStatusPill } from "@/components/layout/LiveStatusPill";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import {
  Button,
  CodeChip,
  EmptyState,
  SectionCountBar,
  cx,
} from "@/components/design-system";

interface PublicRoomSummary {
  roomCode: string;
  gameId: GameSlug;
  status: string;
  players: number;
  maxPlayers: number;
  rated: boolean;
}

function PlayHubContent() {
  const router = useRouter();
  const params = useSearchParams();
  const initialGame = (params.get("game") as GameSlug) || "chess";
  const initialTab = params.get("tab") === "matchmaking" ? "matchmaking" : "private";

  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const guestLocalId = useAuthStore((s) => s.guestLocalId);
  const guestLocalName = useAuthStore((s) => s.guestLocalName);
  const setGuestName = useAuthStore((s) => s.setGuestName);
  const getIdToken = useAuthStore((s) => s.getIdToken);

  const [tab, setTab] = useState<"private" | "matchmaking">(initialTab);
  const [selectedGame, setSelectedGame] = useState<GameSlug>(initialGame);
  const [maxPlayers, setMaxPlayers] = useState(2);
  const [isPrivate, setIsPrivate] = useState(true);
  const [rated, setRated] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [queuing, setQueuing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [onlineCount, setOnlineCount] = useState(0);

  const activeGameMeta = MULTIPLAYER_GAMES.find((g) => g.slug === selectedGame) || MULTIPLAYER_GAMES[0];

  const loadLobby = useCallback(async () => {
    const socketUrl = (process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3001").replace(/\/$/, "");
    try {
      const [hRes, rRes] = await Promise.all([
        fetch(`${socketUrl}/health`, { cache: "no-store" }),
        fetch(`${socketUrl}/rooms`, { cache: "no-store" }),
      ]);
      if (hRes.ok) {
        const hd = await hRes.json();
        setServerOnline(Boolean(hd.ok));
        setOnlineCount(hd.onlinePlayers || 0);
      } else {
        setServerOnline(false);
      }
      if (rRes.ok) {
        const rd = await rRes.json();
        setPublicRooms(rd.rooms || []);
      }
    } catch {
      setServerOnline(false);
      setPublicRooms([]);
    }
  }, []);

  useEffect(() => {
    loadLobby();
  }, [loadLobby]);

  const feedStatus = useRealtimeSync(["rooms", "matches"], loadLobby, { pollMs: 10_000 });

  async function ensureConnected() {
    const token = await getIdToken();
    const res = await connectAndIdentify({
      idToken: token,
      guestId: guestLocalId,
      guestName: profile?.displayName || user?.displayName || guestLocalName,
    });
    if (!res.ok) throw new Error(res.error || "Could not connect.");
  }

  async function handleCreateRoom() {
    setStatusMsg(null);
    try {
      await ensureConnected();
      getSocket().emit(
        "room:create",
        {
          gameId: selectedGame,
          maxPlayers: activeGameMeta.playerCounts.includes(maxPlayers) ? maxPlayers : activeGameMeta.playerCounts[0],
          isPrivate,
          rated: rated && Boolean(user && !user.isAnonymous),
          variantConfig: {},
        },
        (res: { ok: boolean; roomCode?: string; error?: string }) => {
          if (res?.ok && res.roomCode) router.push(`/rooms/${res.roomCode}`);
          else setStatusMsg(res?.error || "Failed to create room.");
        }
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Realtime server offline.");
    }
  }

  async function handleQueueToggle() {
    setStatusMsg(null);
    const socket = getSocket();
    if (queuing) {
      socket.emit("queue:leave");
      setQueuing(false);
      return;
    }
    try {
      await ensureConnected();
      socket.once("queue:matched", (payload: { roomCode: string }) => {
        setQueuing(false);
        router.push(`/rooms/${payload.roomCode}`);
      });
      socket.emit(
        "queue:join",
        {
          gameId: selectedGame,
          maxPlayers: Math.max(2, activeGameMeta.playerCounts.includes(maxPlayers) ? maxPlayers : 2),
          rated: rated && Boolean(user && !user.isAnonymous),
        },
        (res: { ok: boolean; error?: string }) => {
          if (res?.ok) setQueuing(true);
          else setStatusMsg(res?.error || "Queue failed.");
        }
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Server unreachable.");
    }
  }

  function handleJoinCode(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (cleaned.length >= 4) router.push(`/rooms/${cleaned}`);
  }

  return (
    <div className="editorial-container pt-10 sm:pt-14 pb-16">
      {/* Header + Status + Join Code */}
      <div className="flex flex-wrap items-end justify-between gap-6 mb-8">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 type-mono-xs text-[var(--fg-subtle)] mb-2">
            <LiveStatusPill status={feedStatus} />
            <span>{serverOnline ? `ONLINE · ${onlineCount}` : serverOnline === false ? "SERVER OFFLINE" : "CHECKING"}</span>
            <button type="button" onClick={loadLobby} aria-label="Refresh rooms" title="Refresh lobby" className="inline-flex items-center gap-1 hover:text-[var(--fg-ink)] cursor-pointer p-1">
              <RefreshCw className="w-3 h-3" />
            </button>
          </div>
          <h1 className="type-heading-xl">Rooms</h1>
          <p className="type-caption text-[var(--fg-muted)] mt-1">Create a private room code, join a friend, or matchmake online.</p>
        </div>

        <form onSubmit={handleJoinCode} className="flex gap-2 w-full sm:w-auto">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 8))}
            placeholder="ROOM CODE"
            className="flex-1 sm:w-40 h-9 px-3 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line)] type-code uppercase outline-none"
          />
          <Button type="submit" variant="primary">Join</Button>
        </form>
      </div>

      {/* Visual Game Picker Grid */}
      <div role="group" aria-label="Select game for multiplayer room" className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5 mb-8">
        {MULTIPLAYER_GAMES.map((g) => {
          const active = g.slug === selectedGame;
          return (
            <button
              key={g.slug}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setSelectedGame(g.slug);
                if (!g.playerCounts.includes(maxPlayers)) {
                  setMaxPlayers(g.playerCounts[g.playerCounts.length - 1] > 2 ? 2 : g.playerCounts[0]);
                }
              }}
              className={cx(
                "rounded-[10px] border p-1.5 text-center cursor-pointer transition-all active:scale-[0.98]",
                active
                  ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] border-[var(--fg-ink)]"
                  : "bg-[var(--bg-card)] border-[var(--line)] hover:border-[var(--line-strong)]"
              )}
            >
              <GameArtwork slug={g.slug} aspect="square" className="border-0" />
              <span className="type-micro block mt-1.5 truncate">{g.shortName}</span>
            </button>
          );
        })}
      </div>

      {/* Compact Room Launch Bar */}
      <div className="rounded-[14px] bg-[var(--bg-card)] border border-[var(--line)] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Room mode" className="flex gap-2">
            {(
              [
                ["private", "Room"],
                ["matchmaking", "Matchmake"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
                className={cx(
                  "h-9 px-3.5 rounded-full type-caption cursor-pointer border transition-colors",
                  tab === id
                    ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] border-[var(--fg-ink)]"
                    : "bg-[var(--bg-canvas)] border-[var(--line)] hover:border-[var(--line-strong)]"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {activeGameMeta.playerCounts.length > 1 && (
            <div role="group" aria-label="Players count" className="flex gap-2">
              {activeGameMeta.playerCounts.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={maxPlayers === c}
                  onClick={() => setMaxPlayers(c)}
                  className={cx(
                    "h-9 px-3 rounded-full type-mono-xs cursor-pointer border transition-colors",
                    maxPlayers === c
                      ? "bg-[var(--bg-strong)] border-[var(--fg-ink)] text-[var(--fg-ink)] font-semibold"
                      : "bg-[var(--bg-canvas)] border-[var(--line)] hover:border-[var(--line-strong)]"
                  )}
                >
                  {c}P
                </button>
              ))}
            </div>
          )}

          {tab === "private" && (
            <label className="inline-flex items-center gap-1.5 type-caption cursor-pointer">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
                className="accent-[#141413]"
              />
              Private
            </label>
          )}

          {user && !user.isAnonymous && maxPlayers === 2 && (
            <label className="inline-flex items-center gap-1.5 type-caption cursor-pointer">
              <input
                type="checkbox"
                checked={rated}
                onChange={(e) => setRated(e.target.checked)}
                className="accent-[#141413]"
              />
              Rated
            </label>
          )}

          {!user && (
            <input
              type="text"
              value={guestLocalName}
              onChange={(e) => setGuestName(e.target.value)}
              aria-label="Guest nickname"
              className="w-32 h-7 px-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line)] type-caption"
            />
          )}
        </div>

        {tab === "private" ? (
          <Button variant="primary" onClick={handleCreateRoom}>
            Create {activeGameMeta.shortName} room <ArrowRight className="w-4 h-4" />
          </Button>
        ) : (
          <Button variant={queuing ? "secondary" : "primary"} onClick={handleQueueToggle}>
            {queuing ? "Searching... Cancel" : `Find ${activeGameMeta.shortName} match`}
          </Button>
        )}
      </div>

      {statusMsg && (
        <div className="mt-4 rounded-[10px] bg-[#f3dcd9] border border-[#b94a3e] px-4 py-2 type-caption text-[#6e241b]">
          {statusMsg}
        </div>
      )}

      {/* Open Public Rooms */}
      <section className="mt-12">
        <SectionCountBar count={publicRooms.length} noun="OPEN ROOMS" />
        {publicRooms.length === 0 ? (
          <div className="mt-6">
            <EmptyState title="No public rooms open" description="Create one above or enter matchmaking." />
          </div>
        ) : (
          <div className="divide-y divide-[var(--line)] border-b border-[var(--line)]">
            {publicRooms.map((r) => (
              <div key={r.roomCode} className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <CodeChip>{r.roomCode}</CodeChip>
                  <span className="type-title-sm">
                    {MULTIPLAYER_GAMES.find((g) => g.slug === r.gameId)?.shortName || r.gameId}
                  </span>
                  <span className="type-mono-xs text-[var(--fg-subtle)]">
                    {r.players}/{r.maxPlayers}
                  </span>
                </div>
                <Button variant="small" onClick={() => router.push(`/rooms/${r.roomCode}`)}>
                  {r.players >= r.maxPlayers ? "Watch" : "Join"} <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function PlayHubPage() {
  return (
    <Suspense fallback={<div className="editorial-container py-20 type-caption text-[var(--fg-muted)]">Loading...</div>}>
      <PlayHubContent />
    </Suspense>
  );
}
