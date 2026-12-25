import React from "react";

export const metadata = {
  title: "Terms of Service — Parlor",
  description: "Terms of use for Parlor games, online rooms, and player-hosted tournaments.",
};

export default function TermsPage() {
  return (
    <div className="editorial-container pt-10 sm:pt-14 pb-16 max-w-3xl space-y-6">
      <div>
        <p className="type-mono-xs text-[var(--fg-subtle)]">LEGAL</p>
        <h1 className="type-display-sans mt-2">Terms of Service</h1>
        <p className="type-caption text-[var(--fg-muted)] mt-2">Effective: December 2026 · Operated by M2H Web Solution</p>
      </div>

      {[
        ["Platform access", "Parlor is provided free of charge for personal, non-commercial entertainment. By playing or creating an account, you agree to follow our Fair Play & Community Rules."],
        ["No gambling or cash wagering", "All games and tournaments on Parlor are free-to-play and use virtual points only. Real-money gambling, betting, or unauthorized paid entry fees are strictly prohibited."],
        ["Player-hosted tournaments", "Tournaments are created, scheduled, and hosted by independent players. M2H Web Solution does not sponsor or adjudicate player-hosted prizes. Any disputes in player-hosted events follow the platform's host-review, mutual-agreement, and engine-verification policies."],
        ["User content", "You are responsible for text, images, and announcements you upload to profiles, rooms, or tournaments. Do not upload unlawful, copyrighted, or abusive content."],
        ["Service availability", "We strive for high uptime across games and multiplayer servers, though features and game rosters may evolve over time without prior notice."],
      ].map(([title, body]) => (
        <section key={title} className="border-t border-[var(--line)] pt-5 space-y-2">
          <h2 className="type-title-sm">{title}</h2>
          <p className="type-body-sm text-[var(--fg-muted)]">{body}</p>
        </section>
      ))}
    </div>
  );
}
