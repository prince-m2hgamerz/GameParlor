"use client";

import React, { useEffect } from "react";
import { useAuthStore } from "@/stores/authStore";
import { useSettingsStore } from "@/stores/settingsStore";

export function AppProviders({ children }: { children: React.ReactNode }) {
  const initAuth = useAuthStore((s) => s.init);
  const theme = useSettingsStore((s) => s.theme);
  const highContrast = useSettingsStore((s) => s.highContrast);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);

  useEffect(() => {
    return initAuth();
  }, [initAuth]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.contrast = highContrast ? "high" : "normal";
    if (reducedMotion) {
      root.classList.add("reduced-motion");
    } else {
      root.classList.remove("reduced-motion");
    }
  }, [theme, highContrast, reducedMotion]);

  return <>{children}</>;
}
