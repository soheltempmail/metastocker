import * as React from "react";

export interface AdminSession {
  token: string;
  admin_id: string;
  username: string;
}

const ADMIN_STORAGE_KEY = "taggen_admin_session";
const ADMIN_COOKIE_KEY = "taggen_admin_session";
const ADMIN_CHANGE_EVENT = "taggen-admin-auth-change";
const ADMIN_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

function readAdminCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${ADMIN_COOKIE_KEY}=([^;]*)`)
  );
  return match ? decodeURIComponent(match[1]) : null;
}

function writeAdminCookie(value: string): void {
  if (typeof document === "undefined") return;
  const secureFlag =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${ADMIN_COOKIE_KEY}=${encodeURIComponent(
    value
  )}; Path=/; Max-Age=${ADMIN_COOKIE_MAX_AGE}; SameSite=Lax${secureFlag}`;
}

function clearAdminCookie(): void {
  if (typeof document === "undefined") return;
  const secureFlag =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${ADMIN_COOKIE_KEY}=; Path=/; Max-Age=0; SameSite=Lax${secureFlag}`;
}

export function getAdminSession(): AdminSession | null {
  if (typeof window === "undefined") return null;
  const raw =
    (() => {
      try {
        return window.localStorage.getItem(ADMIN_STORAGE_KEY);
      } catch {
        return null;
      }
    })() || readAdminCookie();

  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AdminSession;
    return parsed?.token && parsed?.username ? parsed : null;
  } catch {
    return null;
  }
}

export function saveAdminSession(session: AdminSession): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(session);
  try {
    window.localStorage.setItem(ADMIN_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage errors
  }
  writeAdminCookie(serialized);
  window.dispatchEvent(new Event(ADMIN_CHANGE_EVENT));
}

export function clearAdminSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ADMIN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  clearAdminCookie();
  window.dispatchEvent(new Event(ADMIN_CHANGE_EVENT));
}

export function useAdminSession(): AdminSession | null {
  const [session, setSession] = React.useState<AdminSession | null>(() => getAdminSession());

  React.useEffect(() => {
    const sync = () => setSession(getAdminSession());
    window.addEventListener(ADMIN_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(ADMIN_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return session;
}
