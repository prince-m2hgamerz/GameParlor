import React from "react";
import Link from "next/link";
import { ArrowLeft, Gamepad2, Trophy } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="editorial-container py-24 max-w-lg text-center space-y-5">
      <p className="type-mono-xs text-[var(--fg-subtle)]">404 · PAGE NOT FOUND</p>
      <h1 className="type-display-sans">Off the board.</h1>
      <p className="type-body-sm text-[var(--fg-muted)]">
        That page moved or does not exist. Jump back into a game or browse live brackets.
      </p>
      <div className="flex flex-wrap justify-center gap-2.5 pt-2">
        <Link href="/" className="h-9 px-5 rounded-[10px] bg-[var(--fg-ink)] text-[var(--bg-canvas)] inline-flex items-center gap-1.5 type-body-sm">
          <ArrowLeft className="w-4 h-4" /> Home
        </Link>
        <Link href="/games" className="h-9 px-5 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] inline-flex items-center gap-1.5 type-body-sm">
          <Gamepad2 className="w-4 h-4" /> Games
        </Link>
        <Link href="/tournaments" className="h-9 px-5 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] inline-flex items-center gap-1.5 type-body-sm">
          <Trophy className="w-4 h-4" /> Tournaments
        </Link>
      </div>
    </div>
  );
}
