import React from "react";

export const metadata = {
  title: "Fair Play & Community Rules — Parlor",
  description: "Community conduct, fair-play rules, anti-cheat standards, and player-hosted tournament policies.",
};

export default function RulesPage() {
  const sections = [
    {
      title: "1. Fair Play & Anti-Cheat",
      bullets: [
        "Do not use external engines, bots, or scripts during live multiplayer or rated matches.",
        "All online multiplayer moves are validated on the authoritative game server. Submitting forged state or duplicate actions is blocked automatically.",
        "Engine-verified tournament match results are immutable and cannot be altered manually by hosts or players.",
      ],
    },
    {
      title: "2. Player-Hosted Tournament Policy",
      bullets: [
        "Any registered player may create and host free-entry tournaments.",
        "Hosts must clearly state rules, schedules, and tiebreakers before locking brackets.",
        "A host cannot decide a dispute in a match where they are a player — disputes involving the host require mutual agreement or verified engine match logs.",
        "Important actions (starts, forfeits, rulings, cancellations) are recorded in an immutable tournament audit log.",
      ],
    },
    {
      title: "3. Respectful Conduct",
      bullets: [
        "Keep room chat and tournament announcements welcoming and free of harassment, slurs, or spam.",
        "Players may block or report abusive users and unfair host conduct directly from profile and tournament pages.",
      ],
    },
    {
      title: "4. Non-Real-Money Games",
      bullets: [
        "Parlor does not support gambling, cash deposits, real-money wagering, or paid tournament entry fees.",
        "Games such as Blackjack 21 and Backgammon doubling cubes use virtual points only.",
      ],
    },
  ];

  return (
    <div className="editorial-container pt-10 sm:pt-14 pb-16 max-w-3xl space-y-8">
      <div>
        <p className="type-mono-xs text-[var(--fg-subtle)]">COMMUNITY STANDARDS</p>
        <h1 className="type-display-sans mt-2">Fair Play & Rules</h1>
        <p className="type-caption text-[var(--fg-muted)] mt-2">Last updated: December 2026</p>
      </div>

      <div className="space-y-6">
        {sections.map((s) => (
          <section key={s.title} className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-5 space-y-2.5">
            <h2 className="type-title-sm">{s.title}</h2>
            <ul className="list-disc pl-5 space-y-1.5 type-body-sm text-[var(--fg-muted)]">
              {s.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
