"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, ShieldCheck, Upload } from "lucide-react";
import { GAMES_LIST } from "@/games/registry";
import type { GameSlug } from "@/games/types";
import { FORMAT_LABELS, getGameTournamentProfile } from "@/lib/tournaments/game-profiles";
import type {
  TournamentApprovalMode,
  TournamentFormat,
  TournamentMatchType,
  TournamentVisibility,
} from "@/lib/tournaments/types";
import { GameArtwork } from "@/components/artwork/GameArtwork";
import { useAuthStore } from "@/stores/authStore";
import { Button, ButtonLink, Modal, cx } from "@/components/design-system";

function toLocalInputValue(ms: number) {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function CreateTournamentPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const getIdToken = useAuthStore((s) => s.getIdToken);

  const defaultStart = Date.now() + 86_400_000;
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [gameId, setGameId] = useState<GameSlug>("chess");
  const [coverUrl, setCoverUrl] = useState("");
  const [format, setFormat] = useState<TournamentFormat>("swiss");
  const [matchType, setMatchType] = useState<TournamentMatchType>("1v1");
  const [visibility, setVisibility] = useState<TournamentVisibility>("public");
  const [approvalMode, setApprovalMode] = useState<TournamentApprovalMode>("auto");
  const [minPlayers, setMinPlayers] = useState(2);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [regOpens, setRegOpens] = useState(toLocalInputValue(Date.now()));
  const [regCloses, setRegCloses] = useState(toLocalInputValue(defaultStart - 1_800_000));
  const [startsAt, setStartsAt] = useState(toLocalInputValue(defaultStart));
  const [matchDurationMinutes, setMatchDurationMinutes] = useState(30);
  const [checkInMinutes, setCheckInMinutes] = useState(15);
  const [rules, setRules] = useState("Standard fair-play rules apply. Check in before your match deadline.");
  const [prizeDescription, setPrizeDescription] = useState("");
  const [roundsCount, setRoundsCount] = useState(3);
  const [groupSize, setGroupSize] = useState(4);
  const [advancePerGroup, setAdvancePerGroup] = useState(2);
  const [thirdPlaceMatch, setThirdPlaceMatch] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const profile = useMemo(() => getGameTournamentProfile(gameId), [gameId]);
  const selectedGame = GAMES_LIST.find((g) => g.slug === gameId);

  function handleGameChange(next: GameSlug) {
    setGameId(next);
    const p = getGameTournamentProfile(next);
    setFormat(p.defaultFormat);
    setMatchType(p.matchType);
    setMinPlayers(p.defaultFormat === "time_based_leaderboard" ? 1 : p.playersPerMatch === 4 ? 4 : 2);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Sign in first to upload a cover image.");
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/tournaments/media", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const d = await res.json();
      if (!res.ok || !d.url) throw new Error(d.error || "Upload failed.");
      setCoverUrl(d.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function submit(publishNow: boolean) {
    setError(null);
    if (!user || user.isAnonymous) {
      setError("Please sign in with a registered account (not guest) to host a tournament.");
      return;
    }
    if (title.trim().length < 3) {
      setError("Enter a tournament name (at least 3 characters).");
      return;
    }
    setSubmitting(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title,
          description,
          gameId,
          coverUrl,
          format,
          matchType,
          visibility,
          approvalMode,
          minPlayers,
          maxPlayers,
          playersPerMatch: profile.playersPerMatch,
          registrationOpensAt: new Date(regOpens).getTime(),
          registrationClosesAt: new Date(regCloses).getTime(),
          startsAt: new Date(startsAt).getTime(),
          matchDurationMinutes,
          checkInMinutes,
          rules,
          prizeDescription,
          publishNow,
          scoring: {
            ...profile.scoringDefaults,
            roundsCount,
            groupSize,
            advancePerGroup,
            thirdPlaceMatch,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create tournament.");
      router.push(publishNow ? `/tournaments/${data.id}` : `/tournaments/${data.id}/host`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save tournament.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="editorial-container pt-8 sm:pt-12 pb-16 max-w-4xl">
      <Link href="/tournaments" className="inline-flex items-center gap-1.5 type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)] mb-4">
        <ArrowLeft className="w-3.5 h-3.5" /> Tournaments
      </Link>
      <div className="mb-8">
        <p className="type-mono-xs text-[var(--fg-subtle)]">PLAYER-HOSTED EVENT</p>
        <h1 className="type-heading-xl mt-1">Create Tournament</h1>
        <p className="type-body-sm text-[var(--fg-muted)] mt-1">
          Free entry by default. You manage registrations, schedules, announcements, and non-engine disputes.
        </p>
      </div>

      {(!user || user.isAnonymous) && (
        <div className="mb-6 rounded-[12px] bg-[#f7f0d8] border border-[#e4c99a] p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="type-caption text-[#5c450d]">
            Sign in with an Email or Google account to host tournaments and keep your host reputation.
          </p>
          <ButtonLink href="/auth" variant="primary">Sign in</ButtonLink>
        </div>
      )}

      {error && (
        <div className="mb-6 rounded-[10px] bg-[#f3dcd9] border border-[#b94a3e] px-4 py-2.5 type-caption text-[#6e241b]">
          {error}
        </div>
      )}

      <div className="space-y-6">
        {/* 1. Basics & Game */}
        <section className="rounded-[14px] bg-[var(--bg-card)] border border-[var(--line)] p-5 sm:p-6 space-y-4">
          <h2 className="type-title-sm">1. Basics & Game</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">TOURNAMENT NAME</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Sunday Rapid Chess Cup"
                className="w-full h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm"
              />
            </div>

            <div>
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">GAME</label>
              <select
                value={gameId}
                onChange={(e) => handleGameChange(e.target.value as GameSlug)}
                className="w-full h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm"
              >
                {GAMES_LIST.map((g) => (
                  <option key={g.slug} value={g.slug}>
                    {g.name} ({g.categoryLabel})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">MATCH TYPE</label>
              <select
                value={matchType}
                onChange={(e) => setMatchType(e.target.value as TournamentMatchType)}
                className="w-full h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm"
              >
                <option value="1v1">1v1 Head-to-Head</option>
                <option value="multiplayer">Multiplayer Heats (2–4P)</option>
                <option value="team">Team-based</option>
                <option value="individual_timed">Individual Timed Run</option>
                <option value="individual_score">Individual High Score</option>
              </select>
            </div>

            <div className="sm:col-span-2 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)] px-3.5 py-2.5 flex items-center gap-2.5 type-caption text-[var(--fg-muted)]">
              <ShieldCheck className={cx("w-4 h-4 shrink-0", profile.autoVerify ? "text-[#2e5e44]" : "text-[var(--fg-subtle)]")} />
              <span>
                <strong>{selectedGame?.shortName}:</strong> {profile.notes}
              </span>
            </div>

            <div className="sm:col-span-2">
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">DESCRIPTION</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Quick overview, expectations, and format highlights..."
                className="w-full p-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm resize-y"
              />
            </div>

            {/* Cover Image */}
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-4 rounded-[10px] overflow-hidden border border-[var(--line)] aspect-[16/9] bg-[var(--bg-strong)]">
                {coverUrl ? (
                  <img src={coverUrl} alt="Cover preview" className="w-full h-full object-cover" />
                ) : (
                  <GameArtwork slug={gameId} aspect="wide" className="border-0 rounded-none h-full" />
                )}
              </div>
              <div className="sm:col-span-8 space-y-2">
                <label className="type-mono-xs text-[var(--fg-muted)] block">COVER IMAGE (OPTIONAL — DEFAULTS TO GAME ART)</label>
                <input
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  placeholder="https://... or upload below"
                  className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption"
                />
                <label className="inline-flex items-center gap-2 h-8 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] hover:border-[var(--fg-ink)] type-caption cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? "Uploading..." : "Upload PNG / JPG / WebP (max 2MB)"}
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Format & Capacity */}
        <section className="rounded-[14px] bg-[var(--bg-card)] border border-[var(--line)] p-5 sm:p-6 space-y-4">
          <h2 className="type-title-sm">2. Format & Capacity</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {(Object.keys(FORMAT_LABELS) as TournamentFormat[]).map((f) => {
              const info = FORMAT_LABELS[f];
              const active = format === f;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormat(f)}
                  className={cx(
                    "rounded-[10px] border p-3 text-left cursor-pointer transition-colors",
                    active
                      ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] border-[var(--fg-ink)]"
                      : "bg-[var(--bg-canvas)] border-[var(--line)] hover:border-[var(--fg-ink)]"
                  )}
                >
                  <div className="type-caption-strong">{info.label}</div>
                  <div className={cx("type-micro mt-0.5 leading-snug", active ? "text-[var(--bg-canvas)] opacity-75" : "text-[var(--fg-muted)]")}>
                    {info.desc}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div>
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">MIN PLAYERS</label>
              <input type="number" min={format === "time_based_leaderboard" ? 1 : 2} max={64} value={minPlayers} onChange={(e) => setMinPlayers(Number(e.target.value))} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm" />
            </div>
            <div>
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">MAX PLAYERS</label>
              <input type="number" min={2} max={64} value={maxPlayers} onChange={(e) => setMaxPlayers(Number(e.target.value))} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm" />
            </div>
            {(format === "swiss" || format === "points_based") && (
              <div>
                <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">ROUNDS</label>
                <input type="number" min={1} max={8} value={roundsCount} onChange={(e) => setRoundsCount(Number(e.target.value))} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm" />
              </div>
            )}
            {format === "group_stage_knockout" && (
              <>
                <div>
                  <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">GROUP SIZE</label>
                  <input type="number" min={3} max={6} value={groupSize} onChange={(e) => setGroupSize(Number(e.target.value))} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm" />
                </div>
                <div>
                  <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">ADVANCE / GROUP</label>
                  <input type="number" min={1} max={3} value={advancePerGroup} onChange={(e) => setAdvancePerGroup(Number(e.target.value))} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm" />
                </div>
              </>
            )}
          </div>

          {format === "single_elimination" && (
            <label className="inline-flex items-center gap-2 type-caption cursor-pointer">
              <input type="checkbox" checked={thirdPlaceMatch} onChange={(e) => setThirdPlaceMatch(e.target.checked)} className="accent-[var(--fg-ink)]" />
              Include 3rd-place playoff match (4+ players)
            </label>
          )}
        </section>

        {/* 3. Access, Schedule & Rules */}
        <section className="rounded-[14px] bg-[var(--bg-card)] border border-[var(--line)] p-5 sm:p-6 space-y-4">
          <h2 className="type-title-sm">3. Access, Schedule & Rules</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">VISIBILITY</label>
              <select value={visibility} onChange={(e) => setVisibility(e.target.value as TournamentVisibility)} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm">
                <option value="public">Public — Listed in Explore</option>
                <option value="private">Private — Invite code / link only</option>
              </select>
            </div>
            <div>
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">PARTICIPANT APPROVAL</label>
              <select value={approvalMode} onChange={(e) => setApprovalMode(e.target.value as TournamentApprovalMode)} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm">
                <option value="auto">Automatic approval</option>
                <option value="host">Host approves each player</option>
              </select>
            </div>
            <div>
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">REGISTRATION OPENS</label>
              <input type="datetime-local" value={regOpens} onChange={(e) => setRegOpens(e.target.value)} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption" />
            </div>
            <div>
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">REGISTRATION CLOSES</label>
              <input type="datetime-local" value={regCloses} onChange={(e) => setRegCloses(e.target.value)} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption" />
            </div>
            <div>
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">START DATE & TIME</label>
              <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">MATCH MIN</label>
                <input type="number" min={5} max={10080} value={matchDurationMinutes} onChange={(e) => setMatchDurationMinutes(Number(e.target.value))} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption" />
              </div>
              <div>
                <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">CHECK-IN MIN</label>
                <input type="number" min={0} max={120} value={checkInMinutes} onChange={(e) => setCheckInMinutes(Number(e.target.value))} className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption" />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">PRIZE / RECOGNITION (OPTIONAL — FREE ENTRY ONLY)</label>
              <input value={prizeDescription} onChange={(e) => setPrizeDescription(e.target.value)} placeholder="Bragging rights, club badge, custom trophy..." className="w-full h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="type-mono-xs text-[var(--fg-muted)] block mb-1">CUSTOM RULES</label>
              <textarea rows={3} value={rules} onChange={(e) => setRules(e.target.value)} className="w-full p-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-body-sm resize-y" />
            </div>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={() => setPreviewOpen(true)}>
            <Eye className="w-4 h-4" /> Preview
          </Button>
          <Button variant="secondary" disabled={submitting} onClick={() => submit(false)}>
            Save Draft
          </Button>
          <Button variant="primary" disabled={submitting} onClick={() => submit(true)}>
            {submitting ? "Publishing..." : "Publish Tournament"}
          </Button>
        </div>
      </div>

      {/* Preview Modal */}
      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Tournament Preview">
        <div className="space-y-4">
          <div className="rounded-[10px] overflow-hidden border border-[var(--line)] aspect-[16/9]">
            {coverUrl ? (
              <img src={coverUrl} alt="Preview" className="w-full h-full object-cover" />
            ) : (
              <GameArtwork slug={gameId} aspect="wide" className="border-0 rounded-none h-full" />
            )}
          </div>
          <div>
            <p className="type-mono-xs text-[var(--fg-subtle)]">
              {selectedGame?.name} · {FORMAT_LABELS[format].label} · {visibility.toUpperCase()} · FREE ENTRY
            </p>
            <h3 className="type-heading-md mt-1">{title || "Untitled Tournament"}</h3>
            <p className="type-caption text-[var(--fg-muted)] mt-1">{description || "No description yet."}</p>
          </div>
          <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] p-3 type-caption space-y-1">
            <div>Players: {minPlayers}–{maxPlayers} ({approvalMode === "host" ? "Host approval" : "Auto-join"})</div>
            <div>Starts: {new Date(startsAt).toLocaleString()}</div>
            {prizeDescription && <div>Prize: {prizeDescription}</div>}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPreviewOpen(false)}>Back to Edit</Button>
            <Button variant="primary" onClick={() => { setPreviewOpen(false); submit(true); }}>Publish Now</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
