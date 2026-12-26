import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, Lock, ShieldCheck, User } from "lucide-react";
import { getAdminSession, saveAdminSession } from "@/lib/auth/adminSession";
import AmbientGlows from "@/components/layout/AmbientGlows";

interface AdminLoginResponse {
    token: string;
    admin_id: string;
    username: string;
    role: string;
}

export default function AdminLoginPage() {
    const navigate = useNavigate();
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const existing = getAdminSession();
        if (existing?.token) {
            navigate("/admin/dashboard", { replace: true });
        }
    }, [navigate]);

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        setError(null);
        setIsSubmitting(true);

        try {
            const response = await fetch("/api/admin/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username: username.trim(), password }),
            });

            const payload = (await response.json().catch(() => null)) as
                | AdminLoginResponse
                | { error?: string }
                | null;

            if (!response.ok || !payload || !("token" in payload)) {
                const message = payload && "error" in payload ? payload.error : null;
                throw new Error(message || `Login failed (${response.status})`);
            }

            saveAdminSession({
                token: payload.token,
                admin_id: payload.admin_id,
                username: payload.username,
            });
            navigate("/admin/dashboard", { replace: true });
        } catch (err) {
            setError(err instanceof Error ? err.message : "Invalid admin credentials.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="relative min-h-screen w-full flex items-center justify-center bg-[#0d1512] text-slate-100 p-4 overflow-hidden">
            <AmbientGlows />
            <div className="relative z-10 w-full max-w-md card-modern p-6 sm:p-8 border border-emerald-500/20">
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-emerald-400 flex items-center justify-center shadow-lg shadow-emerald-500/25">
                        <ShieldCheck className="w-5 h-5 text-slate-950" />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-white">Admin Portal</h1>
                        <p className="text-xs text-slate-400">Sign in to manage users, payments, and tier limits.</p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3.5">
                    <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Username</span>
                        <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/[0.1] bg-black/40 px-3 py-2.5 focus-within:border-emerald-400/50">
                            <User className="w-4 h-4 text-slate-500" />
                            <input
                                type="text"
                                required
                                autoComplete="username"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                placeholder="Admin"
                                className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-600 outline-none"
                            />
                        </div>
                    </label>

                    <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Password</span>
                        <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/[0.1] bg-black/40 px-3 py-2.5 focus-within:border-emerald-400/50">
                            <Lock className="w-4 h-4 text-slate-500" />
                            <input
                                type="password"
                                required
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Enter admin password"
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
                        disabled={isSubmitting}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-md shadow-emerald-500/25 hover:opacity-95 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
                    >
                        {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>Sign in to Admin</span>
                    </button>
                </form>

                <p className="mt-5 text-center text-xs">
                    <Link to="/" className="text-slate-500 hover:text-slate-300 transition-colors">
                        Back to main site
                    </Link>
                </p>
            </div>
        </div>
    );
}
