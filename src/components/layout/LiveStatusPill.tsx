"use client";

import React from "react";
import { cx } from "@/components/design-system";
import type { RealtimeFeedStatus } from "@/lib/socket/client";

export function LiveStatusPill({
  status,
  label,
  className,
}: {
  status: RealtimeFeedStatus;
  label?: string;
  className?: string;
}) {
  const dotCls =
    status === "live"
      ? "bg-[#4d7c58]"
      : status === "connecting"
        ? "bg-[#d4a63a] animate-pulse"
        : "bg-[#87867f]";
  const text =
    label || (status === "live" ? "LIVE" : status === "connecting" ? "SYNCING" : "AUTO-SYNC");

  return (
    <span
      title={
        status === "live"
          ? "Connected to real-time updates (zero refresh needed)"
          : status === "connecting"
            ? "Connecting to live updates..."
            : "Automatic refresh active on focus"
      }
      className={cx(
        "inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-[var(--bg-card)] border border-[var(--line)] type-mono-xs text-[var(--fg-muted)] whitespace-nowrap",
        className
      )}
    >
      <span className={cx("w-1.5 h-1.5 rounded-full shrink-0", dotCls)} />
      <span>{text}</span>
    </span>
  );
}
