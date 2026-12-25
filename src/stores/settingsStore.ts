"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface SettingsState {
  soundMuted: boolean;
  theme: "light" | "dark";
  highContrast: boolean;
  reducedMotion: boolean;
  language: string;
  showLegalHints: boolean;
  notificationsEnabled: boolean;
  privacyProfilePublic: boolean;
  privacyAllowInvites: boolean;
  toggleSound: () => void;
  setTheme: (theme: "light" | "dark") => void;
  setHighContrast: (v: boolean) => void;
  setReducedMotion: (v: boolean) => void;
  setLanguage: (lang: string) => void;
  setShowLegalHints: (v: boolean) => void;
  setNotificationsEnabled: (v: boolean) => void;
  setPrivacyProfilePublic: (v: boolean) => void;
  setPrivacyAllowInvites: (v: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      soundMuted: false,
      theme: "light",
      highContrast: false,
      reducedMotion: false,
      language: "en",
      showLegalHints: true,
      notificationsEnabled: true,
      privacyProfilePublic: true,
      privacyAllowInvites: true,
      toggleSound: () => set((s) => ({ soundMuted: !s.soundMuted })),
      setTheme: (theme) => set({ theme }),
      setHighContrast: (highContrast) => set({ highContrast }),
      setReducedMotion: (reducedMotion) => set({ reducedMotion }),
      setLanguage: (language) => set({ language }),
      setShowLegalHints: (showLegalHints) => set({ showLegalHints }),
      setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
      setPrivacyProfilePublic: (privacyProfilePublic) => set({ privacyProfilePublic }),
      setPrivacyAllowInvites: (privacyAllowInvites) => set({ privacyAllowInvites }),
    }),
    { name: "parlor-settings-v1" }
  )
);
