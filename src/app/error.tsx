"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[parlor-error]", error);
  }, [error]);

  return (
    <div className="editorial-container py-24 max-w-lg text-center space-y-5">
      <p className="type-mono-xs text-[#b94a3e]">SOMETHING WENT WRONG</p>
      <h1 className="type-heading-xl">We hit a snag.</h1>
      <p className="type-body-sm text-[var(--fg-muted)]">
        {error?.message || "An unexpected error occurred. Try reloading this page."}
      </p>
      <div className="flex flex-wrap justify-center gap-2.5 pt-2">
        <button
          type="button"
          onClick={() => reset()}
          className="h-9 px-5 rounded-[10px] bg-[var(--fg-ink)] text-[var(--bg-canvas)] inline-flex items-center gap-1.5 type-body-sm cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" /> Try again
        </button>
        <Link href="/" className="h-9 px-5 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] inline-flex items-center type-body-sm">
          Go home
        </Link>
      </div>
    </div>
  );
}
