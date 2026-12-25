"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useAuthStore } from "@/stores/authStore";
import { broadcastSync, useRealtimeSync } from "@/hooks/useRealtimeSync";
import { LiveStatusPill } from "@/components/layout/LiveStatusPill";
import { Button, ButtonLink, EmptyState, SectionCountBar } from "@/components/design-system";

interface FriendItem {
  uid: string;
  username?: string;
  displayName?: string;
}

interface FriendRequestItem {
  id: string;
  fromUid: string;
  fromName?: string;
}

export default function FriendsPage() {
  const user = useAuthStore((s) => s.user);
  const getIdToken = useAuthStore((s) => s.getIdToken);

  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [requests, setRequests] = useState<FriendRequestItem[]>([]);
  const [usernameInput, setUsernameInput] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const token = await getIdToken();
    if (!token) return;
    const res = await fetch("/api/friends", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = await res.json();
    setFriends(data.friends || []);
    setRequests(data.requests || []);
  }, [getIdToken]);

  useEffect(() => {
    load();
  }, [load, user?.uid]);

  const feedStatus = useRealtimeSync(["friends", "notifications"], load, {
    enabled: Boolean(user),
    pollMs: 20_000,
  });

  async function sendAction(body: Record<string, unknown>, successText: string) {
    setStatusMsg(null);
    const token = await getIdToken();
    const res = await fetch("/api/friends", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) setStatusMsg(data.error || "Failed.");
    else {
      setStatusMsg(successText);
      setUsernameInput("");
      broadcastSync("friends");
      await load();
    }
  }

  return (
    <div className="editorial-container pt-10 sm:pt-14 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <div className="mb-2"><LiveStatusPill status={feedStatus} /></div>
          <h1 className="type-heading-xl">Friends</h1>
          <p className="type-caption text-[var(--fg-muted)] mt-1">Add players by username to invite them straight into rooms.</p>
        </div>
        {user && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!usernameInput.trim()) return;
              sendAction({ action: "request", targetUsername: usernameInput.trim() }, "Sent.");
            }}
            className="flex gap-2 w-full sm:w-auto"
          >
            <input
              type="text"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value.toLowerCase())}
              placeholder="Add username..."
              className="flex-1 sm:w-48 h-9 px-3 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line)] type-code"
            />
            <Button type="submit" variant="primary">Add</Button>
          </form>
        )}
      </div>

      {statusMsg && <p className="type-caption text-[var(--fg-muted)] mb-4">{statusMsg}</p>}

      {!user ? (
        <EmptyState
          title="Sign in required"
          description="Manage friends and invites with an account."
          action={<ButtonLink href="/auth" variant="primary">Sign in</ButtonLink>}
        />
      ) : (
        <div className="space-y-10">
          <div>
            <SectionCountBar count={requests.length} noun="REQUESTS" />
            {requests.length === 0 ? (
              <p className="type-caption text-[var(--fg-muted)] mt-3">None pending.</p>
            ) : (
              <div className="divide-y divide-[var(--line)] border-b border-[var(--line)]">
                {requests.map((r) => (
                  <div key={r.id} className="py-3 flex items-center justify-between gap-4">
                    <span className="type-title-sm">{r.fromName || r.fromUid}</span>
                    <div className="flex gap-2">
                      <Button variant="primary" onClick={() => sendAction({ action: "accept", requestId: r.id }, "Accepted.")}>Accept</Button>
                      <Button variant="secondary" onClick={() => sendAction({ action: "reject", requestId: r.id }, "Declined.")}>Decline</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <SectionCountBar count={friends.length} noun="FRIENDS" />
            {friends.length === 0 ? (
              <p className="type-caption text-[var(--fg-muted)] mt-3">No friends added yet.</p>
            ) : (
              <div className="divide-y divide-[var(--line)] border-b border-[var(--line)]">
                {friends.map((f) => (
                  <div key={f.uid} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="type-title-sm">{f.displayName || f.username}</p>
                      <p className="type-mono-xs text-[var(--fg-subtle)]">@{f.username || f.uid.slice(0, 8)}</p>
                    </div>
                    <div className="flex gap-2">
                      <ButtonLink href="/play" variant="small">Invite</ButtonLink>
                      <Button variant="small" onClick={() => sendAction({ action: "block", targetUid: f.uid }, "Blocked.")}>
                        Block
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
