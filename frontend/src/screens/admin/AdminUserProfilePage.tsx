import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
    Activity,
    AlertTriangle,
    ArrowLeft,
    Ban,
    Calendar,
    Check,
    CheckCircle2,
    Copy,
    CreditCard,
    Crown,
    Globe,
    Laptop,
    Loader2,
    Mail,
    MapPin,
    Phone,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    User as UserIcon,
    Wallet,
} from "lucide-react";
import { useAdminSession } from "@/lib/auth/adminSession";
import { userInitials } from "@/lib/auth/session";
import { getBrowserCache, removeBrowserCache, setBrowserCache } from "@/lib/cache/browserCache";

const ADMIN_USERS_CACHE_KEY = "taggen_admin_users";
const ADMIN_CACHE_TTL_MS = 5 * 60 * 1000;

interface PaymentSummary {
    id: string;
    pack: string;
    amount: number;
    currency: string;
    method: string;
    transaction_id: string | null;
    status: string;
    created_at: number;
}

interface AdminUserProfile {
    id: string;
    email: string;
    name: string | null;
    first_name: string | null;
    last_name: string | null;
    phone: string | null;
    image: string | null;
    division: string | null;
    city: string | null;
    address: string | null;
    tier: string;
    tier_expires_at: number | null;
    email_verified: number | null;
    is_admin: boolean;
    is_blocked: boolean;
    block_reason: string | null;
    block_days: number | null;
    blocked_until: number | null;
    last_ip: string | null;
    device_id: string | null;
    consent_status: string | null;
    device_platform: string | null;
    last_active_at: number;
    created_at: number;
    updated_at: number;
    total_payments: number;
    total_spend: number;
    spend_currency: string;
    total_usage: number;
    daily_tokens_used: number;
    payments: PaymentSummary[];
}

