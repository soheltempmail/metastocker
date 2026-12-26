export interface BrowserCacheOptions {
  syncCookie?: boolean;
  cookieKey?: string;
  maxAgeSeconds?: number;
}

interface CacheEnvelope<T> {
  value: T;
  storedAt: number;
}

const DEFAULT_COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function setCookie(name: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === "undefined") return;
  // Respect ~4KB cookie budget safely
  if (encodeURIComponent(value).length > 3400) return;
  const secureFlag =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${name}=${encodeURIComponent(
    value
  )}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secureFlag}`;
}

function deleteCookie(name: string): void {
  if (typeof document === "undefined") return;
  const secureFlag =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax${secureFlag}`;
}

export function getBrowserCache<T>(
  key: string,
  ttlMs: number,
  cookieKey?: string
): T | null {
  if (typeof window === "undefined") return null;
  const now = Date.now();
  const sources: (string | null)[] = [];

  try {
    sources.push(window.localStorage.getItem(key));
  } catch {
    sources.push(null);
  }
  sources.push(getCookie(cookieKey || key));

  for (const raw of sources) {
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as CacheEnvelope<T>;
      if (
        parsed &&
        typeof parsed.storedAt === "number" &&
        now - parsed.storedAt <= ttlMs
      ) {
        return parsed.value;
      }
    } catch {
      // Ignore malformed cache entries
    }
  }
  return null;
}

export function setBrowserCache<T>(
  key: string,
  value: T,
  options: BrowserCacheOptions = {}
): void {
  if (typeof window === "undefined") return;
  const envelope: CacheEnvelope<T> = {
    value,
    storedAt: Date.now(),
  };
  const serialized = JSON.stringify(envelope);

  try {
    window.localStorage.setItem(key, serialized);
  } catch {
    // Ignore storage quota errors
  }

  if (options.syncCookie !== false) {
    setCookie(
      options.cookieKey || key,
      serialized,
      options.maxAgeSeconds ?? DEFAULT_COOKIE_MAX_AGE
    );
  }
}

export function removeBrowserCache(key: string, cookieKey?: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
  deleteCookie(cookieKey || key);
}

export function decodeJwtExp(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = atob(padded);
    const payload = JSON.parse(json) as { exp?: number };
    return typeof payload.exp === "number" ? payload.exp : null;
  } catch {
    return null;
  }
}

export function isJwtExpired(token: string, skewSeconds = 30): boolean {
  const exp = decodeJwtExp(token);
  if (exp === null) return false;
  return Date.now() / 1000 >= exp - skewSeconds;
}
