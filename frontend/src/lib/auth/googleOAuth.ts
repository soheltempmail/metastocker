// Shared Google OAuth start helper. Builds the auth URL with a random `state`
// value and stores the same value in a short-lived cookie. The backend callback
// checks the cookie against the returned `state` to block login CSRF.

const STATE_COOKIE = "taggen_oauth_state";
const STATE_MAX_AGE = 600; // 10 minutes

function randomState(): string {
    try {
        const bytes = new Uint8Array(24);
        crypto.getRandomValues(bytes);
        return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    } catch {
        return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
}

export function startGoogleOAuth(): void {
    const clientId =
        process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
        "443043717900-7j0sj9pohcj4k1fd6j8p4mo8mo4ug5kr.apps.googleusercontent.com";
    const redirectUri = `${window.location.origin}/api/auth/callback/google`;
    const scope = encodeURIComponent("openid email profile");
    const state = randomState();
    const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${STATE_COOKIE}=${encodeURIComponent(state)}; Path=/; Max-Age=${STATE_MAX_AGE}; SameSite=Lax${secureFlag}`;

    const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(
        redirectUri
    )}&response_type=code&scope=${scope}&state=${encodeURIComponent(state)}&prompt=select_account`;

    window.location.href = googleAuthUrl;
}
