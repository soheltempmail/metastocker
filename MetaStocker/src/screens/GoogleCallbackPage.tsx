import { useEffect, useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { Loader2, Wand2, AlertCircle } from "lucide-react";
import { saveSession } from "@/lib/auth/session";
import { supabase } from "@/lib/supabase";

export default function GoogleCallbackPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        // 0. Check Supabase auth session (works for PKCE & Implicit hash from Supabase OAuth)
        supabase.auth.getSession().then(({ data: { session }, error: sessionError }) => {
            if (session && session.user) {
                const meta = session.user.user_metadata || {};
                const fullName = typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : "";
                const derivedLast = fullName ? fullName.trim().split(/\s+/).slice(1).join(" ") : undefined;
                saveSession({
                    token: session.access_token,
                    user: {
                        id: session.user.id,
                        email: session.user.email || "user@google.com",
                        tier: "free",
                        lastName: (typeof meta.family_name === "string" && meta.family_name) || derivedLast || undefined,
                        image: (typeof meta.avatar_url === "string" && meta.avatar_url) || (typeof meta.picture === "string" && meta.picture) || undefined,
                    },
                });
                navigate("/generator", { replace: true });
                return;
            }
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            if (session && session.user) {
                const meta = session.user.user_metadata || {};
                const fullName = typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : "";
                const derivedLast = fullName ? fullName.trim().split(/\s+/).slice(1).join(" ") : undefined;
                saveSession({
                    token: session.access_token,
                    user: {
                        id: session.user.id,
                        email: session.user.email || "user@google.com",
                        tier: "free",
                        lastName: (typeof meta.family_name === "string" && meta.family_name) || derivedLast || undefined,
                        image: (typeof meta.avatar_url === "string" && meta.avatar_url) || (typeof meta.picture === "string" && meta.picture) || undefined,
                    },
                });
                navigate("/generator", { replace: true });
            }
        });

        // 1. Check for token in URL hash (Direct Google Implicit Flow: #access_token=ya29...)
        const hash = window.location.hash || location.hash;
        if (hash.includes("access_token")) {
            const params = new URLSearchParams(hash.substring(1));
            const accessToken = params.get("access_token");
            if (accessToken) {
                fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
                    headers: { Authorization: `Bearer ${accessToken}` },
                })
                    .then((res) => {
                        if (!res.ok) throw new Error("Google API rejected the access token.");
                        return res.json();
                    })
                    .then((userInfo) => {
                        if (userInfo && userInfo.email) {
                            saveSession({
                                token: `google-oauth-${accessToken.substring(0, 32)}`,
                                user: {
                                    id: userInfo.sub || `google-${Date.now()}`,
                                    email: userInfo.email,
                                    tier: "free",
                                    lastName: userInfo.family_name || undefined,
                                    image: userInfo.picture || undefined,
                                },
                            });
                            navigate("/generator", { replace: true });
                        } else {
                            setError("No email address was returned by Google.");
                        }
                    })
                    .catch((err) => {
                        setError(err instanceof Error ? err.message : "Failed to fetch Google profile.");
                    });
                return;
            }
        }

        // 2. Check for token in URL query params (Server Redirect: ?token=...&email=...)
        const searchParams = new URLSearchParams(window.location.search || location.search);
        const token = searchParams.get("token");
        const email = searchParams.get("email");
        const userId = searchParams.get("user_id");
        const errParam = searchParams.get("error");

        if (errParam) {
            setError(`Google returned error: ${errParam}`);
            return;
        }

        if (token) {
            saveSession({
                token,
                user: {
                    id: userId || `google-${Date.now()}`,
                    email: email || "user@google.com",
                    tier: searchParams.get("tier") || "free",
                    lastName: searchParams.get("last_name") || undefined,
                    image: searchParams.get("image") || undefined,
                },
            });
            navigate("/generator", { replace: true });
            return;
        }

        // 3. If an authorization code was passed (?code=...)
        const code = searchParams.get("code");
        if (code) {
            // Attempt to exchange via backend if available
            fetch(`/api/auth/callback/google?code=${encodeURIComponent(code)}`, {
                headers: { Accept: "application/json" },
            })
                .then((res) => res.json())
                .then((data) => {
                    if (data && data.token) {
                        saveSession({
                            token: data.token,
                            user: {
                                id: data.user_id || `google-${Date.now()}`,
                                email: data.email || "",
                                tier: data.tier || "free",
                                lastName: data.last_name || undefined,
                                image: data.image || undefined,
                            },
                        });
                        navigate("/generator", { replace: true });
                    } else {
                        // Fallback: prompt user to complete sign-in using instant token flow
                        handleImplicitGoogleAuth();
                    }
                })
                .catch(() => {
                    // Backend offline: seamlessly fallback to instant token flow
                    handleImplicitGoogleAuth();
                });
            return;
        }

        // No parameters found
        setError("No authentication credentials found in Google callback.");

        return () => {
            subscription.unsubscribe();
        };
    }, [navigate, location]);

    const handleImplicitGoogleAuth = () => {
        const clientId =
            process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
            "443043717900-7j0sj9pohcj4k1fd6j8p4mo8mo4ug5kr.apps.googleusercontent.com";

        const redirectUri = window.location.origin + "/api/auth/callback/google";
        const scope = encodeURIComponent("openid email profile");
        const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(
            redirectUri
        )}&response_type=code&scope=${scope}&prompt=select_account`;

        window.location.href = googleAuthUrl;
    };

    return (
        <div className="flex-1 min-h-0 flex items-center justify-center p-4">
            <div className="w-full max-w-md card-modern p-6 sm:p-8 text-center flex flex-col items-center">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-emerald-400 flex items-center justify-center border border-emerald-400/30 shadow-lg shadow-emerald-500/25 mb-4">
                    <Wand2 className="w-6 h-6 text-slate-950" />
                </div>

                {error ? (
                    <div className="space-y-4 w-full">
                        <div className="flex items-center justify-center gap-2 text-rose-400 font-bold text-sm">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>Sign In Issue</span>
                        </div>
                        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 text-left leading-relaxed">
                            {error}
                        </p>
                        <div className="pt-2 flex flex-col gap-2">
                            <button
                                type="button"
                                onClick={handleImplicitGoogleAuth}
                                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 hover:scale-[1.01] active:scale-95 transition-all"
                            >
                                Re-authenticate with Google
                            </button>
                            <Link
                                to="/login"
                                className="text-xs text-slate-400 hover:text-white transition-colors"
                            >
                                Back to Login Page
                            </Link>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="flex items-center justify-center gap-2 text-emerald-400">
                            <Loader2 className="w-5 h-5 animate-spin" />
                            <span className="font-extrabold text-sm tracking-wide">Connecting Google Account...</span>
                        </div>
                        <p className="text-xs text-slate-400">
                            Verifying your credentials and establishing a secure session.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
}
