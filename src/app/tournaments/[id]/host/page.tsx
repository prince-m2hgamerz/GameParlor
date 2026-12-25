"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Copy, Megaphone, Play, Plus, RefreshCw, ShieldAlert } from "lucide-react";
import type {
  TournamentAuditLogRecord,
  TournamentDisputeRecord,
  TournamentInvitationRecord,
  TournamentMatchRecord,
  TournamentParticipantRecord,
  TournamentRecord,
} from "@/lib/tournaments/types";
import { STATUS_BADGE, formatShortDate } from "@/components/tournaments/TournamentCard";
import { useTournamentLive } from "@/components/tournaments/useTournamentLive";
import { useAuthStore } from "@/stores/authStore";
import { Button, ButtonLink, cx } from "@/components/design-system";

export default function TournamentHostConsolePage() {
  const { id } = useParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const getIdToken = useAuthStore((s) => s.getIdToken);

  const [t, setT] = useState<TournamentRecord | null>(null);
  const [participants, setParticipants] = useState<TournamentParticipantRecord[]>([]);
  const [matches, setMatches] = useState<TournamentMatchRecord[]>([]);
  const [disputes, setDisputes] = useState<TournamentDisputeRecord[]>([]);
  const [invitations, setInvitations] = useState<TournamentInvitationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<TournamentAuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [annTitle, setAnnTitle] = useState("");
  const [annMsg, setAnnMsg] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [resolveReasons, setResolveReasons] = useState<Record<string, string>>({});
  const [resolveWinners, setResolveWinners] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const token = await getIdToken();
      if (!token) { setLoading(false); return; }
      const res = await fetch(`/api/tournaments/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json?.error || "Could not load host console.");
        return;
      }
      if (json.viewerRole !== "host") {
        setErr("Only the player who created this tournament can open its host console.");
        return;
      }
      setT(json.tournament);
      setParticipants(json.participants || []);
      setMatches(json.matches || []);
      setDisputes(json.disputes || []);
      setInvitations(json.invitations || []);
      setAuditLogs(json.auditLogs || []);
      setErr(null);
    } finally {
      setLoading(false);
    }
  }, [id, getIdToken]);

  useEffect(() => {
    load();
  }, [load, user?.uid]);

  useTournamentLive(t ? id : null, load, 10000);

  async function hostPost(url: string, body: unknown, okText = "Updated.") {
    setMsg(null);
    setErr(null);
    const token = await getIdToken();
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) setErr(json?.error || "Action failed.");
    else {
      setMsg(okText);
      await load();
    }
    return res.ok;
  }

  if (loading) return <div className="editorial-container py-16 type-caption text-[var(--fg-muted)]">Loading host console...</div>;
  if (!user || !t) {
    return (
      <div className="editorial-container py-16 space-y-4">
        <p className="type-body text-[#b94a3e]">{err || "Sign in as the tournament host."}</p>
        <ButtonLink href={`/tournaments/${id}`} variant="secondary">Back to Tournament</ButtonLink>
      </div>
    );
  }

  const st = STATUS_BADGE[t.status] || STATUS_BADGE.open;

  return (
    <div className="editorial-container pt-6 sm:pt-10 pb-16 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-5">
        <div>
          <Link href="/tournaments/host" className="inline-flex items-center gap-1.5 type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)] mb-2">
            <ArrowLeft className="w-3.5 h-3.5" /> Host Dashboard
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="type-heading-xl">{t.title}</h1>
            <span className={cx("h-6 px-2.5 rounded-full border type-mono-xs inline-flex items-center", st.cls)}>{st.label}</span>
          </div>
          <p className="type-mono-xs text-[var(--fg-subtle)] mt-1">
            {t.approvedCount || 0}/{t.maxPlayers} APPROVED · {t.visibility.toUpperCase()} · {t.rulesLocked ? "RULES LOCKED" : "EDITABLE"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/tournaments/${id}`} variant="secondary">Public Page</ButtonLink>
          <ButtonLink href={`/tournaments/${id}/live`} variant="secondary">Live Board</ButtonLink>
        </div>
      </div>

      {err && <div className="rounded-[10px] bg-[#f3dcd9] border border-[#b94a3e] px-4 py-2 type-caption text-[#6e241b]">{err}</div>}
      {msg && <div className="rounded-[10px] bg-[#e7efe9] border border-[#b7cfb9] px-4 py-2 type-caption text-[#2e5e44]">{msg}</div>}

      {/* Lifecycle Controls */}
      <section className="rounded-[14px] bg-[var(--bg-card)] border border-[var(--line)] p-5 space-y-4">
        <h2 className="type-title-sm">Lifecycle Controls</h2>
        <div className="flex flex-wrap gap-2.5">
          {t.status === "draft" && (
            <Button variant="primary" onClick={() => hostPost(`/api/tournaments/${id}/host-action`, { action: "publish" }, "Tournament published!")}>
              Publish Tournament
            </Button>
          )}
          {t.status === "open" && (
            <>
              <Button variant="secondary" onClick={() => hostPost(`/api/tournaments/${id}/host-action`, { action: "pause_registration" }, "Registration paused.")}>
                Pause Registrations
              </Button>
              <Button variant="secondary" onClick={() => hostPost(`/api/tournaments/${id}/host-action`, { action: "open_checkin" }, "Check-in opened & players notified.")}>
                Open Check-In
              </Button>
            </>
          )}
          {(t.status === "paused" || t.status === "check_in") && (
            <Button variant="secondary" onClick={() => hostPost(`/api/tournaments/${id}/host-action`, { action: "resume_registration" }, "Registration resumed.")}>
              Resume Registrations
            </Button>
          )}
          {["open", "paused", "check_in"].includes(t.status) && (
            <Button variant="primary" onClick={() => hostPost(`/api/tournaments/${id}/start`, {}, "Tournament started & brackets generated!")}>
              <Play className="w-3.5 h-3.5 fill-current" /> Start & Generate Bracket
            </Button>
          )}
          {t.status === "live" && t.format === "time_based_leaderboard" && (
            <Button variant="primary" onClick={() => hostPost(`/api/tournaments/${id}/host-action`, { action: "complete_leaderboard" }, "Final standings published!")}>
              Publish Final Results
            </Button>
          )}
        </div>

        {!["completed", "cancelled"].includes(t.status) && (
          <div className="pt-3 border-t border-[var(--line)] flex flex-wrap items-center gap-2">
            <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Cancellation reason (sent to all players)" className="flex-1 min-w-[200px] h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption" />
            <Button
              variant="secondary"
              onClick={() => hostPost(`/api/tournaments/${id}/host-action`, { action: "cancel", reason: cancelReason || "Cancelled by host" }, "Tournament cancelled & participants notified.")}
            >
              Cancel Tournament
            </Button>
          </div>
        )}
      </section>

      {/* Invitations */}
      <section className="rounded-[14px] bg-[var(--bg-canvas)] border border-[var(--line)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="type-title-sm">Invitation Links & Codes</h2>
          <Button variant="small" onClick={() => hostPost(`/api/tournaments/${id}/invitations`, { maxUses: 50 }, "New invite code generated.")}>
            <Plus className="w-3.5 h-3.5" /> New Code
          </Button>
        </div>
        {t.inviteCode && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 py-2.5">
            <span className="type-code">Master Code: <strong>{t.inviteCode}</strong></span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(`${window.location.origin}/tournaments/${id}?code=${t.inviteCode}`);
                setMsg("Invite link copied!");
              }}
              className="inline-flex items-center gap-1 type-caption cursor-pointer hover:underline"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Invite Link
            </button>
          </div>
        )}
        {invitations.map((inv) => (
          <div key={inv.id} className="flex items-center justify-between gap-2 py-2 border-t border-[var(--line)] type-caption">
            <span className={cx("type-code", !inv.active && "line-through opacity-50")}>{inv.code} · uses {inv.usesCount}</span>
            {inv.active && (
              <button
                type="button"
                onClick={() => hostPost(`/api/tournaments/${id}/invitations`, { action: "revoke", invitationId: inv.id }, "Invite revoked.")}
                className="type-micro text-[#8f3d2e] hover:underline cursor-pointer"
              >
                Revoke
              </button>
            )}
          </div>
        ))}
      </section>

      {/* Participant Management */}
      <section className="rounded-[14px] bg-[var(--bg-canvas)] border border-[var(--line)] p-5 space-y-3">
        <h2 className="type-title-sm">Participants ({participants.length})</h2>
        {participants.length === 0 ? (
          <p className="type-caption text-[var(--fg-subtle)]">No registrations yet.</p>
        ) : (
          <div className="divide-y divide-[var(--line)]">
            {participants.map((p) => (
              <div key={p.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="type-caption-strong">#{p.seed} {p.displayName}</span>
                  <span className="type-mono-xs text-[var(--fg-subtle)] ml-2">{p.status.toUpperCase()}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {p.status === "pending" && (
                    <>
                      <Button
                        variant="primary"
                        className="h-7 px-3 text-xs"
                        onClick={() => hostPost(`/api/tournaments/${id}/host-action`, { action: "participant", op: "approve", uid: p.uid })}
                      >
                        Approve
                      </Button>
                      <Button
                        variant="small"
                        onClick={() => hostPost(`/api/tournaments/${id}/host-action`, { action: "participant", op: "reject", uid: p.uid, reason: "Declined by host" })}
                      >
                        Reject
                      </Button>
                    </>
                  )}
                  <Button
                    variant="small"
                    onClick={() =>
                      hostPost(`/api/tournaments/${id}/host-action`, {
                        action: "participant",
                        op: t.status === "live" ? "disqualify" : "kick",
                        uid: p.uid,
                        reason: "Updated by host",
                      })
                    }
                  >
                    {t.status === "live" ? "DQ" : "Remove"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Disputes Queue (With Host Self-Conflict Lock!) */}
      <section className="rounded-[14px] bg-[var(--bg-canvas)] border border-[var(--line)] p-5 space-y-3">
        <h2 className="type-title-sm inline-flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[#b94a3e]" /> Disputes ({disputes.length})
        </h2>
        {disputes.length === 0 ? (
          <p className="type-caption text-[var(--fg-subtle)]">No disputes reported.</p>
        ) : (
          disputes.map((d) => {
            const match = matches.find((m) => m.id === d.matchId);
            return (
              <div key={d.id} className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="type-caption-strong">{match?.label || d.matchId} · {d.status.toUpperCase()}</span>
                  <span className="type-micro text-[var(--fg-subtle)]">By {d.openedByName}</span>
                </div>
                <p className="type-caption">{d.reason}</p>
                {d.evidence.map((ev, i) => (
                  <div key={i} className="rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line)] px-3 py-2 type-micro">
                    <strong>{ev.name}:</strong> {ev.text}
                    {ev.evidenceUrl && (
                      <a href={ev.evidenceUrl} target="_blank" rel="noreferrer" className="block text-[#355e8a] underline mt-1">View evidence image</a>
                    )}
                  </div>
                ))}

                {d.status === "open" && d.involvesHost && (
                  <div className="rounded-[8px] bg-[#f3dcd9] border border-[#b94a3e] px-3 py-2 type-caption text-[#6e241b] flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    Conflict lock: you cannot decide a dispute in your own match. Players must settle via mutual agreement or engine verification.
                  </div>
                )}

                {d.status === "open" && !d.involvesHost && (
                  <div className="space-y-2 pt-2 border-t border-[var(--line)]">
                    <select
                      value={resolveWinners[d.id] || d.matchPlayerIds[0] || ""}
                      onChange={(e) => setResolveWinners((prev) => ({ ...prev, [d.id]: e.target.value }))}
                      className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption"
                    >
                      {d.matchPlayerIds.map((u) => (
                        <option key={u} value={u}>Award win to: {match?.playerNames[u] || u}</option>
                      ))}
                    </select>
                    <input
                      value={resolveReasons[d.id] || ""}
                      onChange={(e) => setResolveReasons((prev) => ({ ...prev, [d.id]: e.target.value }))}
                      placeholder="Mandatory written ruling reason..."
                      className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption"
                    />
                    <Button
                      variant="primary"
                      onClick={() =>
                        hostPost(`/api/tournaments/${id}/disputes`, {
                          action: "resolve",
                          resolveMode: "host_decide",
                          disputeId: d.id,
                          winnerIds: [resolveWinners[d.id] || d.matchPlayerIds[0]],
                          isDraw: false,
                          resolutionReason: resolveReasons[d.id] || "",
                        })
                      }
                    >
                      Issue Host Ruling
                    </Button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>

      {/* Match Management */}
      <section className="rounded-[14px] bg-[var(--bg-canvas)] border border-[var(--line)] p-5 space-y-3">
        <h2 className="type-title-sm">Matches ({matches.length})</h2>
        <div className="divide-y divide-[var(--line)]">
          {matches.map((m) => (
            <div key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="type-caption-strong">{m.label}: {m.playerIds.map((u) => m.playerNames[u] || u).join(" vs ") || "TBD"}</div>
                <div className="type-mono-xs text-[var(--fg-subtle)]">{m.status.toUpperCase()} · {m.verificationSource}</div>
              </div>
              {m.verificationSource !== "engine" && m.playerIds.length >= 2 && m.status !== "completed" && (
                <div className="flex flex-wrap gap-1.5">
                  {m.playerIds.map((u) => (
                    <Button
                      key={u}
                      variant="small"
                      onClick={() => hostPost(`/api/tournaments/${id}/matches/${m.id}`, { action: "forfeit_player", targetUid: u, reason: "No-show forfeit" }, "Forfeit recorded.")}
                    >
                      Forfeit {m.playerNames[u]?.split(" ")[0] || u.slice(0, 4)}
                    </Button>
                  ))}
                  <Button
                    variant="small"
                    onClick={() => hostPost(`/api/tournaments/${id}/matches/${m.id}`, { action: "rematch", reason: "Host rematch" }, "Rematch scheduled.")}
                  >
                    <RefreshCw className="w-3 h-3" /> Rematch
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Post Announcement */}
      <section className="rounded-[14px] bg-[var(--bg-card)] border border-[var(--line)] p-5 space-y-3">
        <h2 className="type-title-sm inline-flex items-center gap-2"><Megaphone className="w-4 h-4" /> Post Announcement</h2>
        <input value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Round 2 starts in 10 min" className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption" />
        <textarea rows={2} value={annMsg} onChange={(e) => setAnnMsg(e.target.value)} placeholder="Update sent to all registered players..." className="w-full p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption" />
        <Button
          variant="primary"
          onClick={async () => {
            const ok = await hostPost(`/api/tournaments/${id}/announcements`, { title: annTitle, message: annMsg, pinned: true }, "Announcement sent!");
            if (ok) { setAnnTitle(""); setAnnMsg(""); }
          }}
        >
          Send to Participants
        </Button>
      </section>

      {/* Audit Log */}
      <section className="rounded-[14px] bg-[var(--bg-canvas)] border border-[var(--line)] p-5 space-y-2">
        <h2 className="type-title-sm">Immutable Audit Log</h2>
        <div className="divide-y divide-[var(--line)] max-h-[300px] overflow-y-auto">
          {auditLogs.map((l) => (
            <div key={l.id} className="py-2 flex flex-wrap justify-between gap-2 type-caption">
              <span><strong className="type-mono-xs mr-2">{l.action}</strong>{l.summary}</span>
              <span className="type-micro text-[var(--fg-subtle)]">{formatShortDate(l.createdAt)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
