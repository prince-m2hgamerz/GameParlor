"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Flag,
  Lock,
  Megaphone,
  Radio,
  Settings,
  ShieldCheck,
  Star,
  Trophy,
  Upload,
  Users,
} from "lucide-react";
import { getGameMeta } from "@/games/registry";
import { FORMAT_LABELS, getGameTournamentProfile } from "@/lib/tournaments/game-profiles";
import type {
  HostFeedbackRecord,
  HostProfileRecord,
  TournamentAnnouncementRecord,
  TournamentAuditLogRecord,
  TournamentDisputeRecord,
  TournamentMatchRecord,
  TournamentParticipantRecord,
  TournamentRecord,
  TournamentRoundRecord,
  TournamentStandingRecord,
} from "@/lib/tournaments/types";
import { GameArtwork } from "@/components/artwork/GameArtwork";
import { BracketViewer } from "@/components/tournaments/BracketViewer";
import { StandingsTable } from "@/components/tournaments/StandingsTable";
import { STATUS_BADGE, formatShortDate } from "@/components/tournaments/TournamentCard";
import { useTournamentLive } from "@/components/tournaments/useTournamentLive";
import { useAuthStore } from "@/stores/authStore";
import { Button, ButtonLink, Modal, cx } from "@/components/design-system";

interface SnapshotPayload {
  tournament: TournamentRecord;
  participants: TournamentParticipantRecord[];
  rounds: TournamentRoundRecord[];
  matches: TournamentMatchRecord[];
  standings: TournamentStandingRecord[];
  announcements: TournamentAnnouncementRecord[];
  auditLogs: TournamentAuditLogRecord[];
  hostProfile: HostProfileRecord | null;
  feedback: HostFeedbackRecord[];
  disputes: TournamentDisputeRecord[];
  viewerRole: "host" | "participant" | "player" | "guest";
}

