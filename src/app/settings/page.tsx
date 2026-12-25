"use client";

import React, { useEffect, useState } from "react";
import { useSettingsStore } from "@/stores/settingsStore";
import { useAuthStore } from "@/stores/authStore";
import { clearLocalArchive } from "@/lib/local-archive";
import { Button } from "@/components/design-system";

export default function SettingsPage() {
  const s = useSettingsStore();
  const user = useAuthStore((st) => st.user);
  const getIdToken = useAuthStore((st) => st.getIdToken);
  const guestName = useAuthStore((st) => st.guestLocalName);
  const setGuestName = useAuthStore((st) => st.setGuestName);
  const [archiveCleared, setArchiveCleared] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  // Sync via same-origin server API (/api/settings) so ad blockers never kill Firestore WebChannel
  useEffect(() => {
    if (!user) return;
    let active = true;
    const t = window.setTimeout(async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const res = await fetch("/api/settings", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            soundMuted: s.soundMuted,
            theme: s.theme,
            highContrast: s.highContrast,
            reducedMotion: s.reducedMotion,
            language: s.language,
            showLegalHints: s.showLegalHints,
            notificationsEnabled: s.notificationsEnabled,
            privacyProfilePublic: s.privacyProfilePublic,
            privacyAllowInvites: s.privacyAllowInvites,
          }),
        });
        if (active && res.ok) {
          setSyncStatus("SAVED");
          window.setTimeout(() => {
            if (active) setSyncStatus(null);
          }, 1500);
        }
      } catch {
        // silent offline fallback; local zustand persistence stays active
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [
    user,
    getIdToken,
    s.soundMuted,
    s.theme,
    s.highContrast,
    s.reducedMotion,
    s.language,
    s.showLegalHints,
    s.notificationsEnabled,
    s.privacyProfilePublic,
    s.privacyAllowInvites,
  ]);

  return (
    <div className="editorial-container pt-10 sm:pt-14 pb-16">
      <div className="max-w-xl">
        <div className="flex items-end justify-between gap-2 mb-8">
          <div>
            <p className="type-mono-xs text-[var(--fg-subtle)] mb-1">ACCOUNT & PLAY</p>
            <h1 className="type-heading-xl">Settings</h1>
          </div>
          {syncStatus && <span className="type-mono-xs text-[#4f7c58] animate-fade-in">{syncStatus}</span>}
        </div>

        <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
          <div className="py-4 flex flex-wrap items-center justify-between gap-4">
            <h2 className="type-title-sm">Nickname</h2>
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              className="w-44 h-9 px-3 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line)] type-body-sm"
            />
          </div>

          <div className="py-4 flex flex-wrap items-center justify-between gap-4">
            <h2 className="type-title-sm">Theme</h2>
            <div className="flex gap-2">
              <Button variant={s.theme === "light" ? "primary" : "secondary"} onClick={() => s.setTheme("light")}>
                Ivory
              </Button>
              <Button variant={s.theme === "dark" ? "primary" : "secondary"} onClick={() => s.setTheme("dark")}>
                Ink
              </Button>
            </div>
          </div>

          <div className="py-4 flex items-center justify-between gap-4">
            <h2 className="type-title-sm">Sound</h2>
            <Button variant={s.soundMuted ? "secondary" : "primary"} onClick={s.toggleSound}>
              {s.soundMuted ? "Off" : "On"}
            </Button>
          </div>

          <div className="py-4 flex items-center justify-between gap-4">
            <h2 className="type-title-sm">Move hints</h2>
            <input
              type="checkbox"
              checked={s.showLegalHints}
              onChange={(e) => s.setShowLegalHints(e.target.checked)}
              className="w-4 h-4 accent-[#141413]"
            />
          </div>

          <div className="py-4 flex items-center justify-between gap-4">
            <h2 className="type-title-sm">High contrast</h2>
            <input
              type="checkbox"
              checked={s.highContrast}
              onChange={(e) => s.setHighContrast(e.target.checked)}
              className="w-4 h-4 accent-[#141413]"
            />
          </div>

          <div className="py-4 flex items-center justify-between gap-4">
            <h2 className="type-title-sm">Reduced motion</h2>
            <input
              type="checkbox"
              checked={s.reducedMotion}
              onChange={(e) => s.setReducedMotion(e.target.checked)}
              className="w-4 h-4 accent-[#141413]"
            />
          </div>

          <div className="py-4 flex items-center justify-between gap-4">
            <h2 className="type-title-sm">Notifications</h2>
            <input
              type="checkbox"
              checked={s.notificationsEnabled}
              onChange={(e) => s.setNotificationsEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#141413]"
            />
          </div>

          <div className="py-4 flex items-center justify-between gap-4">
            <h2 className="type-title-sm">Public profile</h2>
            <input
              type="checkbox"
              checked={s.privacyProfilePublic}
              onChange={(e) => s.setPrivacyProfilePublic(e.target.checked)}
              className="w-4 h-4 accent-[#141413]"
            />
          </div>

          <div className="py-4 flex items-center justify-between gap-4">
            <h2 className="type-title-sm">Allow invites</h2>
            <input
              type="checkbox"
              checked={s.privacyAllowInvites}
              onChange={(e) => s.setPrivacyAllowInvites(e.target.checked)}
              className="w-4 h-4 accent-[#141413]"
            />
          </div>

          <div className="py-4 flex flex-wrap items-center justify-between gap-4">
            <h2 className="type-title-sm">Local match history</h2>
            <Button
              variant="secondary"
              onClick={() => {
                clearLocalArchive();
                setArchiveCleared(true);
              }}
            >
              {archiveCleared ? "Cleared" : "Clear"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