function formatDateTime(ms: number | null | undefined, fallback = "-"): string {
    if (!ms) return fallback;
    return new Date(ms).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export default function AdminUserProfilePage() {
    const { userId } = useParams<{ userId: string }>();
    const navigate = useNavigate();
    const session = useAdminSession();
    const cacheKey = userId ? `taggen_admin_user_profile_${userId}` : null;
    const [profile, setProfile] = useState<AdminUserProfile | null>(() =>
        cacheKey ? getBrowserCache<AdminUserProfile>(cacheKey, ADMIN_CACHE_TTL_MS) : null
    );
    const [loading, setLoading] = useState(
        () => !(cacheKey && getBrowserCache<AdminUserProfile>(cacheKey, ADMIN_CACHE_TTL_MS))
    );
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [copiedUid, setCopiedUid] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadProfile = useCallback(
        async (force = false) => {
            if (!session?.token || !userId || !cacheKey) return;
            if (!force) {
                const cached = getBrowserCache<AdminUserProfile>(cacheKey, ADMIN_CACHE_TTL_MS);
                if (cached) {
                    setProfile(cached);
                    setLoading(false);
                    return;
                }
            }
            setLoading(true);
            setError(null);
            try {
                const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/profile`, {
                    headers: { Authorization: `Bearer ${session.token}` },
                });
                if (!res.ok) throw new Error(`Failed to load user profile (${res.status})`);
                const data = (await res.json()) as AdminUserProfile;
                setProfile(data);
                setBrowserCache(cacheKey, data, { syncCookie: false });
            } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to load user profile");
            } finally {
                setLoading(false);
            }
        },
        [session?.token, userId, cacheKey]
    );

    useEffect(() => {
        void loadProfile(false);
    }, [loadProfile]);

    const handleTierToggle = async () => {
        if (!session?.token || !profile || !cacheKey) return;
        const nextTier = profile.tier === "pro" ? "free" : "pro";
        setBusy(true);
        try {
            const res = await fetch("/api/admin/users/tier", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${session.token}`,
                },
                body: JSON.stringify({ user_id: profile.id, tier: nextTier }),
            });
            if (!res.ok) throw new Error("Failed to update tier");
            setProfile((prev) => {
                if (!prev) return prev;
                const next = { ...prev, tier: nextTier };
                setBrowserCache(cacheKey, next, { syncCookie: false });
                return next;
            });
            removeBrowserCache(ADMIN_USERS_CACHE_KEY);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to update tier");
        } finally {
            setBusy(false);
        }
    };

    const handleBlockToggle = async () => {
        if (!session?.token || !profile || !cacheKey) return;
        setBusy(true);
        try {
            const nextBlocked = !profile.is_blocked;
            const res = await fetch("/api/admin/users/block", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${session.token}`,
                },
                body: JSON.stringify({
                    user_id: profile.id,
                    is_blocked: nextBlocked,
                    block_reason: nextBlocked ? "Suspended by administrator" : null,
                }),
            });
            if (!res.ok) throw new Error("Failed to update block status");
            setProfile((prev) => {
                if (!prev) return prev;
                const next = {
                    ...prev,
                    is_blocked: nextBlocked,
                    block_reason: nextBlocked ? "Suspended by administrator" : null,
                };
                setBrowserCache(cacheKey, next, { syncCookie: false });
                return next;
            });
            removeBrowserCache(ADMIN_USERS_CACHE_KEY);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to update block status");
        } finally {
            setBusy(false);
        }
    };

    const handleCopyUid = () => {
        if (!profile) return;
        navigator.clipboard?.writeText(profile.id);
        setCopiedUid(true);
        setTimeout(() => setCopiedUid(false), 1500);
    };

    const handleDeleteUser = async () => {
        if (!session?.token || !profile || profile.is_admin || !cacheKey) return;
        setBusy(true);
        setError(null);
        try {
            const res = await fetch(`/api/admin/users/${encodeURIComponent(profile.id)}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${session.token}` },
            });
            const payload = (await res.json().catch(() => null)) as { error?: string } | null;
            if (!res.ok) {
                throw new Error(payload?.error || `Failed to delete user (${res.status})`);
            }
            removeBrowserCache(cacheKey);
            removeBrowserCache(ADMIN_USERS_CACHE_KEY);
            navigate("/admin/users", { replace: true });
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to delete user");
            setConfirmDelete(false);
            setBusy(false);
        }
    };

    if (loading) {
        return (
            <div className="max-w-5xl mx-auto py-16 flex items-center justify-center gap-2 text-emerald-400 text-xs font-semibold">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Loading user profile...</span>
            </div>
        );
    }

    if (error || !profile) {
        return (
            <div className="max-w-3xl mx-auto space-y-4">
                <Link
                    to="/admin/users"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] text-xs font-semibold text-slate-200 hover:bg-white/[0.08]"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Users
                </Link>
                <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-xs text-rose-200">
                    {error || "User not found."}
                </div>
            </div>
        );
    }

    const displayName =
        profile.name ||
        [profile.first_name, profile.last_name].filter(Boolean).join(" ") ||
        profile.email.split("@")[0];

    return (
        <div className="max-w-5xl mx-auto space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                    to="/admin/users"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-slate-200 transition-colors"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Users</span>
                </Link>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        disabled={loading}
                        onClick={() => void loadProfile(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-bold text-slate-200 disabled:opacity-50"
                    >
                        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" /> : <RefreshCw className="w-3.5 h-3.5" />}
                        <span>Refresh</span>
                    </button>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleTierToggle()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-400/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 disabled:opacity-50 text-xs font-bold"
                    >
                        <Crown className="w-3.5 h-3.5" />
                        {profile.tier === "pro" ? "Downgrade to Free" : "Upgrade to Pro"}
                    </button>
                    <button
                        type="button"
                        disabled={busy || profile.is_admin}
                        onClick={() => void handleBlockToggle()}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border disabled:opacity-50 text-xs font-bold ${profile.is_blocked
                            ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                            : "border-rose-400/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
                            }`}
                    >
                        <Ban className="w-3.5 h-3.5" />
                        {profile.is_blocked ? "Unblock User" : "Block User"}
                    </button>
                </div>
            </div>

            {/* Header Profile Card: Name, Image, Tier, Email, Phone, UID */}
            <div className="card-modern p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                        {profile.image ? (
                            <img
                                src={profile.image}
                                alt={displayName}
                                className="w-16 h-16 rounded-2xl object-cover border border-emerald-400/30 shrink-0"
                            />
                        ) : (
                            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-emerald-400 text-slate-950 font-black text-xl flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/20">
                                {userInitials(profile.email)}
                            </div>
                        )}

                        <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-lg sm:text-xl font-black text-white truncate">
                                    {displayName}
                                </h1>
                                <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase border ${profile.tier === "pro"
                                        ? "bg-amber-500/15 text-amber-300 border-amber-400/30"
                                        : "bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
                                        }`}
                                >
                                    <Crown className="w-3 h-3" />
                                    {profile.tier}
                                </span>
                                {profile.is_blocked && (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-300 border border-rose-400/30">
                                        Blocked
                                    </span>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                                <span className="inline-flex items-center gap-1.5">
                                    <Mail className="w-3.5 h-3.5 text-sky-400" />
                                    {profile.email}
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <Phone className="w-3.5 h-3.5 text-emerald-400" />
                                    {profile.phone || "No phone"}
                                </span>
                            </div>

                            <div className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-black/40 px-2.5 py-1 text-[11px] font-mono text-slate-300">
                                <span className="text-slate-500">UID:</span>
                                <span>{profile.id}</span>
                                <button
                                    type="button"
                                    onClick={handleCopyUid}
                                    className="text-slate-400 hover:text-white"
                                    title="Copy UID"
                                >
                                    {copiedUid ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Summary KPI Cards: Total Payment, Total Spend, Total Usage */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="rounded-2xl border border-sky-400/25 bg-[#0b151e] p-4">
                    <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-semibold text-sky-200">Total Payment</span>
                        <CreditCard className="w-4 h-4 text-sky-400" />
                    </div>
                    <p className="text-2xl font-black text-white">{profile.total_payments}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Submitted payment records</p>
                </div>

                <div className="rounded-2xl border border-amber-400/25 bg-[#17140e] p-4">
                    <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-semibold text-amber-200">Total Spend</span>
                        <Wallet className="w-4 h-4 text-amber-400" />
                    </div>
                    <p className="text-2xl font-black text-white">
                        {profile.total_spend.toFixed(2)} {profile.spend_currency}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Approved payments total</p>
                </div>

                <div className="rounded-2xl border border-emerald-400/25 bg-[#0b1814] p-4">
                    <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-semibold text-emerald-200">Total Usage</span>
                        <Activity className="w-4 h-4 text-emerald-400" />
                    </div>
                    <p className="text-2xl font-black text-white">{profile.total_usage}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                        Metadata generations tracked
                    </p>
                </div>
            </div>

            {/* Personal Info & Account & Plan */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Personal Info */}
                <div className="card-modern p-5 space-y-4">
                    <div className="flex items-center gap-2 pb-2.5 border-b border-white/[0.08]">
                        <UserIcon className="w-4 h-4 text-sky-400" />
                        <h2 className="text-sm font-extrabold text-white">Personal Info</h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3">
                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                First Name
                            </p>
                            <p className="text-slate-100 font-semibold mt-0.5">
                                {profile.first_name || "-"}
                            </p>
                        </div>
                        <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3">
                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                Last Name
                            </p>
                            <p className="text-slate-100 font-semibold mt-0.5">
                                {profile.last_name || "-"}
                            </p>
                        </div>
                        <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3">
                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                Phone
                            </p>
                            <p className="text-slate-100 font-semibold mt-0.5">
                                {profile.phone || "-"}
                            </p>
                        </div>
                        <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3">
                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                City
                            </p>
                            <p className="text-slate-100 font-semibold mt-0.5">
                                {profile.city || "-"}
                            </p>
                        </div>
                        <div className="sm:col-span-2 rounded-xl border border-white/[0.08] bg-black/35 p-3">
                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-slate-400" />
                                Address
                            </p>
                            <p className="text-slate-100 font-semibold mt-0.5">
                                {[profile.address, profile.division].filter(Boolean).join(", ") || "-"}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Account & Plan */}
                <div className="card-modern p-5 space-y-4">
                    <div className="flex items-center gap-2 pb-2.5 border-b border-white/[0.08]">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <h2 className="text-sm font-extrabold text-white">Account &amp; Plan</h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3">
                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-slate-400" />
                                Member Since
                            </p>
                            <p className="text-slate-100 font-semibold mt-0.5">
                                {formatDateTime(profile.created_at)}
                            </p>
                        </div>
                        <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3">
                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                Last Profile Update
                            </p>
                            <p className="text-slate-100 font-semibold mt-0.5">
                                {formatDateTime(profile.updated_at)}
                            </p>
                        </div>
                        <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3">
                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                Expire Date
                            </p>
                            <p className="text-slate-100 font-semibold mt-0.5">
                                {formatDateTime(
                                    profile.tier_expires_at,
                                    profile.tier === "pro" ? "No expiry set" : "Free (No expiry)"
                                )}
                            </p>
                        </div>
                        <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3">
                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                Tier
                            </p>
                            <p className="text-slate-100 font-extrabold uppercase mt-0.5">
                                {profile.tier}
                            </p>
                        </div>
                        <div className="sm:col-span-2 rounded-xl border border-white/[0.08] bg-black/35 p-3">
                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                Total Usage
                            </p>
                            <p className="text-slate-100 font-semibold mt-0.5">
                                {profile.total_usage} generations
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Network & Anti-Spam Security Details */}
            <div className="card-modern p-5 space-y-4">
                <div className="flex items-center gap-2 pb-2.5 border-b border-white/[0.08]">
                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                    <h2 className="text-sm font-extrabold text-white">Network &amp; Anti-Spam Security Details</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="rounded-xl border border-sky-400/20 bg-[#0b151e] p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-sky-200/75 font-bold flex items-center gap-1.5">
                            <Globe className="w-3.5 h-3.5 text-sky-400" />
                            IP Address
                        </p>
                        <p className="text-slate-100 font-mono font-semibold mt-1 break-all">
                            {profile.last_ip || "Not Recorded"}
                        </p>
                    </div>

                    <div className="rounded-xl border border-amber-400/20 bg-[#17140e] p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-amber-200/75 font-bold">
                            MAC / Device ID
                        </p>
                        <p className="text-slate-100 font-mono font-semibold mt-1 break-all">
                            {profile.device_id || "MAC-NOT-SET"}
                        </p>
                    </div>

                    <div className="rounded-xl border border-emerald-400/20 bg-[#0b1814] p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-emerald-200/75 font-bold">
                            Consent Status
                        </p>
                        <p className="mt-1 font-semibold">
                            <span
                                className={
                                    profile.consent_status &&
                                        profile.consent_status.toLowerCase().includes("granted") &&
                                        !profile.consent_status.toLowerCase().includes("not granted")
                                        ? "text-emerald-300"
                                        : "text-amber-300"
                                }
                            >
                                {profile.consent_status || "Pending / Not Granted"}
                            </span>
                        </p>
                    </div>

                    <div className="rounded-xl border border-violet-400/20 bg-[#12111d] p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-violet-200/75 font-bold flex items-center gap-1.5">
                            <Laptop className="w-3.5 h-3.5 text-violet-400" />
                            Device Platform
                        </p>
                        <p className="text-slate-100 font-semibold mt-1">
                            {profile.device_platform || "Standard Web Client"}
                        </p>
                    </div>
                </div>
            </div>

            {/* Payment Transactions */}
            <div className="card-modern p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
                    <div className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-emerald-400" />
                        <h2 className="text-sm font-extrabold text-white">
                            Payment Transactions ({profile.payments.length})
                        </h2>
                    </div>
                    <span className="text-xs font-bold text-amber-300 bg-amber-500/10 border border-amber-400/25 px-2.5 py-1 rounded-lg">
                        Total Spent: ৳ {profile.total_spend.toLocaleString()}
                    </span>
                </div>

                {profile.payments.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                        No payment records found for this user.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-white/[0.08] text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                    <th className="py-2.5 pr-3">Pack</th>
                                    <th className="py-2.5 px-3">Method</th>
                                    <th className="py-2.5 px-3">Transaction ID</th>
                                    <th className="py-2.5 px-3">Amount</th>
                                    <th className="py-2.5 px-3">Status</th>
                                    <th className="py-2.5 pl-3 text-right">Date</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.06]">
                                {profile.payments.map((p) => (
                                    <tr key={p.id} className="hover:bg-white/[0.02]">
                                        <td className="py-2.5 pr-3 font-semibold text-white">{p.pack}</td>
                                        <td className="py-2.5 px-3 text-slate-300">{p.method}</td>
                                        <td className="py-2.5 px-3 font-mono text-slate-400">
                                            {p.transaction_id || "-"}
                                        </td>
                                        <td className="py-2.5 px-3 font-bold text-emerald-300">
                                            {p.currency === "BDT" ? "৳" : `${p.currency} `}
                                            {p.amount.toLocaleString()}
                                        </td>
                                        <td className="py-2.5 px-3">
                                            <span
                                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${p.status === "approved"
                                                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
                                                    : p.status === "rejected"
                                                        ? "bg-rose-500/15 text-rose-300 border-rose-400/30"
                                                        : "bg-amber-500/15 text-amber-300 border-amber-400/30"
                                                    }`}
                                            >
                                                {p.status}
                                            </span>
                                        </td>
                                        <td className="py-2.5 pl-3 text-right text-slate-400">
                                            {formatDateTime(p.created_at)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Access & Security Status */}
            <div className="card-modern p-5 space-y-4">
                <div className="flex items-center gap-2 pb-2.5 border-b border-white/[0.08]">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <h2 className="text-sm font-extrabold text-white">Access &amp; Security Status</h2>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-black/35 p-4">
                    <div className="space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Current Access Status
                        </p>
                        {profile.is_blocked ? (
                            <div className="space-y-1">
                                <p className="inline-flex items-center gap-1.5 text-sm font-extrabold text-rose-300">
                                    <Ban className="w-4 h-4 text-rose-400" />
                                    Blocked ({profile.block_reason || "Suspended by administrator"})
                                </p>
                                {profile.blocked_until && (
                                    <p className="text-[11px] text-slate-400">
                                        Blocked until {formatDateTime(profile.blocked_until)}
                                    </p>
                                )}
                            </div>
                        ) : (
                            <p className="inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-300">
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                Active (Unrestricted Access)
                            </p>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleTierToggle()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-400/30 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 disabled:opacity-50 text-xs font-bold transition-colors"
                        >
                            <Crown className="w-3.5 h-3.5 text-amber-400" />
                            Change Tier ({profile.tier === "pro" ? "Set Free" : "Set Pro"})
                        </button>
                        <button
                            type="button"
                            disabled={busy || profile.is_admin}
                            onClick={() => void handleBlockToggle()}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border disabled:opacity-50 text-xs font-bold transition-colors ${profile.is_blocked
                                ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                                : "border-rose-400/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                                }`}
                        >
                            <Ban className="w-3.5 h-3.5" />
                            {profile.is_blocked ? "Unblock User" : "Block User"}
                        </button>
                    </div>
                </div>
            </div>

            {/* Danger Zone */}
            <div className="rounded-2xl border border-rose-500/30 bg-rose-950/15 p-5 space-y-4">
                <div className="flex items-center gap-2 pb-2.5 border-b border-rose-500/20">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <h2 className="text-sm font-extrabold text-rose-300">Danger Zone</h2>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-rose-500/20 bg-black/35 p-4">
                    <div className="space-y-1">
                        <p className="text-xs font-extrabold text-white">Delete User Account</p>
                        <p className="text-xs text-slate-400">
                            Permanently delete this user profile and all associated data.
                        </p>
                    </div>

                    {confirmDelete ? (
                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmDelete(false)}
                                className="px-3 py-2 rounded-xl border border-white/[0.1] bg-white/[0.05] text-xs font-semibold text-slate-200 hover:bg-white/[0.1]"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={busy || profile.is_admin}
                                onClick={() => void handleDeleteUser()}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-extrabold text-xs disabled:opacity-50 transition-colors"
                            >
                                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                                Confirm Delete
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            disabled={busy || profile.is_admin}
                            onClick={() => setConfirmDelete(true)}
                            title={profile.is_admin ? "Admin accounts cannot be deleted here" : "Delete this user"}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 font-bold text-xs disabled:opacity-40 transition-colors shrink-0"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete User
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
