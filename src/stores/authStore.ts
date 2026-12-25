"use client";

import { create } from "zustand";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signInAnonymously,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { getFirebaseAuth, isFirebaseClientConfigured } from "@/lib/firebase/client";
import { broadcastSync } from "@/hooks/useRealtimeSync";
import { generateGuestName, isGenericGuestName } from "@/lib/guest-names";
import type { GameSlug } from "@/games/types";

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  xp: number;
  level: number;
  favoriteGames: GameSlug[];
  privacyProfilePublic: boolean;
  privacyAllowInvites: boolean;
  isAnonymous: boolean;
}

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  guestLocalId: string;
  guestLocalName: string;
  loading: boolean;
  configured: boolean;
  error: string | null;
  init: () => () => void;
  setGuestName: (name: string) => void;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string, displayName: string, username: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signInGuest: (displayName?: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  refreshProfile: () => Promise<void>;
  clearError: () => void;
}

function getOrCreateGuestId(): string {
  if (typeof window === "undefined") return "guest-server";
  const existing = window.localStorage.getItem("parlor-guest-id");
  if (existing) return existing;
  const created = `guest_${Math.random().toString(36).slice(2, 10)}`;
  window.localStorage.setItem("parlor-guest-id", created);
  return created;
}

function getStoredGuestName(guestId?: string): string {
  if (typeof window === "undefined") return generateGuestName(guestId);
  const existing = window.localStorage.getItem("parlor-guest-name");
  if (!isGenericGuestName(existing)) return existing!;
  const generated = generateGuestName(guestId);
  window.localStorage.setItem("parlor-guest-name", generated);
  return generated;
}

function sanitizeUsername(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 18);
  return cleaned.length >= 3 ? cleaned : `player_${Math.random().toString(36).slice(2, 6)}`;
}

async function ensureUserDocs(
  user: User,
  preferredName?: string,
  preferredUsername?: string
): Promise<UserProfile> {
  const fallbackGuest = user.isAnonymous ? generateGuestName(user.uid) : "Player";
  const candidate = preferredName || user.displayName;
  const rawName = (!isGenericGuestName(candidate) ? candidate! : fallbackGuest).trim();
  const displayName = (rawName.length >= 2 ? rawName : `${rawName}_`).slice(0, 32);
  const username = sanitizeUsername(preferredUsername || `${displayName}_${user.uid.slice(0, 4)}`);
  const safeAvatarUrl = user.photoURL && user.photoURL.startsWith("https://") ? user.photoURL : "";

  // Use same-origin server API (/api/auth/profile) so ad blockers cannot break
  // Firestore WebChannel Listen streams with ERR_BLOCKED_BY_CLIENT.
  try {
    const token = await user.getIdToken();
    const res = await fetch("/api/auth/profile", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        displayName,
        username,
        photoURL: safeAvatarUrl || null,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.profile) return data.profile as UserProfile;
    }
  } catch (err) {
    console.warn("[auth] Profile sync request failed:", err);
  }

  return {
    uid: user.uid,
    username,
    displayName,
    bio: "",
    avatarUrl: safeAvatarUrl,
    xp: 0,
    level: 1,
    favoriteGames: [],
    privacyProfilePublic: true,
    privacyAllowInvites: true,
    isAnonymous: user.isAnonymous,
  };
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  guestLocalId: "guest-init",
  guestLocalName: "Player",
  loading: true,
  configured: isFirebaseClientConfigured,
  error: null,

  init: () => {
    const guestId = getOrCreateGuestId();
    set({
      guestLocalId: guestId,
      guestLocalName: getStoredGuestName(guestId),
    });
    const auth = getFirebaseAuth();
    if (!auth) {
      set({ loading: false, configured: false });
      return () => undefined;
    }
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const profile = await ensureUserDocs(user);
          set({ user, profile, loading: false, error: null });
          broadcastSync("profile");
        } catch {
          set({ user, profile: null, loading: false });
        }
      } else {
        set({ user: null, profile: null, loading: false });
        broadcastSync("profile");
      }
    });
    return unsub;
  },

  setGuestName: (name) => {
    const safe = name.trim().slice(0, 24) || generateGuestName(get().guestLocalId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("parlor-guest-name", safe);
    }
    set({ guestLocalName: safe });
    broadcastSync("profile");
  },

  signInEmail: async (email, password) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error("Firebase authentication is not configured yet.");
    set({ error: null });
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign-in failed.";
      set({ error: msg });
      throw err;
    }
  },

  signUpEmail: async (email, password, displayName, username) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error("Firebase authentication is not configured yet.");
    set({ error: null });
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 32) });
      const profile = await ensureUserDocs(cred.user, displayName, username);
      set({ user: cred.user, profile });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Account creation failed.";
      set({ error: msg });
      throw err;
    }
  },

  signInGoogle: async () => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error("Firebase authentication is not configured yet.");
    set({ error: null });
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Google sign-in failed.";
      set({ error: msg });
      throw err;
    }
  },

  signInGuest: async (displayName) => {
    const auth = getFirebaseAuth();
    if (displayName) get().setGuestName(displayName);
    if (!auth) return;
    set({ error: null });
    try {
      const cred = await signInAnonymously(auth);
      if (displayName) {
        await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 24) });
      }
      const profile = await ensureUserDocs(cred.user, displayName || get().guestLocalName);
      set({ user: cred.user, profile });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Guest sign-in failed.";
      set({ error: msg });
      throw err;
    }
  },

  resetPassword: async (email) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error("Firebase authentication is not configured yet.");
    set({ error: null });
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not send password reset email.";
      set({ error: msg });
      throw err;
    }
  },

  signOut: async () => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    await firebaseSignOut(auth);
    set({ user: null, profile: null });
  },

  getIdToken: async () => {
    const u = get().user;
    if (!u) return null;
    try {
      return await u.getIdToken();
    } catch {
      return null;
    }
  },

  refreshProfile: async () => {
    const u = get().user;
    if (!u) return;
    const profile = await ensureUserDocs(u);
    set({ profile });
    broadcastSync("profile");
  },

  clearError: () => set({ error: null }),
}));
