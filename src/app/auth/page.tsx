"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Dices,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { generateGuestName } from "@/lib/guest-names";
import { Button, cx } from "@/components/design-system";

type AuthMode = "signin" | "signup" | "reset";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.51 5.51 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.57-5.15 3.57-8.66z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.57.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
      />
    </svg>
  );
}

function cleanAuthError(raw: string): string {
  return raw
    .replace(/^Firebase:\s*/i, "")
    .replace(/\s*\(auth\/[^)]+\)\.?$/i, "")
    .trim();
}

function AuthPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next") || "";
  const safeNext = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/dashboard";
  const initialMode = searchParams.get("mode") === "signup" ? "signup" : "signin";

  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const loading = useAuthStore((s) => s.loading);
  const configured = useAuthStore((s) => s.configured);
  const error = useAuthStore((s) => s.error);
  const guestLocalName = useAuthStore((s) => s.guestLocalName);
  const setGuestName = useAuthStore((s) => s.setGuestName);
  const signInEmail = useAuthStore((s) => s.signInEmail);
  const signUpEmail = useAuthStore((s) => s.signUpEmail);
  const signInGoogle = useAuthStore((s) => s.signInGoogle);
  const signInGuest = useAuthStore((s) => s.signInGuest);
  const resetPassword = useAuthStore((s) => s.resetPassword);
  const signOut = useAuthStore((s) => s.signOut);
  const clearError = useAuthStore((s) => s.clearError);

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [guestDraft, setGuestDraft] = useState(guestLocalName);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);

  useEffect(() => {
    setGuestDraft(guestLocalName);
  }, [guestLocalName]);

  function switchMode(next: AuthMode) {
    clearError();
    setInfo(null);
    setMode(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    clearError();
    setInfo(null);
    setSubmitting(true);
    try {
      if (mode === "signin") {
        await signInEmail(email.trim(), password);
        router.push(safeNext);
      } else if (mode === "signup") {
        const cleanHandle = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
        await signUpEmail(email.trim(), password, displayName.trim(), cleanHandle);
        router.push(safeNext);
      } else {
        await resetPassword(email.trim());
        setInfo("Password reset instructions have been sent to your email.");
      }
    } catch {
      // handled in authStore.error
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    clearError();
    setInfo(null);
    setGoogleLoading(true);
    try {
      await signInGoogle();
      router.push(safeNext);
    } catch {
      // handled in authStore.error
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleGuest() {
    clearError();
    setInfo(null);
    const cleaned = guestDraft.trim().slice(0, 24) || generateGuestName();
    setGuestName(cleaned);
    setGuestLoading(true);
    try {
      await signInGuest();
      router.push(rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/play");
    } finally {
      setGuestLoading(false);
    }
  }

  function handleRerollGuest() {
    const fresh = generateGuestName();
    setGuestDraft(fresh);
    setGuestName(fresh);
  }

  if (user && !user.isAnonymous) {
    const name = profile?.displayName || user.displayName || "Parlor Player";
    const initial = name.charAt(0).toUpperCase();
    return (
      <div className="editorial-container py-12 sm:py-16 max-w-xl">
        <div className="rounded-[16px] bg-[var(--bg-card)] border border-[var(--line)] p-6 sm:p-8 text-center space-y-5 animate-fade-in">
          <div className="w-14 h-14 rounded-full bg-[var(--fg-ink)] text-[var(--bg-canvas)] type-heading-md flex items-center justify-center mx-auto">
            {initial}
          </div>
          <div>
            <p className="type-mono-xs text-[var(--fg-subtle)]">SIGNED IN</p>
            <h1 className="type-heading-lg mt-1">{name}</h1>
            <p className="type-caption text-[var(--fg-muted)] mt-1">
              @{profile?.username || "player"} · {user.email}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 justify-center pt-1">
            <Button variant="primary" onClick={() => router.push("/dashboard")}>
              Player Dashboard <ArrowRight className="w-4 h-4" />
            </Button>
            <Button variant="secondary" onClick={() => router.push("/tournaments")}>
              Tournaments
            </Button>
            <Button variant="small" onClick={() => signOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="editorial-container py-8 sm:py-12">
      <div className="max-w-[460px] mx-auto space-y-5">
        {/* Compact Centered Header */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--bg-card)] border border-[var(--line)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--fg-ink)]" />
            <span className="type-mono-xs text-[var(--fg-ink)]">PARLOR · PLAYER ACCOUNT</span>
          </div>
          <h1 className="type-heading-xl">
            Enter the parlor.{" "}
            <span className="font-serif italic font-normal">Keep your record.</span>
          </h1>
          <p className="type-body-sm text-[var(--fg-muted)]">
            One account across all 37 games, multiplayer rooms, and brackets.
          </p>
        </div>

        {/* Forms stack */}
        <div className="space-y-4">
          {/* Primary Auth Card */}
          <div className="rounded-[16px] bg-[var(--bg-card)] border border-[var(--line)] p-5 sm:p-7 space-y-5">
            {mode !== "reset" ? (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 p-1 rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--line)]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signin"}
                  onClick={() => switchMode("signin")}
                  className={cx(
                    "h-9 rounded-[9px] type-caption font-medium transition-all cursor-pointer",
                    mode === "signin"
                      ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] shadow-xs"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
                  )}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signup"}
                  onClick={() => switchMode("signup")}
                  className={cx(
                    "h-9 rounded-[9px] type-caption font-medium transition-all cursor-pointer",
                    mode === "signup"
                      ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] shadow-xs"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
                  )}
                >
                  Create account
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 pb-1 border-b border-[var(--line)]">
                <div>
                  <h2 className="type-title-sm">Reset password</h2>
                  <p className="type-micro text-[var(--fg-muted)]">We will email a secure reset link.</p>
                </div>
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="type-caption font-medium text-[var(--fg-muted)] hover:text-[var(--fg-ink)] cursor-pointer"
                >
                  Back to sign in
                </button>
              </div>
            )}

            {!configured && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-[10px] bg-[var(--bg-strong)] border border-[var(--line-strong)] type-caption text-[var(--fg-muted)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--fg-ink)]" />
                <span>
                  Cloud account auth is unavailable without Firebase keys. Use guest play below to join tables immediately.
                </span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-[10px] border border-[#b94a3e]/40 bg-[#b94a3e]/10 type-caption text-[#b94a3e]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{cleanAuthError(error)}</span>
              </div>
            )}

            {info && (
              <div
                role="status"
                className="flex items-start gap-2.5 p-3.5 rounded-[10px] border border-[#4f7c58]/40 bg-[#4f7c58]/10 type-caption text-[#3b6143] dark:text-[#86be90]"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{info}</span>
              </div>
            )}

            {mode !== "reset" && (
              <>
                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={!configured || loading || googleLoading || submitting}
                  className="w-full h-11 px-4 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--bg-strong)]/40 disabled:opacity-50 inline-flex items-center justify-center gap-2.5 type-body-sm font-medium text-[var(--fg-ink)] cursor-pointer transition-colors"
                >
                  <GoogleMark />
                  <span>{googleLoading ? "Connecting to Google..." : "Continue with Google"}</span>
                </button>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-1 border-t border-[var(--line)]" />
                  <span className="px-3 type-mono-xs text-[var(--fg-subtle)]">OR WITH EMAIL</span>
                  <div className="flex-1 border-t border-[var(--line)]" />
                </div>
              </>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signup" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="auth-display-name" className="block type-caption-strong mb-1.5">
                      Display name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[var(--fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-display-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={32}
                        autoComplete="name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Alex Mercer"
                        className="w-full h-11 pl-9 pr-3 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)] focus:border-[var(--line-strong)] type-body-sm outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="auth-username" className="block type-caption-strong mb-1.5">
                      Username
                    </label>
                    <div className="relative">
                      <span className="type-mono-xs text-[var(--fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                        @
                      </span>
                      <input
                        id="auth-username"
                        type="text"
                        required
                        minLength={3}
                        maxLength={20}
                        pattern="[a-z0-9_]{3,20}"
                        autoComplete="username"
                        value={username}
                        onChange={(e) =>
                          setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))
                        }
                        placeholder="alex_parlor"
                        className="w-full h-11 pl-7 pr-3 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)] focus:border-[var(--line-strong)] type-body-sm outline-none transition-colors"
                      />
                    </div>
                    <p className="type-micro text-[var(--fg-subtle)] mt-1">3–20 letters, numbers or _</p>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block type-caption-strong mb-1.5">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 pl-9 pr-3 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)] focus:border-[var(--line-strong)] type-body-sm outline-none transition-colors"
                  />
                </div>
              </div>

              {mode !== "reset" && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="auth-password" className="type-caption-strong">
                      Password
                    </label>
                    {mode === "signin" && (
                      <button
                        type="button"
                        onClick={() => switchMode("reset")}
                        className="type-micro font-medium text-[var(--fg-muted)] hover:text-[var(--fg-ink)] cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete={mode === "signup" ? "new-password" : "current-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === "signup" ? "At least 6 characters" : "Enter your password"}
                      className="w-full h-11 pl-9 pr-11 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)] focus:border-[var(--line-strong)] type-body-sm outline-none transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="h-9 w-9 rounded-[8px] absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--fg-ink)] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                disabled={!configured || submitting || googleLoading}
                className="w-full h-11"
              >
                {submitting
                  ? "Please wait..."
                  : mode === "signin"
                    ? "Sign in"
                    : mode === "signup"
                      ? "Create Parlor Account"
                      : "Send Reset Link"}
              </Button>
            </form>
          </div>

          {/* Instant Guest Play Card */}
          <div className="rounded-[16px] bg-[var(--bg-card)] border border-[var(--line)] p-5 sm:p-6 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="type-title-sm">Jump right in as a guest</h2>
                <p className="type-micro text-[var(--fg-muted)] mt-0.5">
                  Play public matchmaking, private rooms, and solo AI without registering.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-[4px] bg-[var(--bg-strong)] border border-[var(--line)] type-mono-xs text-[var(--fg-ink)]">
                INSTANT PLAY
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <label htmlFor="guest-alias" className="sr-only">
                  Guest display name
                </label>
                <input
                  id="guest-alias"
                  type="text"
                  maxLength={24}
                  value={guestDraft}
                  onChange={(e) => setGuestDraft(e.target.value)}
                  onBlur={() => {
                    if (guestDraft.trim()) setGuestName(guestDraft.trim());
                  }}
                  placeholder="Guest nickname"
                  className="w-full h-11 pl-3.5 pr-11 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)] focus:border-[var(--line-strong)] type-body-sm outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={handleRerollGuest}
                  title="Generate another random name"
                  aria-label="Generate random guest name"
                  className="h-9 w-9 rounded-[8px] absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg-ink)] hover:bg-[var(--bg-strong)] cursor-pointer transition-colors"
                >
                  <Dices className="w-4 h-4" />
                </button>
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={handleGuest}
                disabled={guestLoading || submitting}
                className="h-11 sm:px-5 shrink-0"
              >
                {guestLoading ? "Entering..." : "Play as Guest"}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="editorial-container py-12 max-w-[460px]">
          <div className="h-[460px] rounded-[16px] bg-[var(--bg-card)] border border-[var(--line)] animate-pulse" />
        </div>
      }
    >
      <AuthPageContent />
    </Suspense>
  );
}
