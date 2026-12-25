"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  Ban,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Megaphone,
  RefreshCw,
  Swords,
  Trophy,
  X,
} from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { broadcastSync, useRealtimeSync } from "@/hooks/useRealtimeSync";
import type { NotificationItem } from "@/lib/tournaments/types";
import { cx } from "@/components/design-system";

function formatRelativeTime(ts?: number): string {
  if (!ts) return "";
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function getNotificationIcon(type: NotificationItem["type"]) {
  switch (type) {
    case "match_assigned":
      return { Icon: Swords, tint: "bg-[var(--bg-strong)] text-[var(--fg-ink)]" };
    case "check_in":
    case "starting_soon":
      return { Icon: Clock, tint: "bg-[var(--bg-strong)] text-[var(--fg-ink)]" };
    case "match_result":
      return { Icon: CheckCircle2, tint: "bg-[#4f7c58]/15 text-[#3b6143] dark:text-[#7db387]" };
    case "round_advanced":
    case "completed":
      return { Icon: Trophy, tint: "bg-[#b07d2b]/15 text-[#8a5d17] dark:text-[#e3b568]" };
    case "registration":
      return { Icon: Award, tint: "bg-[var(--bg-strong)] text-[var(--fg-ink)]" };
    case "announcement":
      return { Icon: Megaphone, tint: "bg-[var(--bg-strong)] text-[var(--fg-ink)]" };
    case "dispute":
      return { Icon: AlertTriangle, tint: "bg-[#b94a3e]/15 text-[#b94a3e]" };
    case "cancelled":
      return { Icon: Ban, tint: "bg-[#b94a3e]/15 text-[#b94a3e]" };
    default:
      return { Icon: Bell, tint: "bg-[var(--bg-strong)] text-[var(--fg-ink)]" };
  }
}

export function NotificationsBell() {
  const user = useAuthStore((s) => s.user);
  const getIdToken = useAuthStore((s) => s.getIdToken);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async (showSpinner = false) => {
    if (!user || user.isAnonymous) return;
    if (showSpinner) setLoading(true);
    setFetchError(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch("/api/notifications", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Could not refresh alerts.");
      const data = await res.json();
      setItems(data.notifications || []);
      setUnread(data.unreadCount || 0);
    } catch {
      if (showSpinner) setFetchError("Unable to load notifications right now.");
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [getIdToken, user]);

  useEffect(() => {
    if (!user || user.isAnonymous) return;
    load(false);
  }, [load, user]);

  useRealtimeSync(["notifications"], () => {
    load(false);
  }, { pollMs: open ? 15_000 : 30_000, enabled: Boolean(user && !user.isAnonymous) });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function markAll() {
    if (markingAll || unread === 0) return;
    setMarkingAll(true);
    const prevItems = items;
    const prevUnread = unread;
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnread(0);
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ markAll: true }),
      });
      if (!res.ok) throw new Error("Failed");
      broadcastSync("notifications");
    } catch {
      setItems(prevItems);
      setUnread(prevUnread);
    } finally {
      setMarkingAll(false);
    }
  }

  async function markOne(id: string) {
    const target = items.find((n) => n.id === id);
    if (!target || target.read) return;
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnread((prev) => Math.max(0, prev - 1));
    try {
      const token = await getIdToken();
      if (!token) return;
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id }),
      });
      broadcastSync("notifications");
    } catch {
      load(false);
    }
  }

  const visibleItems = useMemo(
    () => (filter === "unread" ? items.filter((n) => !n.read) : items),
    [filter, items]
  );

  if (!user || user.isAnonymous) return null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) load(items.length === 0);
        }}
        aria-label={unread > 0 ? `Notifications (${unread} unread)` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Tournament & match alerts"
        className={cx(
          "relative h-9 w-9 rounded-[10px] border flex items-center justify-center cursor-pointer transition-colors",
          open
            ? "bg-[var(--bg-strong)] border-[var(--line-strong)]"
            : "bg-[var(--bg-card)] border-[var(--line)] hover:border-[var(--line-strong)]"
        )}
      >
        <Bell className="w-4 h-4 text-[var(--fg-ink)]" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#b94a3e] text-[#faf9f5] text-[10px] font-mono font-medium leading-none flex items-center justify-center ring-2 ring-[var(--bg-canvas)]">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-[#141413]/30 z-40 sm:hidden animate-fade-in"
          />

          <div
            role="dialog"
            aria-label="Notifications"
            className="fixed inset-x-3 top-[74px] max-h-[calc(100dvh-96px)] sm:inset-auto sm:absolute sm:right-0 sm:top-auto sm:mt-2 sm:w-[380px] sm:max-h-[min(78vh,540px)] flex flex-col rounded-[14px] bg-[var(--bg-canvas)] border border-[var(--line)] shadow-[0_14px_38px_rgba(20,20,19,0.14)] z-50 overflow-hidden animate-modal-in"
          >
            {/* Header */}
            <div className="px-4 py-3 bg-[var(--bg-card)] border-b border-[var(--line)] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="type-title-sm text-[var(--fg-ink)]">Notifications</span>
                {unread > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#b94a3e] text-[#faf9f5] type-mono-xs leading-none">
                    {unread} NEW
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => load(true)}
                  disabled={loading}
                  aria-label="Refresh notifications"
                  title="Refresh"
                  className="h-8 w-8 rounded-[8px] hover:bg-[var(--bg-strong)] flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg-ink)] cursor-pointer transition-colors"
                >
                  <RefreshCw className={cx("w-3.5 h-3.5", loading && "animate-spin")} />
                </button>
                {unread > 0 && (
                  <button
                    type="button"
                    onClick={markAll}
                    disabled={markingAll}
                    className="h-8 px-2.5 rounded-[8px] hover:bg-[var(--bg-strong)] inline-flex items-center gap-1 type-micro font-medium text-[var(--fg-muted)] hover:text-[var(--fg-ink)] cursor-pointer transition-colors"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span className="hidden xs:inline sm:inline">Mark all read</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close notifications"
                  className="h-8 w-8 rounded-[8px] hover:bg-[var(--bg-strong)] flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg-ink)] cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Filter tabs */}
            <div className="px-4 py-2 border-b border-[var(--line)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2 shrink-0">
              <div className="inline-flex p-0.5 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className={cx(
                    "px-2.5 py-1 rounded-[6px] type-micro font-medium transition-colors cursor-pointer",
                    filter === "all"
                      ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
                  )}
                >
                  All ({items.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter("unread")}
                  className={cx(
                    "px-2.5 py-1 rounded-[6px] type-micro font-medium transition-colors cursor-pointer",
                    filter === "unread"
                      ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
                  )}
                >
                  Unread ({unread})
                </button>
              </div>

              <span className="type-mono-xs text-[var(--fg-subtle)]">LIVE SYNC</span>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--line)] overscroll-contain">
              {loading && items.length === 0 ? (
                <div className="p-4 space-y-3">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="flex gap-3 animate-pulse">
                      <div className="w-8 h-8 rounded-[8px] bg-[var(--bg-strong)] shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-2/3 rounded bg-[var(--bg-strong)]" />
                        <div className="h-3 w-full rounded bg-[var(--bg-card)]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : fetchError ? (
                <div className="p-6 text-center space-y-3">
                  <p className="type-caption text-[var(--fg-muted)]">{fetchError}</p>
                  <button
                    type="button"
                    onClick={() => load(true)}
                    className="h-8 px-4 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line)] type-caption font-medium cursor-pointer hover:bg-[var(--bg-strong)]"
                  >
                    Try again
                  </button>
                </div>
              ) : visibleItems.length === 0 ? (
                <div className="px-6 py-10 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-[var(--bg-card)] border border-[var(--line)] mx-auto flex items-center justify-center">
                    <Bell className="w-4 h-4 text-[var(--fg-subtle)]" />
                  </div>
                  <p className="type-caption-strong text-[var(--fg-ink)]">
                    {filter === "unread" ? "All caught up" : "No notifications yet"}
                  </p>
                  <p className="type-micro text-[var(--fg-muted)]">
                    {filter === "unread"
                      ? "Every alert has been reviewed."
                      : "Match pairings, tournament starts, and results appear here."}
                  </p>
                  {filter === "all" && (
                    <div className="pt-2">
                      <Link
                        href="/tournaments"
                        onClick={() => setOpen(false)}
                        className="inline-flex h-8 px-3.5 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line)] hover:border-[var(--line-strong)] items-center type-caption font-medium"
                      >
                        Explore tournaments
                      </Link>
                    </div>
                  )}
                </div>
              ) : (
                visibleItems.map((n) => {
                  const { Icon, tint } = getNotificationIcon(n.type);
                  return (
                    <div
                      key={n.id}
                      className={cx(
                        "group relative flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--bg-card)]",
                        !n.read && "bg-[var(--bg-card)]/75"
                      )}
                    >
                      <div className={cx("w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 mt-0.5", tint)}>
                        <Icon className="w-4 h-4" />
                      </div>

                      <Link
                        href={n.href || "/tournaments/my"}
                        onClick={() => {
                          if (!n.read) markOne(n.id);
                          setOpen(false);
                        }}
                        className="flex-1 min-w-0"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={cx(
                              "type-caption leading-snug break-words",
                              !n.read ? "font-semibold text-[var(--fg-ink)]" : "font-medium text-[var(--fg-ink)]"
                            )}
                          >
                            {n.title}
                          </span>
                          <span className="type-mono-xs text-[var(--fg-subtle)] shrink-0 mt-0.5">
                            {formatRelativeTime(n.createdAt)}
                          </span>
                        </div>
                        <p className="type-micro text-[var(--fg-muted)] mt-1 line-clamp-2 break-words">
                          {n.body}
                        </p>
                      </Link>

                      {!n.read && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            markOne(n.id);
                          }}
                          aria-label="Mark notification as read"
                          title="Mark read"
                          className="h-7 w-7 rounded-[6px] shrink-0 flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--fg-ink)] hover:bg-[var(--bg-strong)] cursor-pointer transition-colors"
                        >
                          <span className="w-2 h-2 rounded-full bg-[#b94a3e] group-hover:hidden" />
                          <Check className="w-3.5 h-3.5 hidden group-hover:block" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-2.5 bg-[var(--bg-card)] border-t border-[var(--line)] flex items-center justify-between shrink-0">
              <Link
                href="/tournaments/my"
                onClick={() => setOpen(false)}
                className="type-micro font-medium text-[var(--fg-ink)] hover:underline"
              >
                Open match center →
              </Link>
              <Link
                href="/settings"
                onClick={() => setOpen(false)}
                className="type-micro text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
              >
                Alert settings
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