function TournamentDetailContent() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") || "";

  const user = useAuthStore((s) => s.user);
  const getIdToken = useAuthStore((s) => s.getIdToken);

  const [data, setData] = useState<SnapshotPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsCode, setNeedsCode] = useState(false);
  const [inviteCode, setInviteCode] = useState(initialCode);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<"overview" | "bracket" | "matches" | "participants" | "announcements" | "disputes" | "audit" | "feedback">("overview");

  // Modals / forms
  const [activeMatch, setActiveMatch] = useState<TournamentMatchRecord | null>(null);
  const [subWinner, setSubWinner] = useState("");
  const [subIsDraw, setSubIsDraw] = useState(false);
  const [subNotes, setSubNotes] = useState("");
  const [dispReason, setDispReason] = useState("");
  const [dispEvidenceUrl, setDispEvidenceUrl] = useState("");
  const [lbValue, setLbValue] = useState("");
  const [lbTie, setLbTie] = useState("");
  const [fbRating, setFbRating] = useState(5);
  const [fbComment, setFbComment] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportCategory, setReportCategory] = useState<"harassment" | "cheating" | "spam" | "other">("other");
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async (overrideCode?: string) => {
    try {
      const token = await getIdToken();
      const code = (overrideCode ?? inviteCode).trim().toUpperCase();
      const qs = code ? `?code=${encodeURIComponent(code)}` : "";
      const res = await fetch(`/api/tournaments/${id}${qs}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = await res.json();
      if (!res.ok) {
        if (json?.needsInviteCode) setNeedsCode(true);
        setError(json?.error || "Could not load tournament.");
        setData(null);
      } else {
        setNeedsCode(false);
        setError(null);
        setData(json as SnapshotPayload);
      }
    } catch {
      setError("Network error while loading tournament.");
    } finally {
      setLoading(false);
    }
  }, [id, inviteCode, getIdToken]);

  useEffect(() => {
    load();
  }, [load, user?.uid]);

  useTournamentLive(data ? id : null, load, 10000);

  async function authedPost(url: string, body: unknown, method = "POST") {
    setError(null);
    setNotice(null);
    const token = await getIdToken();
    if (!token) {
      setError("Sign in first.");
      return null;
    }
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error || "Action failed.");
      return null;
    }
    await load();
    return json;
  }

  async function handleJoin() {
    const r = await authedPost(`/api/tournaments/${id}/join`, { inviteCode });
    if (r) setNotice(r.status === "pending" ? "Join request sent — awaiting host approval." : "Registered successfully!");
  }

  async function handleLeave() {
    const r = await authedPost(`/api/tournaments/${id}/join`, {}, "DELETE");
    if (r) setNotice("Withdrew from tournament.");
  }

  async function handleUploadEvidence(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const token = await getIdToken();
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/tournaments/media", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const json = await res.json();
      if (res.ok && json.url) setDispEvidenceUrl(json.url);
    } finally {
      setUploading(false);
    }
  }

  if (loading) return <div className="editorial-container py-16 type-caption text-[var(--fg-muted)]">Loading tournament...</div>;

  if (needsCode) {
    return (
      <div className="editorial-container py-16 max-w-md space-y-4">
        <Lock className="w-6 h-6 text-[var(--fg-ink)]" />
        <h1 className="type-heading-lg">Private Tournament</h1>
        <p className="type-caption text-[var(--fg-muted)]">Enter the invitation code shared by the host to view and join.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load(inviteCode);
          }}
          className="flex gap-2"
        >
          <input
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            placeholder="INVITE CODE"
            className="flex-1 h-10 px-3 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line-strong)] type-code uppercase"
          />
          <Button type="submit" variant="primary">Unlock</Button>
        </form>
        {error && <p className="type-caption text-[#b94a3e]">{error}</p>}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="editorial-container py-16 space-y-4">
        <p className="type-body text-[#b94a3e]">{error || "Tournament not found."}</p>
        <ButtonLink href="/tournaments" variant="secondary">Back to Tournaments</ButtonLink>
      </div>
    );
  }

  const { tournament: t, participants, rounds, matches, standings, announcements, auditLogs, hostProfile, feedback, disputes, viewerRole } = data;
  const game = getGameMeta(t.gameId);
  const profile = getGameTournamentProfile(t.gameId);
  const st = STATUS_BADGE[t.status] || STATUS_BADGE.open;
  const isHost = viewerRole === "host";
  const myPart = user ? participants.find((p) => p.uid === user.uid) : null;
  const canJoin = !myPart && t.status === "open" && (t.approvedCount || 0) < t.maxPlayers;

  return (
    <div className="editorial-container pt-6 sm:pt-10 pb-16 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/tournaments" className="inline-flex items-center gap-1.5 type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)]">
          <ArrowLeft className="w-3.5 h-3.5" /> Tournaments
        </Link>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/tournaments/${id}/live`} variant="secondary">
            <Radio className="w-3.5 h-3.5 text-[#b94a3e]" /> Live View
          </ButtonLink>
          {isHost && (
            <ButtonLink href={`/tournaments/${id}/host`} variant="primary">
              <Settings className="w-3.5 h-3.5" /> Host Console
            </ButtonLink>
          )}
        </div>
      </div>

      {/* Hero Banner */}
      <div className="rounded-[16px] bg-[var(--bg-card)] border border-[var(--line)] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 relative aspect-[16/9] lg:aspect-auto bg-[var(--bg-strong)]">
          {t.coverUrl ? (
            <img src={t.coverUrl} alt={t.title} className="w-full h-full object-cover" />
          ) : (
            <GameArtwork slug={t.gameId} aspect="wide" className="border-0 rounded-none h-full" />
          )}
        </div>

        <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cx("h-6 px-2.5 rounded-full border inline-flex items-center gap-1 type-mono-xs", st.cls)}>
                {st.label}
              </span>
              <span className="h-6 px-2.5 rounded-full bg-[var(--bg-canvas)] border border-[var(--line)] inline-flex items-center type-mono-xs text-[var(--fg-muted)]">
                {game?.shortName || t.gameId}
              </span>
              <span className="h-6 px-2.5 rounded-full bg-[var(--bg-canvas)] border border-[var(--line)] inline-flex items-center type-mono-xs text-[var(--fg-muted)]">
                {FORMAT_LABELS[t.format]?.label}
              </span>
              {profile.autoVerify && (
                <span className="h-6 px-2.5 rounded-full bg-[#e7efe9] text-[#2e5e44] border border-[#b7cfb9] inline-flex items-center gap-1 type-mono-xs">
                  <ShieldCheck className="w-3 h-3" /> Engine Verified
                </span>
              )}
            </div>

            <h1 className="type-heading-xl">{t.title}</h1>
            {t.description && <p className="type-body-sm text-[var(--fg-muted)]">{t.description}</p>}

            {t.championName && t.status === "completed" && (
              <div className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--fg-ink)] text-[var(--bg-canvas)] px-3.5 py-2 type-caption">
                <Trophy className="w-4 h-4 text-[#e6c77a]" />
                <span>Champion: <strong>{t.championName}</strong>{t.runnerUpName ? ` · Runner-up: ${t.runnerUpName}` : ""}</span>
              </div>
            )}

            {t.status === "cancelled" && t.cancellationReason && (
              <div className="rounded-[10px] bg-[#f3dcd9] border border-[#b94a3e] px-3.5 py-2 type-caption text-[#6e241b]">
                Cancelled: {t.cancellationReason}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[var(--line)]">
            <div className="flex flex-wrap gap-4 type-mono-xs text-[var(--fg-muted)]">
              <span className="inline-flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> {t.approvedCount || 0}/{t.maxPlayers}</span>
              <span className="inline-flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> {formatShortDate(t.startsAt)}</span>
              <span>FREE ENTRY</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canJoin && (
                user && !user.isAnonymous ? (
                  <Button variant="primary" onClick={handleJoin}>Join Tournament</Button>
                ) : (
                  <ButtonLink href="/auth" variant="primary">Sign in to Join</ButtonLink>
                )
              )}
              {myPart && (
                <>
                  <span className="h-8 px-3 rounded-full bg-[#e7efe9] text-[#2e5e44] border border-[#b7cfb9] inline-flex items-center gap-1 type-caption">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {myPart.status.toUpperCase()}
                  </span>
                  {["open", "paused", "check_in"].includes(t.status) && (
                    <Button variant="small" onClick={handleLeave}>Leave</Button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {error && <div className="rounded-[10px] bg-[#f3dcd9] border border-[#b94a3e] px-4 py-2 type-caption text-[#6e241b]">{error}</div>}
      {notice && <div className="rounded-[10px] bg-[#e7efe9] border border-[#b7cfb9] px-4 py-2 type-caption text-[#2e5e44]">{notice}</div>}

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-[var(--line)]">
        {(
          [
            ["overview", "Overview"],
            ["bracket", t.format === "time_based_leaderboard" ? "Leaderboard" : "Bracket & Standings"],
            ["matches", `Matches (${matches.length})`],
            ["participants", `Players (${participants.length})`],
            ["announcements", `Updates (${announcements.length})`],
            ["disputes", `Disputes (${disputes.length})`],
            ["audit", "Audit Log"],
            ["feedback", "Reputation"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cx(
              "h-9 px-3.5 rounded-t-[8px] type-caption whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors",
              tab === key ? "border-[var(--fg-ink)] font-semibold text-[var(--fg-ink)]" : "border-transparent text-[var(--fg-subtle)] hover:text-[var(--fg-ink)]"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">
            {/* Leaderboard submission widget when live */}
            {t.format === "time_based_leaderboard" && t.status === "live" && myPart?.status === "approved" && (
              <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-5 space-y-3">
                <h2 className="type-title-sm">Submit Your Run ({profile.metricLabel || "Score / Time"})</h2>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={lbValue}
                    onChange={(e) => setLbValue(e.target.value)}
                    placeholder={t.scoring.metric === "time_asc" ? "Time in seconds" : "Score"}
                    className="w-40 h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm"
                  />
                  <input
                    type="number"
                    value={lbTie}
                    onChange={(e) => setLbTie(e.target.value)}
                    placeholder="Tiebreak (e.g. deaths)"
                    className="w-44 h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm"
                  />
                  <Button
                    variant="primary"
                    onClick={async () => {
                      const val = Number(lbValue);
                      if (Number.isNaN(val)) return;
                      const r = await authedPost(`/api/tournaments/${id}/leaderboard`, {
                        metricValue: val,
                        tiebreakerValue: lbTie ? Number(lbTie) : 0,
                      });
                      if (r) {
                        setNotice(r.improved ? "New personal best recorded!" : "Run logged (existing best stays ranked).");
                        setLbValue("");
                      }
                    }}
                  >
                    Submit Run
                  </Button>
                </div>
                <ButtonLink href={`/games/${t.gameId}/play`} variant="secondary">Play {game?.shortName} Now →</ButtonLink>
              </div>
            )}

            <div className="rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--line)] p-5 space-y-2">
              <p className="type-mono-xs text-[var(--fg-subtle)]">RULES & REQUIREMENTS {t.rulesLocked && "· LOCKED"}</p>
              <p className="type-body-sm whitespace-pre-line text-[var(--fg-ink)]">{t.rules}</p>
            </div>

            {t.prizeDescription && (
              <div className="rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--line)] p-5">
                <p className="type-mono-xs text-[var(--fg-subtle)] mb-1">PRIZE / RECOGNITION</p>
                <p className="type-body-sm">{t.prizeDescription}</p>
              </div>
            )}

            {standings.length > 0 && (
              <StandingsTable
                standings={standings}
                format={t.format}
                metricLabel={profile.metricLabel}
                metricType={t.scoring.metric}
                currentUid={user?.uid}
              />
            )}
          </div>

          {/* Host Profile & Reputation Card */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-5 space-y-3">
              <p className="type-mono-xs text-[var(--fg-subtle)]">TOURNAMENT HOST</p>
              <div className="flex items-center justify-between gap-2">
                <Link href={`/profile/${t.hostUid}`} className="type-title-sm hover:underline">{t.hostName}</Link>
                {hostProfile && hostProfile.averageRating > 0 && (
                  <span className="inline-flex items-center gap-1 type-mono-xs bg-[var(--bg-canvas)] px-2 py-0.5 rounded-full border border-[var(--line)]">
                    <Star className="w-3 h-3 fill-[#d4a63a] text-[#d4a63a]" /> {hostProfile.averageRating} ({hostProfile.feedbackCount})
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line)] p-2.5">
                  <div className="type-title-sm">{hostProfile?.tournamentsCompleted ?? 0}</div>
                  <div className="type-micro text-[var(--fg-subtle)]">Completed</div>
                </div>
                <div className="rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line)] p-2.5">
                  <div className="type-title-sm">{hostProfile?.disputesResolved ?? 0}</div>
                  <div className="type-micro text-[var(--fg-subtle)]">Disputes resolved</div>
                </div>
                <div className="rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line)] p-2.5">
                  <div className="type-title-sm">{hostProfile?.tournamentsCancelled ?? 0}</div>
                  <div className="type-micro text-[var(--fg-subtle)]">Cancelled</div>
                </div>
                <div className="rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line)] p-2.5">
                  <div className="type-title-sm">{hostProfile?.abuseReportsCount ?? 0}</div>
                  <div className="type-micro text-[var(--fg-subtle)]">Reports</div>
                </div>
              </div>
              {user && user.uid !== t.hostUid && (
                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="inline-flex items-center gap-1.5 type-micro text-[#8f3d2e] hover:underline cursor-pointer"
                >
                  <Flag className="w-3 h-3" /> Report host conduct
                </button>
              )}
            </div>

            <div className="rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--line)] p-4 space-y-2 type-caption text-[var(--fg-muted)]">
              <div><strong className="text-[var(--fg-ink)]">Approval:</strong> {t.approvalMode === "host" ? "Host reviews players" : "Instant join"}</div>
              <div><strong className="text-[var(--fg-ink)]">Registration closes:</strong> {formatShortDate(t.registrationClosesAt)}</div>
              <div><strong className="text-[var(--fg-ink)]">Match window:</strong> {t.matchDurationMinutes} min</div>
              <div><strong className="text-[var(--fg-ink)]">Entry:</strong> Free (no wagering)</div>
            </div>
          </aside>
        </div>
      )}

      {tab === "bracket" && (
        <div className="space-y-8">
          {t.format !== "time_based_leaderboard" && (
            <BracketViewer
              rounds={rounds}
              matches={matches}
              currentUid={user?.uid}
              onSelectMatch={(m) => {
                setActiveMatch(m);
                setSubWinner(m.playerIds[0] || "");
                setSubIsDraw(false);
                setSubNotes("");
                setDispReason("");
              }}
            />
          )}
          <StandingsTable
            standings={standings}
            format={t.format}
            metricLabel={profile.metricLabel}
            metricType={t.scoring.metric}
            currentUid={user?.uid}
          />
        </div>
      )}

      {tab === "matches" && (
        <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-[12px] bg-[var(--bg-canvas)]">
          {matches.length === 0 ? (
            <p className="p-8 text-center type-caption text-[var(--fg-subtle)]">No matches scheduled yet.</p>
          ) : (
            matches.map((m) => (
              <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="type-mono-xs text-[var(--fg-subtle)]">{m.label} · {m.status.replace(/_/g, " ").toUpperCase()}</div>
                  <div className="type-title-sm mt-0.5 truncate">
                    {m.playerIds.length > 0 ? m.playerIds.map((u) => m.playerNames[u] || u).join(" vs ") : "TBD"}
                  </div>
                  {m.endReason && <p className="type-micro text-[var(--fg-muted)] mt-0.5">{m.endReason}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {m.roomCode && m.status !== "completed" && (
                    <ButtonLink href={`/rooms/${m.roomCode}`} variant="primary">Join {m.roomCode}</ButtonLink>
                  )}
                  <Button variant="small" onClick={() => setActiveMatch(m)}>Details / Actions</Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "participants" && (
        <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-canvas)] divide-y divide-[var(--line)]">
          {participants.length === 0 ? (
            <p className="p-8 text-center type-caption text-[var(--fg-subtle)]">No players registered yet.</p>
          ) : (
            participants.map((p) => (
              <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="type-mono-xs text-[var(--fg-subtle)] w-7">#{p.seed}</span>
                  <div className="min-w-0">
                    <Link href={`/profile/${p.uid}`} className="type-caption-strong hover:underline truncate block">
                      {p.displayName}
                    </Link>
                    <span className="type-micro text-[var(--fg-subtle)]">
                      {p.status}{p.checkedIn ? " · checked in" : ""}{p.groupId ? ` · Group ${p.groupId}` : ""}
                    </span>
                  </div>
                </div>
                {p.bestMetric !== null && p.bestMetric !== undefined && (
                  <span className="type-code">{p.bestMetric}{t.scoring.metric === "time_asc" ? "s" : ""}</span>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "announcements" && (
        <div className="space-y-3">
          {announcements.length === 0 ? (
            <p className="rounded-[12px] bg-[var(--bg-card)] border border-dashed border-[var(--line-strong)] p-8 text-center type-caption text-[var(--fg-subtle)]">No announcements yet.</p>
          ) : (
            announcements.map((a) => (
              <article key={a.id} className="rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--line)] p-4 space-y-1.5">
                <div className="flex items-center gap-2 type-mono-xs text-[var(--fg-subtle)]">
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>{a.authorName} · {formatShortDate(a.createdAt)}</span>
                  {a.pinned && <span className="px-1.5 py-0.5 rounded bg-[var(--fg-ink)] text-[var(--bg-canvas)]">PINNED</span>}
                </div>
                <h3 className="type-title-sm">{a.title}</h3>
                <p className="type-body-sm text-[var(--fg-muted)] whitespace-pre-line">{a.message}</p>
              </article>
            ))
          )}
        </div>
      )}

      {tab === "disputes" && (
        <div className="space-y-3">
          {disputes.length === 0 ? (
            <p className="rounded-[12px] bg-[var(--bg-card)] border border-dashed border-[var(--line-strong)] p-8 text-center type-caption text-[var(--fg-subtle)]">
              No disputes visible to your account.
            </p>
          ) : (
            disputes.map((d) => (
              <div key={d.id} className="rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--line)] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 type-mono-xs text-[#b94a3e]">
                    <AlertTriangle className="w-3.5 h-3.5" /> {d.status.toUpperCase()}
                    {d.involvesHost && " · HOST INVOLVED (MUTUAL AGREEMENT ONLY)"}
                  </span>
                  <span className="type-micro text-[var(--fg-subtle)]">Opened by {d.openedByName}</span>
                </div>
                <p className="type-body-sm">{d.reason}</p>
                {d.resolutionReason && (
                  <p className="type-caption text-[#2e5e44] bg-[#e7efe9] rounded-[8px] px-3 py-2">
                    Resolution: {d.resolutionReason}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "audit" && (
        <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-canvas)] divide-y divide-[var(--line)]">
          {auditLogs.length === 0 ? (
            <p className="p-8 text-center type-caption text-[var(--fg-subtle)]">No audit entries yet.</p>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="type-mono-xs text-[var(--fg-subtle)] mr-2">{log.action.toUpperCase()}</span>
                  <span className="type-caption">{log.summary}</span>
                </div>
                <span className="type-micro text-[var(--fg-subtle)]">{log.actorName} · {formatShortDate(log.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "feedback" && (
        <div className="space-y-6">
          {myPart && !isHost && (t.status === "completed" || t.status === "cancelled") && (
            <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-5 space-y-3">
              <h3 className="type-title-sm">Rate Host ({t.hostName})</h3>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setFbRating(n)} className="cursor-pointer p-1">
                    <Star className={cx("w-5 h-5", n <= fbRating ? "fill-[#d4a63a] text-[#d4a63a]" : "text-[#c2c0b6]")} />
                  </button>
                ))}
              </div>
              <textarea rows={2} value={fbComment} onChange={(e) => setFbComment(e.target.value)} placeholder="Optional comment on fairness and scheduling..." className="w-full p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption" />
              <Button
                variant="primary"
                onClick={async () => {
                  const r = await authedPost(`/api/tournaments/${id}/feedback`, { mode: "feedback", rating: fbRating, comment: fbComment });
                  if (r) { setNotice("Thank you — feedback published."); setFbComment(""); }
                }}
              >
                Submit Feedback
              </Button>
            </div>
          )}

          <div className="space-y-2.5">
            {feedback.length === 0 ? (
              <p className="type-caption text-[var(--fg-subtle)]">No player reviews yet for this tournament.</p>
            ) : (
              feedback.map((f) => (
                <div key={f.id} className="rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--line)] p-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="type-caption-strong">{f.fromName}</span>
                    <span className="type-mono-xs text-[var(--fg-subtle)]">{f.rating}/5 ★</span>
                  </div>
                  {f.comment && <p className="type-caption text-[var(--fg-muted)]">{f.comment}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Match Detail / Submit / Dispute Modal */}
      <Modal open={Boolean(activeMatch)} onClose={() => setActiveMatch(null)} title={activeMatch?.label || "Match"}>
        {activeMatch && (
          <div className="space-y-4">
            <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] p-3 type-caption space-y-1">
              <div><strong>Players:</strong> {activeMatch.playerIds.map((u) => activeMatch.playerNames[u] || u).join(" vs ") || "TBD"}</div>
              <div><strong>Status:</strong> {activeMatch.status.replace(/_/g, " ")}</div>
              <div><strong>Verification:</strong> {activeMatch.verificationSource}</div>
            </div>

            {user && activeMatch.playerIds.includes(user.uid) && !["completed", "bye", "forfeit"].includes(activeMatch.status) && (
              <div className="flex flex-wrap gap-2">
                {!activeMatch.checkedInUids?.includes(user.uid) && (
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      await authedPost(`/api/tournaments/${id}/matches/${activeMatch.id}`, { action: "check_in" });
                      setActiveMatch(null);
                    }}
                  >
                    Check In
                  </Button>
                )}
                {profile.autoVerify && activeMatch.playerIds.length >= 2 && (
                  <Button
                    variant="primary"
                    onClick={async () => {
                      const r = await authedPost(`/api/tournaments/${id}/matches/${activeMatch.id}`, { action: "launch_room" });
                      if (r?.roomCode) window.location.href = `/rooms/${r.roomCode}`;
                    }}
                  >
                    {activeMatch.roomCode ? `Enter Room ${activeMatch.roomCode}` : "Launch Verified Room"}
                  </Button>
                )}
              </div>
            )}

            {/* Opponent Confirmation */}
            {user && activeMatch.status === "awaiting_confirmation" && activeMatch.pendingSubmission && activeMatch.playerIds.includes(user.uid) && !activeMatch.pendingSubmission.confirmedByUids.includes(user.uid) && (
              <div className="rounded-[10px] bg-[#f7f0d8] text-[#5c450d] border border-[#e4c99a] p-3 space-y-2">
                <p className="type-caption">
                  Pending result submitted: {activeMatch.pendingSubmission.isDraw ? "Draw" : `Winner ${activeMatch.pendingSubmission.winnerIds.map((u) => activeMatch.playerNames[u] || u).join(", ")}`}.
                </p>
                <Button
                  variant="primary"
                  onClick={async () => {
                    await authedPost(`/api/tournaments/${id}/matches/${activeMatch.id}`, { action: "confirm_result" });
                    setActiveMatch(null);
                  }}
                >
                  Confirm Result
                </Button>
              </div>
            )}

            {/* Manual Result Submission (when NOT engine-verified) */}
            {user && activeMatch.playerIds.includes(user.uid) && !profile.autoVerify && !["completed", "disputed", "bye", "forfeit"].includes(activeMatch.status) && (
              <div className="border-t border-[var(--line)] pt-4 space-y-2.5">
                <p className="type-mono-xs text-[var(--fg-subtle)]">SUBMIT RESULT (OPPONENT CONFIRMS)</p>
                <select value={subWinner} onChange={(e) => setSubWinner(e.target.value)} disabled={subIsDraw} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line-strong)] type-caption">
                  {activeMatch.playerIds.map((u) => (
                    <option key={u} value={u}>Winner: {activeMatch.playerNames[u] || u}</option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-2 type-caption">
                  <input type="checkbox" checked={subIsDraw} onChange={(e) => setSubIsDraw(e.target.checked)} />
                  Match ended in a draw
                </label>
                <input value={subNotes} onChange={(e) => setSubNotes(e.target.value)} placeholder="Score notes (optional)" className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line-strong)] type-caption" />
                <Button
                  variant="primary"
                  onClick={async () => {
                    const r = await authedPost(`/api/tournaments/${id}/matches/${activeMatch.id}`, {
                      action: "submit_result",
                      winnerIds: subIsDraw ? [] : [subWinner],
                      isDraw: subIsDraw,
                      notes: subNotes,
                    });
                    if (r) setActiveMatch(null);
                  }}
                >
                  Submit for Confirmation
                </Button>
              </div>
            )}

            {/* Open Dispute */}
            {user && activeMatch.playerIds.includes(user.uid) && activeMatch.verificationSource !== "engine" && activeMatch.status !== "disputed" && activeMatch.status !== "bye" && (
              <div className="border-t border-[var(--line)] pt-4 space-y-2.5">
                <p className="type-mono-xs text-[#b94a3e]">OPEN DISPUTE</p>
                <textarea rows={2} value={dispReason} onChange={(e) => setDispReason(e.target.value)} placeholder="Explain what happened..." className="w-full p-2.5 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line-strong)] type-caption" />
                <label className="inline-flex items-center gap-2 type-caption cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> {uploading ? "Uploading..." : dispEvidenceUrl ? "Evidence attached ✓" : "Attach screenshot evidence"}
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUploadEvidence} className="hidden" />
                </label>
                <div>
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      const r = await authedPost(`/api/tournaments/${id}/disputes`, {
                        action: "open",
                        matchId: activeMatch.id,
                        reason: dispReason,
                        evidenceUrl: dispEvidenceUrl,
                      });
                      if (r) setActiveMatch(null);
                    }}
                  >
                    Submit Dispute
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Report Host Modal */}
      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report Host Conduct">
        <div className="space-y-3">
          <select value={reportCategory} onChange={(e) => setReportCategory(e.target.value as typeof reportCategory)} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line-strong)] type-caption">
            <option value="cheating">Unfair ruling / cheating</option>
            <option value="harassment">Harassment</option>
            <option value="spam">Spam / fake tournament</option>
            <option value="other">Other</option>
          </select>
          <textarea rows={3} value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder="Describe the issue clearly..." className="w-full p-2.5 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line-strong)] type-caption" />
          <Button
            variant="primary"
            onClick={async () => {
              const r = await authedPost(`/api/tournaments/${id}/feedback`, { mode: "report_host", category: reportCategory, reason: reportReason });
              if (r) { setReportOpen(false); setReportReason(""); setNotice("Report logged against host reputation record."); }
            }}
          >
            Submit Report
          </Button>
        </div>
      </Modal>
    </div>
  );
}

export default function TournamentDetailsPage() {
  return (
    <Suspense fallback={<div className="editorial-container py-20 type-caption">Loading...</div>}>
      <TournamentDetailContent />
    </Suspense>
  );
}
