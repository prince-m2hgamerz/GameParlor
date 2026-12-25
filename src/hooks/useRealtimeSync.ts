"use client";

import { useEffect, useRef, useState } from "react";
import {
  getRealtimeFeedStatus,
  subscribeGlobalFeed,
  type RealtimeFeedStatus,
} from "@/lib/socket/client";

export type SyncTopic =
  | "profile"
  | "matches"
  | "tournaments"
  | "friends"
  | "notifications"
  | "rooms"
  | "leaderboards"
  | "global";

interface SyncMessage {
  topic: SyncTopic;
  timestamp: number;
}

const CHANNEL_NAME = "parlor-sync";

/** Broadcast an instant cross-tab sync event across the same browser. */
export function broadcastSync(topic: SyncTopic): void {
  if (typeof window === "undefined") return;
  try {
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      const msg: SyncMessage = { topic, timestamp: Date.now() };
      ch.postMessage(msg);
      ch.close();
    }
  } catch {
    // Non-fatal fallback
  }
}

/** Map server event names to topics so only relevant pages refresh on each push. */
function eventMatchesTopics(eventName: string | undefined, topics: SyncTopic[]): boolean {
  if (!eventName || topics.includes("global")) return true;
  const ev = eventName.toLowerCase();
  if (ev === "match_completed") {
    return (
      topics.includes("matches") ||
      topics.includes("leaderboards") ||
      topics.includes("tournaments") ||
      topics.includes("profile") ||
      topics.includes("notifications") ||
      topics.includes("rooms")
    );
  }
  if (ev === "room_changed") {
    return topics.includes("rooms") || topics.includes("global");
  }
  if (ev === "friend_changed") {
    return topics.includes("friends") || topics.includes("notifications");
  }
  // Tournament lifecycle pushes update tournaments, notifications, matches & leaderboards
  return (
    topics.includes("tournaments") ||
    topics.includes("notifications") ||
    topics.includes("matches") ||
    topics.includes("leaderboards")
  );
}

/**
 * Automatic, ad-blocker-safe real-time data synchronization hook.
 * Combines Cloudflare DO `tour:global` WebSocket pushes, cross-tab
 * `BroadcastChannel`, visibility/focus/online wakeups, and a gentle fallback poll.
 */
export function useRealtimeSync(
  topics: SyncTopic[],
  onRefresh: () => void,
  options?: { pollMs?: number; enabled?: boolean; wsFeed?: boolean }
): RealtimeFeedStatus {
  const { pollMs = 35_000, enabled = true, wsFeed = true } = options || {};
  const [status, setStatus] = useState<RealtimeFeedStatus>(() => getRealtimeFeedStatus());
  const refreshRef = useRef(onRefresh);
  const topicsKey = topics.slice().sort().join(",");
  const debounceRef = useRef<number | null>(null);

  refreshRef.current = onRefresh;

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const topicList = topicsKey.split(",").filter(Boolean) as SyncTopic[];

    const trigger = () => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(() => {
        debounceRef.current = null;
        if (document.visibilityState === "visible") {
          refreshRef.current();
        }
      }, 180);
    };

    // 1. Cross-tab BroadcastChannel for instant local updates
    let bc: BroadcastChannel | null = null;
    if ("BroadcastChannel" in window) {
      try {
        bc = new BroadcastChannel(CHANNEL_NAME);
        bc.onmessage = (e: MessageEvent<SyncMessage>) => {
          const t = e.data?.topic;
          if (!t || t === "global" || topicList.includes("global") || topicList.includes(t)) {
            trigger();
          }
        };
      } catch {
        bc = null;
      }
    }

    // 2. Live WebSocket global feed (zero-sleep Cloudflare DO / Socket.IO)
    const unsubFeed = wsFeed
      ? subscribeGlobalFeed(
          (payload) => {
            if (eventMatchesTopics(payload.event, topicList)) trigger();
          },
          (nextStatus) => setStatus(nextStatus)
        )
      : () => undefined;

    // 3. Visibility, focus & network recovery wakeups
    const onWake = () => {
      if (document.visibilityState === "visible") trigger();
    };
    window.addEventListener("focus", onWake);
    window.addEventListener("online", onWake);
    document.addEventListener("visibilitychange", onWake);

    // 4. Gentle fallback poll (only while tab is visible)
    const pollId =
      pollMs > 0
        ? window.setInterval(() => {
            if (document.visibilityState === "visible") refreshRef.current();
          }, pollMs)
        : null;

    return () => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
      bc?.close();
      unsubFeed();
      window.removeEventListener("focus", onWake);
      window.removeEventListener("online", onWake);
      document.removeEventListener("visibilitychange", onWake);
      if (pollId !== null) window.clearInterval(pollId);
    };
  }, [topicsKey, enabled, pollMs, wsFeed]);

  return status;
}

/** Lightweight hook returning only the live feed connectivity state. */
export function useRealtimeStatus(): RealtimeFeedStatus {
  const [status, setStatus] = useState<RealtimeFeedStatus>(() => getRealtimeFeedStatus());
  useEffect(() => {
    const unsub = subscribeGlobalFeed(() => undefined, setStatus);
    return unsub;
  }, []);
  return status;
}
