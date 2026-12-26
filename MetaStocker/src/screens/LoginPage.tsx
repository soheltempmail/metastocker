import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, Lock, Mail, User, Wand2 } from "lucide-react";
import { saveSession, getSession } from "@/lib/auth/session";

interface AuthResponse {
    token: string;
    user_id: string;
    email: string;
    tier: string;
    last_name?: string | null;
    image?: string | null;
}

export default function LoginPage() {
    const navigate = useNavigate();
    const [mode, setMode] = useState<"login" | "register">("login");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isGoogleLoading, setIsGoogleLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const isRegister = mode === "register";

    // If user is already authenticated, redirect straight to /generator
    useEffect(() => {
        getSession().then((session) => {
            if (session && session.token) {
                navigate("/generator", { replace: true });
            }
        });
    }, [navigate]);

    // Handle OAuth callback from URL query parameters (Server Code Flow) or hash (Implicit Flow)
    useEffect(() => {
        const searchParams = new URLSearchParams(window.location.search);
        const token = searchParams.get("token");
        const email = searchParams.get("email");
        const userId = searchParams.get("user_id");
        const err = searchParams.get("error");

        if (err) {
            setError(`Authentication error: ${err}`);
            window.history.replaceState(null, "", window.location.pathname);
            return;
        }

        if (token) {
            setIsGoogleLoading(true);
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
            window.history.replaceState(null, "", window.location.pathname);
            navigate("/generator", { replace: true });
            return;
        }

        const hash = window.location.hash;
        if (hash.includes("access_token")) {
            const params = new URLSearchParams(hash.substring(1));
            const accessToken = params.get("access_token");
            if (accessToken) {
                setIsGoogleLoading(true);
                fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
                    headers: { Authorization: `Bearer ${accessToken}` },
                })
                    .then((res) => {
                        if (!res.ok) throw new Error("Failed to authenticate with Google");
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
                            setError("Google sign in failed: no email returned.");
                        }
                    })
                    .catch((err) => {
                        setError(err instanceof Error ? err.message : "Google sign in failed.");
                    })
                    .finally(() => {
                        setIsGoogleLoading(false);
                        window.history.replaceState(null, "", window.location.pathname);
                    });
            }
        }
    }, [navigate]);

    const getOrCreateDeviceId = (): string => {
        if (typeof window === "undefined") return "";
        try {
            let id = window.localStorage.getItem("taggen_device_id") || "";
            if (!id) {
                id =
                    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
                        ? crypto.randomUUID()
                        : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
                window.localStorage.setItem("taggen_device_id", id);
            }
            const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";
            document.cookie = `taggen_device_id=${encodeURIComponent(id)}; Path=/; Max-Age=31536000; SameSite=Lax${secureFlag}`;
            return id;
        } catch {
            return "";
        }
    };

    const getDevicePlatform = (): string => {
        if (typeof navigator === "undefined") return "Standard Web Client";
        const ua = navigator.userAgent || "";
        const os = /Windows/i.test(ua)
            ? "Windows"
            : /Android/i.test(ua)
            ? "Android"
            : /iPhone|iPad/i.test(ua)
            ? "iOS"
            : /Mac/i.test(ua)
            ? "macOS"
            : /Linux/i.test(ua)
            ? "Linux"
            : "Web";
        const browser = /Edg\//i.test(ua)
            ? "Edge"
            : /Chrome\//i.test(ua)
            ? "Chrome"
            : /Firefox\//i.test(ua)
            ? "Firefox"
            : /Safari\//i.test(ua)
            ? "Safari"
            : "Browser";
        const platform = `${os} • ${browser}`;
        try {
            const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";
            document.cookie = `taggen_device_platform=${encodeURIComponent(platform)}; Path=/; Max-Age=31536000; SameSite=Lax${secureFlag}`;
        } catch {
            // Ignore
        }
        return platform;
    };

    const handleGoogleSignIn = () => {
        setError(null);
        setIsGoogleLoading(true);
        getOrCreateDeviceId();
        getDevicePlatform();

        const clientId =
            process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
            "443043717900-7j0sj9pohcj4k1fd6j8p4mo8mo4ug5kr.apps.googleusercontent.com";
        const redirectUri = `${window.location.origin}/api/auth/callback/google`;
        const scope = encodeURIComponent("openid email profile");
        const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(
            redirectUri
        )}&response_type=code&scope=${scope}&prompt=select_account`;

        window.location.href = googleAuthUrl;
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        setError(null);
        setIsSubmitting(true);

        try {
            const deviceId = getOrCreateDeviceId();
            const devicePlatform = getDevicePlatform();
            const response = await fetch(`/api/auth/${isRegister ? "register" : "login"}`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(deviceId ? { "X-Device-Id": deviceId } : {}),
                    "X-Device-Platform": devicePlatform,
                },
                body: JSON.stringify({
                    email: email.trim(),
                    password,
                    ...(deviceId ? { device_id: deviceId } : {}),
                    device_platform: devicePlatform,
                    consent_status: "Granted",
                    ...(isRegister && name.trim() ? { name: name.trim() } : {}),
                }),
            });

            const payload = (await response.json().catch(() => null)) as AuthResponse | { error?: string } | null;

            if (!response.ok || !payload || !("token" in payload)) {
                const message = payload && "error" in payload ? payload.error : null;
                throw new Error(message || `Request failed (${response.status})`);
            }

            saveSession({
                token: payload.token,
                user: {
                    id: payload.user_id,
                    email: payload.email,
                    tier: payload.tier,
                    lastName: payload.last_name || undefined,
                    image: payload.image || undefined,
                },
            });
            navigate("/generator", { replace: true });
        } catch (err) {
            setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="flex-1 min-h-0 flex items-center justify-center p-4">
            <div className="w-full max-w-md card-modern p-6 sm:p-8">
                <button
                    type="button"
                    onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/generator"))}
                    className="mb-4 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-white/[0.08] hover:text-white transition-colors"
                    title="Go back"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                </button>
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-emerald-400 flex items-center justify-center border border-emerald-400/30 shadow-lg shadow-emerald-500/25">
                        <Wand2 className="w-5 h-5 text-slate-950" />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-white">{isRegister ? "Create account" : "Welcome back"}</h1>
                        <p className="text-xs text-slate-400">
                            {isRegister ? "Sign up to sync your settings." : "Sign in to your Meta Stocker account."}
                        </p>
                    </div>
                </div>

                {/* OAuth Social Button */}
                <div className="mb-5">
                    <button
                        type="button"
                        onClick={handleGoogleSignIn}
                        disabled={isGoogleLoading || isSubmitting}
                        className="w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] hover:border-white/20 text-slate-200 hover:text-white font-semibold text-xs transition-all shadow-xs active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isGoogleLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                        ) : (
                            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                                <path
                                    fill="#4285F4"
                                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                />
                                <path
                                    fill="#34A853"
                                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                />
                                <path
                                    fill="#FBBC05"
                                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                                />
                                <path
                                    fill="#EA4335"
                                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                                />
                            </svg>
                        )}
                        <span>Continue with Google</span>
                    </button>
                </div>

                {/* Divider */}
                <div className="relative my-5">
                    <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-white/[0.08]" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-[#13171e] px-2.5 text-slate-400 font-bold text-[10px] tracking-wider">
                            Or continue with email
                        </span>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3">
                    {isRegister && (
                        <label className="block">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Name</span>
                            <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 focus-within:border-emerald-500/40">
                                <User className="w-4 h-4 text-slate-500" />
                                <input
                                    type="text"
                                    autoComplete="name"
                                    value={name}
                                    onChange={(event) => setName(event.target.value)}
                                    placeholder="Your name (optional)"
                                    className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-600 outline-none"
                                />
                            </div>
                        </label>
                    )}

                    <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Email</span>
                        <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 focus-within:border-emerald-500/40">
                            <Mail className="w-4 h-4 text-slate-500" />
                            <input
                                type="email"
                                required
                                autoComplete="email"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                placeholder="you@example.com"
                                className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-600 outline-none"
                            />
                        </div>
                    </label>

                    <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Password</span>
                        <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 focus-within:border-emerald-500/40">
                            <Lock className="w-4 h-4 text-slate-500" />
                            <input
                                type="password"
                                required
                                minLength={isRegister ? 6 : undefined}
                                autoComplete={isRegister ? "new-password" : "current-password"}
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                placeholder={isRegister ? "At least 6 characters" : "Your password"}
                                className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-600 outline-none"
                            />
                        </div>
                    </label>

                    {error && (
                        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                            {error}
                        </p>
                    )}

                    <button
                        type="submit"
                        disabled={isSubmitting || isGoogleLoading}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-md shadow-emerald-500/25 hover:shadow-emerald-400/40 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
                    >
                        {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>{isRegister ? "Create account" : "Sign in"}</span>
                    </button>
                </form>

                <p className="mt-4 text-center text-xs text-slate-400">
                    {isRegister ? "Already have an account?" : "New to Meta Stocker?"}{" "}
                    <button
                        type="button"
                        onClick={() => {
                            setMode(isRegister ? "login" : "register");
                            setError(null);
                        }}
                        className="font-bold text-emerald-300 hover:text-emerald-200"
                    >
                        {isRegister ? "Sign in" : "Create one"}
                    </button>
                </p>

                <p className="mt-2 text-center text-xs">
                    <Link to="/generator" className="text-slate-500 hover:text-slate-300">
                        Continue without an account
                    </Link>
                </p>
            </div>
        </div>
    );
}
