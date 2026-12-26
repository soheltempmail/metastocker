import * as React from "react";

export interface UserSession {
  id: string;
  email: string;
  tier: string;
  lastName?: string;
  image?: string;
}

export interface AuthSession {
  token: string;
  user: UserSession;
}

// Session storage keys & constants
const STORAGE_KEY = "taggen_auth_session";
const COOKIE_NAME = "taggen_session";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days in seconds

// In-memory session cache for fast sub-millisecond synchronous reads
let cachedSession: AuthSession | null = null;
let isCacheLoaded = false;

// Check if running on client side
function isClient(): boolean {
  return typeof window !== "undefined";
}

// Safe localStorage access
function safeLocalStorage(): Storage | null {
  if (!isClient()) return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// Check if current connection is HTTPS
function isSecureConnection(): boolean {
  if (!isClient()) return false;
  return window.location.protocol === "https:";
}

// Get session from localStorage (client-side)
export function getSessionFromLocalStorage(): AuthSession | null {
  if (!isClient()) return null;
  const stored = safeLocalStorage()?.getItem(STORAGE_KEY);
  if (!stored) return null;

  try {
    const parsed = JSON.parse(stored) as AuthSession;
    if (parsed?.token && parsed?.user) {
      cachedSession = parsed;
      isCacheLoaded = true;
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

// Set session in localStorage (client-side)
export function saveSessionToLocalStorage(session: AuthSession): void {
  if (!isClient()) return;
  cachedSession = session;
  isCacheLoaded = true;
  safeLocalStorage()?.setItem(STORAGE_KEY, JSON.stringify(session));
}

// Synchronously read session cookie on the client using exact cookie-name matching
function readSessionCookieSync(): AuthSession | null {
  if (!isClient()) return null;
  const prefix = `${COOKIE_NAME}=`;
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(prefix)) continue;
    const rawValue = trimmed.slice(prefix.length);
    if (!rawValue) return null;
    try {
      const parsed = JSON.parse(decodeURIComponent(rawValue)) as AuthSession;
      if (parsed?.token && parsed?.user) {
        cachedSession = parsed;
        isCacheLoaded = true;
        return parsed;
      }
    } catch {
      return null;
    }
  }
  return null;
}

// Get session from cookie (server-side or client-side)
async function getSessionFromCookie(): Promise<AuthSession | null> {
  if (isClient()) {
    return readSessionCookieSync();
  }

  // On server, dynamically use next/headers if present
  try {
    const nextHeaders = await import("next/headers");
    const cookieStore = await nextHeaders.cookies();
    const cookieValue = cookieStore.get(COOKIE_NAME)?.value;
    if (cookieValue) {
      try {
        return JSON.parse(decodeURIComponent(cookieValue)) as AuthSession;
      } catch {
        return null;
      }
    }
  } catch {
    // next/headers not available
  }
  return null;
}

// Main getSession function: memory cache -> cookie -> localStorage
export async function getSession(): Promise<AuthSession | null> {
  // 1. Return in-memory cache if available
  if (isCacheLoaded && cachedSession?.token) {
    return cachedSession;
  }

  // 2. Try cookie (persists across browser restarts, tabs, and subdomains)
  const cookieSession = await getSessionFromCookie();
  if (cookieSession?.token) {
    cachedSession = cookieSession;
    isCacheLoaded = true;
    saveSessionToLocalStorage(cookieSession);
    return cookieSession;
  }

  // 3. Fall back to localStorage (client-side) and mirror back into cookie
  const localSession = getSessionFromLocalStorage();
  if (localSession?.token) {
    cachedSession = localSession;
    isCacheLoaded = true;
    if (isClient()) {
      const secureFlag = isSecureConnection() ? "; Secure" : "";
      const cookieValue = encodeURIComponent(JSON.stringify(localSession));
      document.cookie = `${COOKIE_NAME}=${cookieValue}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${secureFlag}`;
    }
    return localSession;
  }

  return null;
}

// Synchronously get cached session without awaiting (checks cookie first, then localStorage)
export function getCachedSession(): AuthSession | null {
  if (!isCacheLoaded) {
    return readSessionCookieSync() ?? getSessionFromLocalStorage();
  }
  return cachedSession;
}

// Helper to get active JWT token for Authorization: Bearer <token>
export async function getAuthToken(): Promise<string | null> {
  const session = await getSession();
  return session?.token || null;
}

// Save session: updates memory cache, cookie (with SameSite & Secure), and localStorage
export async function saveSession(session: AuthSession): Promise<void> {
  // Update memory cache
  cachedSession = session;
  isCacheLoaded = true;

  if (isClient()) {
    // Write cookie with security attributes
    const secureFlag = isSecureConnection() ? "; Secure" : "";
    const cookieValue = encodeURIComponent(JSON.stringify(session));
    document.cookie = `${COOKIE_NAME}=${cookieValue}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${secureFlag}`;

    // Mirror in localStorage
    saveSessionToLocalStorage(session);

    // Notify components
    try {
      window.dispatchEvent(new Event("taggen-auth-change"));
    } catch {
      // Ignore
    }
  } else {
    // Server-side cookie write (Next.js)
    try {
      const nextHeaders = await import("next/headers");
      const cookieStore = await nextHeaders.cookies();
      cookieStore.set(COOKIE_NAME, encodeURIComponent(JSON.stringify(session)), {
        path: "/",
        maxAge: COOKIE_MAX_AGE,
        sameSite: "lax" as const,
        secure: process.env.NODE_ENV === "production",
      });
    } catch {
      // next/headers not available
    }
  }
}

// Clear session: resets memory cache, deletes cookie, and clears localStorage
export async function clearSession(): Promise<void> {
  cachedSession = null;
  isCacheLoaded = true;

  // Sign out from Supabase if active
  try {
    const { supabase } = await import("@/lib/supabase");
    await supabase.auth.signOut();
  } catch {
    // Supabase signout fallback
  }

  if (isClient()) {
    const secureFlag = isSecureConnection() ? "; Secure" : "";
    document.cookie = `${COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax${secureFlag}`;
    safeLocalStorage()?.removeItem(STORAGE_KEY);
    void fetch("/api/auth/logout", { method: "POST" }).catch(() => {
      // Ignore network errors during logout cleanup
    });
    try {
      window.dispatchEvent(new Event("taggen-auth-change"));
    } catch {
      // Ignore
    }
  } else {
    try {
      const nextHeaders = await import("next/headers");
      const cookieStore = await nextHeaders.cookies();
      cookieStore.delete(COOKIE_NAME);
    } catch {
      // Ignore
    }
  }
}

// React Hook that subscribes to session updates (hydration-safe: starts null on SSR/first paint, then syncs in useEffect)
export function useSession(): AuthSession | null {
  const [session, setSession] = React.useState<AuthSession | null>(null);

  React.useEffect(() => {
    const sync = getCachedSession();
    if (sync) setSession(sync);
    getSession().then(setSession);
  }, []);

  React.useEffect(() => {
    const handleStorageChange = () => {
      getSession().then(setSession);
    };

    if (typeof window !== "undefined") {
      window.addEventListener("taggen-auth-change", handleStorageChange);
      window.addEventListener("storage", handleStorageChange);
      return () => {
        window.removeEventListener("taggen-auth-change", handleStorageChange);
        window.removeEventListener("storage", handleStorageChange);
      };
    }
  }, []);

  return session;
}

export function userInitials(email: string): string {
  const name = email.split("@")[0] ?? "";
  const parts = name.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (name.slice(0, 2) || "?").toUpperCase();
}
