"use client";

import type { GameSlug, RecordedMove } from "@/games/types";

export interface LocalMatchEntry {
  id: string;
  gameId: GameSlug;
  mode: "ai" | "local";
  opponentLabel: string;
  result: "win" | "loss" | "draw";
  durationMs: number;
  movesCount: number;
  endedAt: number;
  source: "local_archive";
  notation?: string;
  moves?: RecordedMove[];
}

const STORAGE_KEY = "parlor-local-match-archive-v1";
const MAX_ENTRIES = 100;

export function loadLocalArchive(): LocalMatchEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalMatch(entry: Omit<LocalMatchEntry, "id" | "source">): LocalMatchEntry | null {
  if (typeof window === "undefined") return null;
  const full: LocalMatchEntry = {
    ...entry,
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    source: "local_archive",
  };
  try {
    const existing = loadLocalArchive();
    const next = [full, ...existing].slice(0, MAX_ENTRIES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return full;
  } catch {
    return null;
  }
}

export function getLocalMatchById(id: string): LocalMatchEntry | undefined {
  return loadLocalArchive().find((e) => e.id === id);
}

export function getLocalStatsSummary() {
  const entries = loadLocalArchive();
  const wins = entries.filter((e) => e.result === "win").length;
  const losses = entries.filter((e) => e.result === "loss").length;
  const draws = entries.filter((e) => e.result === "draw").length;
  const byGame: Record<string, { played: number; wins: number; losses: number; draws: number }> = {};
  for (const e of entries) {
    if (!byGame[e.gameId]) byGame[e.gameId] = { played: 0, wins: 0, losses: 0, draws: 0 };
    byGame[e.gameId].played += 1;
    if (e.result === "win") byGame[e.gameId].wins += 1;
    if (e.result === "loss") byGame[e.gameId].losses += 1;
    if (e.result === "draw") byGame[e.gameId].draws += 1;
  }
  return { total: entries.length, wins, losses, draws, byGame, entries };
}

export function clearLocalArchive() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}
