import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    Activity,
    Clock,
    Crown,
    Database,
    Globe,
    Loader2,
    RefreshCw,
    Sliders,
    Sparkles,
    Users,
} from "lucide-react";
import { useAdminSession } from "@/lib/auth/adminSession";
import { getBrowserCache, setBrowserCache } from "@/lib/cache/browserCache";

const ADMIN_USERS_CACHE_KEY = "taggen_admin_users";
const ADMIN_PAYMENTS_CACHE_KEY = "taggen_admin_payments";
const ADMIN_HEALTH_CACHE_KEY = "taggen_admin_system_health";
const ADMIN_DASHBOARD_TTL_MS = 5 * 60 * 1000;

interface UserRow {
    id: string;
    email: string;
    name: string | null;
    first_name: string | null;
    last_name: string | null;
    tier: string;
    is_admin: boolean;
    is_blocked: boolean;
    created_at: number;
}

interface PaymentRow {
    id: string;
    user_email: string;
    pack: string;
    amount: number;
    currency: string;
    status: string;
    created_at: number;
}

interface SystemHealth {
    connected: boolean;
    latency_ms: number;
    users_in_db: number;
    region: string;
    checked_at: number;
}

export default function AdminDashboardPage() {
    const session = useAdminSession();
    const [users, setUsers] = useState<UserRow[]>(
        () => getBrowserCache<UserRow[]>(ADMIN_USERS_CACHE_KEY, ADMIN_DASHBOARD_TTL_MS) || []
    );
    const [payments, setPayments] = useState<PaymentRow[]>(
        () => getBrowserCache<PaymentRow[]>(ADMIN_PAYMENTS_CACHE_KEY, ADMIN_DASHBOARD_TTL_MS) || []
    );
    const [health, setHealth] = useState<SystemHealth | null>(
        () => getBrowserCache<SystemHealth>(ADMIN_HEALTH_CACHE_KEY, ADMIN_DASHBOARD_TTL_MS)
    );
    const [loading, setLoading] = useState(
        () =>
            !getBrowserCache<UserRow[]>(ADMIN_USERS_CACHE_KEY, ADMIN_DASHBOARD_TTL_MS) ||
            !getBrowserCache<PaymentRow[]>(ADMIN_PAYMENTS_CACHE_KEY, ADMIN_DASHBOARD_TTL_MS) ||
            !getBrowserCache<SystemHealth>(ADMIN_HEALTH_CACHE_KEY, ADMIN_DASHBOARD_TTL_MS)
    );
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadDashboard = useCallback(
        async (isManualRefresh = false) => {
            if (!session?.token) return;
            const cachedUsers = isManualRefresh
                ? null
                : getBrowserCache<UserRow[]>(ADMIN_USERS_CACHE_KEY, ADMIN_DASHBOARD_TTL_MS);
            const cachedPayments = isManualRefresh
                ? null
                : getBrowserCache<PaymentRow[]>(ADMIN_PAYMENTS_CACHE_KEY, ADMIN_DASHBOARD_TTL_MS);
            const cachedHealth = isManualRefresh
                ? null
                : getBrowserCache<SystemHealth>(ADMIN_HEALTH_CACHE_KEY, ADMIN_DASHBOARD_TTL_MS);

            if (cachedUsers && cachedPayments && cachedHealth) {
                setUsers(cachedUsers);
                setPayments(cachedPayments);
                setHealth(cachedHealth);
                setLoading(false);
                return;
            }

            if (isManualRefresh) setRefreshing(true);
            else setLoading(true);
            setError(null);

            const headers = { Authorization: `Bearer ${session.token}` };
            try {
                const [u, p, h] = await Promise.all([
                    cachedUsers
                        ? Promise.resolve(cachedUsers)
                        : fetch("/api/admin/users", { headers }).then((r) =>
                              r.ok ? r.json() : Promise.reject(new Error("Failed to load users"))
                          ),
                    cachedPayments
                        ? Promise.resolve(cachedPayments)
                        : fetch("/api/admin/payments", { headers }).then((r) =>
                              r.ok ? r.json() : []
                          ),
                    cachedHealth
                        ? Promise.resolve(cachedHealth)
                        : fetch("/api/admin/system-health", { headers }).then((r) =>
                              r.ok ? r.json() : null
                          ),
                ]);

                const resolvedUsers = Array.isArray(u) ? u : [];
                const resolvedPayments = Array.isArray(p) ? p : [];
                setUsers(resolvedUsers);
                setPayments(resolvedPayments);
                if (!cachedUsers) {
                    setBrowserCache(ADMIN_USERS_CACHE_KEY, resolvedUsers, { syncCookie: false });
                }
                if (!cachedPayments) {
                    setBrowserCache(ADMIN_PAYMENTS_CACHE_KEY, resolvedPayments, { syncCookie: false });
                }
                if (h) {
                    const resolvedHealth = h as SystemHealth;
                    setHealth(resolvedHealth);
                    if (!cachedHealth) {
                        setBrowserCache(ADMIN_HEALTH_CACHE_KEY, resolvedHealth, { syncCookie: true });
                    }
                }
            } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to load dashboard");
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [session?.token]
    );

    useEffect(() => {
        void loadDashboard(false);
    }, [loadDashboard]);

    const totalUsers = users.length;
    const freeUsers = users.filter((u) => u.tier.toLowerCase() === "free").length;
    const proUsers = users.filter((u) => u.tier.toLowerCase() === "pro").length;
    const conversionRate =
        totalUsers > 0 ? ((proUsers / totalUsers) * 100).toFixed(1) : "0.0";

    const checkedTime = health?.checked_at
        ? new Date(health.checked_at).toLocaleTimeString(undefined, {
              hour: "numeric",
              minute: "2-digit",
              second: "2-digit",
          })
        : "-";

    return (
        <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black text-white">Dashboard</h1>
                    <p className="text-xs text-slate-400">Overview of your platform</p>
                </div>

                <button
                    type="button"
                    disabled={loading || refreshing}
                    onClick={() => void loadDashboard(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] px-3 py-2 text-xs font-semibold text-slate-200 disabled:opacity-50 transition-colors"
                >
                    {loading || refreshing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                    ) : (
                        <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    <span>Refresh</span>
                </button>
            </div>

            {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                    {error}
                </div>
            )}

            {/* Total Users / Free Users / Pro Users */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Link
                    to="/admin/users"
                    className="rounded-2xl border border-sky-400/25 bg-[#0b151e] p-5 hover:border-sky-400/45 transition-colors"
                >
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-sky-200">Total Users</span>
                        <Users className="w-4 h-4 text-sky-400" />
                    </div>
                    <p className="text-3xl font-black text-white">{totalUsers}</p>
                </Link>

                <Link
                    to="/admin/users"
                    className="rounded-2xl border border-emerald-400/25 bg-[#0b1814] p-5 hover:border-emerald-400/45 transition-colors"
                >
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-emerald-200">Free Users</span>
                        <Sparkles className="w-4 h-4 text-emerald-400" />
                    </div>
                    <p className="text-3xl font-black text-white">{freeUsers}</p>
                </Link>

                <Link
                    to="/admin/users"
                    className="rounded-2xl border border-amber-400/25 bg-[#17140e] p-5 hover:border-amber-400/45 transition-colors"
                >
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-amber-200">Pro Users</span>
                        <Crown className="w-4 h-4 text-amber-400" />
                    </div>
                    <p className="text-3xl font-black text-white">{proUsers}</p>
                </Link>
            </div>

            {/* Supabase Connection & Pro Conversion */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 card-modern p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
                                <Database className="w-4 h-4" />
                            </div>
                            <div>
                                <h2 className="text-sm font-extrabold text-white">Supabase Connection</h2>
                                <p className="text-xs text-slate-400">Database health and latency</p>
                            </div>
                        </div>

                        <span
                            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border ${
                                health?.connected
                                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
                                    : "bg-rose-500/15 text-rose-300 border-rose-400/30"
                            }`}
                        >
                            <span
                                className={`w-2 h-2 rounded-full ${
                                    health?.connected ? "bg-emerald-400 animate-pulse" : "bg-rose-400"
                                }`}
                            />
                            {health ? (health.connected ? "Connected" : "Disconnected") : "Checking..."}
                        </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3.5">
                            <p className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                                Latency
                            </p>
                            <p className="text-lg font-black text-white mt-1">
                                {health ? `${health.latency_ms}ms` : "-"}
                            </p>
                        </div>

                        <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3.5">
                            <p className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-sky-400" />
                                Users in DB
                            </p>
                            <p className="text-lg font-black text-white mt-1">
                                {health ? health.users_in_db : totalUsers}
                            </p>
                        </div>

                        <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3.5">
                            <p className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                                <Globe className="w-3.5 h-3.5 text-violet-400" />
                                Region
                            </p>
                            <p className="text-sm font-bold text-slate-100 mt-1.5 truncate" title={health?.region}>
                                {health?.region || "-"}
                            </p>
                        </div>

                        <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3.5">
                            <p className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-amber-400" />
                                Checked
                            </p>
                            <p className="text-sm font-bold text-slate-100 mt-1.5">{checkedTime}</p>
                        </div>
                    </div>
                </div>

                {/* Pro Conversion */}
                <div className="card-modern p-5 flex flex-col justify-between gap-4 border border-amber-400/20 bg-[#14120c]">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-extrabold text-white">Pro Conversion</h2>
                            <p className="text-xs text-slate-400">Free to Pro upgrade rate</p>
                        </div>
                        <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
                            <Crown className="w-4 h-4" />
                        </div>
                    </div>

                    <div className="space-y-2.5">
                        <p className="text-3xl font-black text-amber-300">{conversionRate}%</p>
                        <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
                                style={{ width: `${Math.min(100, Number(conversionRate))}%` }}
                            />
                        </div>
                        <p className="text-xs text-slate-300 font-medium">
                            {proUsers} of {totalUsers} users upgraded to Pro
                        </p>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="card-modern p-4 space-y-3">
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold text-white">Recent Users</h2>
                        <Link to="/admin/users" className="text-xs font-semibold text-emerald-400 hover:underline">
                            View all
                        </Link>
                    </div>
                    <div className="space-y-2">
                        {users.slice(0, 5).map((u) => {
                            const fullName =
                                [u.first_name, u.last_name].filter(Boolean).join(" ") ||
                                u.name ||
                                "No name";
                            return (
                                <Link
                                    key={u.id}
                                    to={`/admin/users/${encodeURIComponent(u.id)}/profile`}
                                    className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.05] px-3 py-2 transition-colors"
                                >
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-slate-100 truncate">{u.email}</p>
                                        <p className="text-[11px] text-slate-500">{fullName}</p>
                                    </div>
                                    <span
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                                            u.tier === "pro"
                                                ? "bg-amber-500/15 text-amber-300 border-amber-400/30"
                                                : "bg-emerald-500/10 text-emerald-300 border-emerald-400/25"
                                        }`}
                                    >
                                        {u.tier}
                                    </span>
                                </Link>
                            );
                        })}
                        {!loading && users.length === 0 && (
                            <p className="text-xs text-slate-500 py-4 text-center">No users found.</p>
                        )}
                    </div>
                </div>

                <div className="card-modern p-4 space-y-3">
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold text-white">Recent Payments</h2>
                        <Link to="/admin/payments" className="text-xs font-semibold text-emerald-400 hover:underline">
                            Manage
                        </Link>
                    </div>
                    <div className="space-y-2">
                        {payments.slice(0, 5).map((p) => (
                            <div
                                key={p.id}
                                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2"
                            >
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-100 truncate">{p.user_email}</p>
                                    <p className="text-[11px] text-slate-500">
                                        {p.pack} • {p.amount} {p.currency}
                                    </p>
                                </div>
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border border-white/10 bg-white/5 text-slate-300">
                                    {p.status}
                                </span>
                            </div>
                        ))}
                        {!loading && payments.length === 0 && (
                            <div className="py-6 text-center space-y-2">
                                <p className="text-xs text-slate-500">No payments recorded yet.</p>
                                <Link
                                    to="/admin/tier-limits"
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:underline"
                                >
                                    <Sliders className="w-3.5 h-3.5" />
                                    Configure Tier Limits
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
