import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Loader2, Wand2, AlertCircle } from "lucide-react";
import { saveSession } from "@/lib/auth/session";
import { startGoogleOAuth } from "@/lib/auth/googleOAuth";

export default function GoogleCallbackPage() {
    const navigate = useNavigate();
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const searchParams = new URLSearchParams(window.location.search);
        const errParam = searchParams.get("error");
        if (errParam) {
            setError(`Google returned error: ${errParam}`);
            return;
        }

        // Exchange the authorization code with the backend. The backend validates
        // the code and state with Google, sets session cookies, and returns the session JSON.
        const code = searchParams.get("code");
        const state = searchParams.get("state");
        if (code) {
            const params = new URLSearchParams({ code });
            if (state) params.set("state", state);

            fetch(`/api/auth/callback/google?${params.toString()}`, {
                headers: { Accept: "application/json" },
            })
                .then(async (res) => {
                    const contentType = res.headers.get("content-type") || "";
                    if (!contentType.includes("application/json")) {
                        throw new Error(
                            "Authentication API is unavailable. Make sure the Rust backend is running and /api is proxied (set RUST_API_URL or use vercel dev --local)."
                        );
                    }
                    return res.json();
                })
                .then((data) => {
                    if (data && data.token) {
                        saveSession({
                            token: data.token,
                            user: {
                                id: data.user_id || "",
                                email: data.email || "",
                                tier: data.tier || "free",
                                lastName: data.last_name || undefined,
                                image: data.image || undefined,
                            },
                        });
                        navigate("/generator", { replace: true });
                    } else {
                        setError(
                            (data && typeof data.error === "string" && data.error) ||
                                "Google sign-in failed. Please try again."
                        );
                    }
                })
                .catch((err) => {
                    setError(
                        err instanceof Error && err.message
                            ? err.message
                            : "Google sign-in failed. Please try again."
                    );
                });
            return;
        }

        setError("No authentication credentials found in Google callback.");
    }, [navigate]);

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
                                onClick={startGoogleOAuth}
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
