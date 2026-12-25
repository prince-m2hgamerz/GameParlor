import React from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck, Trophy, Users, Gamepad2 } from "lucide-react";
import { CATEGORY_LIST, GAMES_LIST } from "@/games/registry";

export const metadata = {
  title: "About — Parlor",
  description: "About Parlor: 37 classic, troll & arcade games, real-time multiplayer, and zero-admin player-hosted tournaments.",
};

export default function AboutPage() {
  return (
    <div className="editorial-container pt-10 sm:pt-14 pb-16 max-w-4xl space-y-10">
      <div className="space-y-3">
        <p className="type-mono-xs text-[var(--fg-subtle)]">ABOUT PARLOR</p>
        <h1 className="type-display-sans">One calm home for classic and arcade play.</h1>
        <p className="type-body text-[var(--fg-muted)] max-w-2xl">
          Parlor brings {GAMES_LIST.length} playable games across {CATEGORY_LIST.length} categories into one fast, mobile-first platform built by M2H Web Solution — free to play, no ads cluttering boards, and zero real-money wagering.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[
          { icon: Gamepad2, title: `${GAMES_LIST.length} Playable Games`, desc: "Board classics, strategy duels, puzzles, arcade favorites, card games, word/math sprints, and Level Bihar." },
          { icon: Users, title: "Live Multiplayer Rooms", desc: "Real-time 2–4 player rooms with private codes, matchmaking, reconnection handling, and spectators." },
          { icon: Trophy, title: "Player-Hosted Tournaments", desc: "Any registered player can host brackets across 7 formats with no admin approval queue." },
          { icon: ShieldCheck, title: "Server-Verified Fair Play", desc: "Online moves and tournament outcomes are validated server-side with immutable audit histories." },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-5 space-y-2">
            <Icon className="w-5 h-5 text-[var(--fg-ink)]" />
            <h2 className="type-title-sm">{title}</h2>
            <p className="type-caption text-[var(--fg-muted)]">{desc}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 pt-2">
        <Link href="/games" className="h-9 px-5 rounded-[10px] bg-[var(--fg-ink)] text-[var(--bg-canvas)] inline-flex items-center gap-2 type-body-sm">
          Explore Games <ArrowRight className="w-4 h-4" />
        </Link>
        <Link href="/tournaments" className="h-9 px-5 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] inline-flex items-center gap-2 type-body-sm">
          Browse Tournaments
        </Link>
      </div>
    </div>
  );
}
