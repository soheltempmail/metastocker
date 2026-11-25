import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Calendar, Coins, Crown, Key, Loader2, Mail, RefreshCw, ShieldCheck, User } from "lucide-react";
import { useSession, userInitials } from "@/lib/auth/session";
import { getBrowserCache, setBrowserCache } from "@/lib/cache/browserCache";
import { useTokenQuota } from "@/lib/hooks/useTokenQuota";

const PROFILE_CACHE_TTL_MS = 15 * 60 * 1000;

interface UserProfileResponse {
    user_id: string;
    email: string;
    tier: string;
    created_at: number;
}

export default function ProfilePage() {
    const session = useSession();
    const quota = useTokenQuota();
    const cacheKey = session?.user?.id ? `taggen_profile_${session.user.id}` : null;
    const [profile, setProfile] = useState<UserProfileResponse | null>(() =>
        cacheKey ? getBrowserCache<UserProfileResponse>(cacheKey, PROFILE_CACHE_TTL_MS) : null
    );
    const [loading, setLoading] = useState(false);

    const fetchProfile = useCallback(
        async (force = false) => {
            if (!session?.token || !cacheKey) {
                setLoading(false);
                return;
            }
            if (!force) {
                const cached = getBrowserCache<UserProfileResponse>(cacheKey, PROFILE_CACHE_TTL_MS);
                if (cached) {
                    setProfile(cached);
                    setLoading(false);
                    return;
                }
            }
            setLoading(true);
            try {
                const res = await fetch("/api/user/profile", {
                    headers: { Authorization: `Bearer ${session.token}` },
                });
                const data = (res.ok ? await res.json() : null) as UserProfileResponse | null;
                if (data) {
                    setProfile(data);
                    setBrowserCache(cacheKey, data, { syncCookie: true });
                }
            } catch {
                // Keep cached fallback if available
            } finally {
                setLoading(false);
            }
        },
        [session?.token, cacheKey]
    );

    useEffect(() => {
        void fetchProfile(false);
    }, [fetchProfile]);

    if (!session) {
        return (
            <div className="flex-1 min-h-0 flex items-center justify-center p-4">
                <div className="card-modern max-w-md w-full p-6 text-center space-y-4">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                        <User className="w-6 h-6" />
                    </div>
                    <h1 className="text-lg font-extrabold text-white">Sign in required</h1>
                    <p className="text-xs text-slate-400">Sign in to view your Meta Stocker profile and account details.</p>
                    <Link
                        to="/login"
                        className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 font-bold text-xs"
                    >
                        Go to Login
                    </Link>
                </div>
            </div>
        );
    }

    const displayEmail = profile?.email || session.user.email;
    const displayTier = profile?.tier || session.user.tier || "free";
    const displayId = profile?.user_id || session.user.id;
    const joinedDate =
        profile?.created_at && profile.created_at > 0
            ? new Date(profile.created_at).toLocaleDateString(undefined, {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
              })
            : "Active account";

    return (
        <div className="flex-1 min-h-0 p-3 sm:p-5 overflow-y-auto custom-scrollbar">
            <div className="max-w-3xl mx-auto space-y-4">
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <Link
                            to="/generator"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-slate-300 hover:text-white transition-colors"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back</span>
                        </Link>
                        <div>
                            <h1 className="text-lg sm:text-xl font-black text-white">Profile</h1>
                            <p className="text-xs text-slate-400">Your account identity and plan summary</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => void fetchProfile(true)}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-slate-300 hover:text-white transition-colors disabled:opacity-50"
                        title="Sync latest profile from server"
                    >
                        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" /> : <RefreshCw className="w-3.5 h-3.5" />}
                        <span>Refresh</span>
                    </button>
                </div>

                <div className="card-modern p-5 sm:p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
                        <div className="flex items-center gap-3.5 min-w-0">
                            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-emerald-400 text-slate-950 font-black text-base flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/20">
                                {userInitials(displayEmail)}
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm sm:text-base font-bold text-white truncate">{displayEmail}</p>
                                <p className="text-[11px] text-slate-400 font-mono truncate">ID: {displayId}</p>
                            </div>
                        </div>

                        <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider border ${
                                displayTier === "pro"
                                    ? "bg-amber-500/15 text-amber-300 border-amber-400/30"
                                    : "bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
                            }`}
                        >
                            <Crown className="w-3.5 h-3.5" />
                            {displayTier} plan
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="rounded-xl border border-sky-400/20 bg-[#0b151e] p-3.5">
                            <div className="flex items-center gap-2 text-xs font-semibold text-sky-200 mb-1">
                                <Mail className="w-3.5 h-3.5 text-sky-400" />
                                Email
                            </div>
                            <p className="text-xs text-slate-200 truncate">{displayEmail}</p>
                        </div>

                        <div className="rounded-xl border border-emerald-400/20 bg-[#0b1814] p-3.5">
                            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-200 mb-1">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                                Tier
                            </div>
                            <p className="text-xs text-slate-200 uppercase font-bold">{displayTier}</p>
                        </div>

                        <div className="rounded-xl border border-violet-400/20 bg-[#12111d] p-3.5">
                            <div className="flex items-center gap-2 text-xs font-semibold text-violet-200 mb-1">
                                <Calendar className="w-3.5 h-3.5 text-violet-400" />
                                Member Since
                            </div>
                            <p className="text-xs text-slate-200">{joinedDate}</p>
                        </div>

                        <div className="rounded-xl border border-amber-400/20 bg-[#17140e] p-3.5">
                            <div className="flex items-center gap-2 text-xs font-semibold text-amber-200 mb-1">
                                <Coins className="w-3.5 h-3.5 text-amber-400" />
                                Daily Tokens
                            </div>
                            <p className="text-xs text-slate-200">
                                {quota
                                    ? quota.is_unlimited
                                        ? "Unlimited"
                                        : `${quota.remaining} of ${quota.daily_limit} left`
                                    : "—"}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-2">
                        <Link
                            to="/subscription"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 hover:opacity-95 transition-opacity"
                        >
                            <Crown className="w-3.5 h-3.5" />
                            Manage Subscription
                        </Link>
                        <Link
                            to="/generator/api"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-400/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 font-semibold text-xs transition-colors"
                        >
                            <Key className="w-3.5 h-3.5 text-amber-400" />
                            Configure API Keys
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
