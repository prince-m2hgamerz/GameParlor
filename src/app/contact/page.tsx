import React from "react";
import Link from "next/link";
import { Mail, Flag, BookOpen } from "lucide-react";

export const metadata = {
  title: "Contact & Support — Parlor",
  description: "Reach the Parlor team at M2H Web Solution for bug reports, feedback, or privacy requests.",
};

export default function ContactPage() {
  return (
    <div className="editorial-container pt-10 sm:pt-14 pb-16 max-w-3xl space-y-8">
      <div>
        <p className="type-mono-xs text-[var(--fg-subtle)]">SUPPORT</p>
        <h1 className="type-display-sans mt-2">Contact & Support</h1>
        <p className="type-body-sm text-[var(--fg-muted)] mt-2">
          Questions, bug reports, accessibility feedback, or account requests.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <a
          href="mailto:support@m2hwebsolution.in"
          className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] hover:border-[var(--fg-ink)] p-5 space-y-2 transition-colors"
        >
          <Mail className="w-5 h-5" />
          <h2 className="type-title-sm">Email Support</h2>
          <p className="type-caption text-[var(--fg-muted)] break-all">support@m2hwebsolution.in</p>
        </a>

        <Link
          href="/tournaments"
          className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] hover:border-[var(--fg-ink)] p-5 space-y-2 transition-colors"
        >
          <Flag className="w-5 h-5" />
          <h2 className="type-title-sm">Tournament Conduct</h2>
          <p className="type-caption text-[var(--fg-muted)]">Report disputes or host conduct inside the tournament page.</p>
        </Link>

        <Link
          href="/rules"
          className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] hover:border-[var(--fg-ink)] p-5 space-y-2 transition-colors"
        >
          <BookOpen className="w-5 h-5" />
          <h2 className="type-title-sm">Fair Play Guide</h2>
          <p className="type-caption text-[var(--fg-muted)]">Review platform rules and server verification policies.</p>
        </Link>
      </div>
    </div>
  );
}
