import React from "react";

export const metadata = {
  title: "Privacy Policy — Parlor",
  description: "How Parlor handles authentication, profiles, match records, and player privacy.",
};

export default function PrivacyPage() {
  return (
    <div className="editorial-container pt-10 sm:pt-14 pb-16 max-w-3xl space-y-6">
      <div>
        <p className="type-mono-xs text-[var(--fg-subtle)]">LEGAL</p>
        <h1 className="type-display-sans mt-2">Privacy Policy</h1>
        <p className="type-caption text-[var(--fg-muted)] mt-2">Effective: December 2026 · Operated by M2H Web Solution</p>
      </div>

      {[
        ["What we collect", "When you sign up with Email or Google via Firebase Authentication, we store your display name, username, avatar URL, optional bio, game statistics, Elo ratings, match history, and tournament records in Cloud Firestore. Account email addresses stay in private owner-only records and are never exposed publicly."],
        ["Guest play", "Guest sessions use a random local identifier stored in your browser so you can play unrated local/online games without providing personal details."],
        ["Local preferences", "Theme, audio mute, best scores for solo arcade games, and accessibility preferences are stored locally in your browser via localStorage."],
        ["Visibility & controls", "You can control public profile visibility and game invite settings anytime inside Settings. We never sell personal data or run third-party ad trackers."],
        ["Data deletion", "To request deletion of your account and associated records, email support@m2hwebsolution.in from your registered email address."],
      ].map(([title, body]) => (
        <section key={title} className="border-t border-[var(--line)] pt-5 space-y-2">
          <h2 className="type-title-sm">{title}</h2>
          <p className="type-body-sm text-[var(--fg-muted)]">{body}</p>
        </section>
      ))}
    </div>
  );
}
