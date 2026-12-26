import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertTriangle,
    Ban,
    Check,
    CheckCircle2,
    Copy,
    Crown,
    Eye,
    Loader2,
    RefreshCw,
    Search,
    ShieldAlert,
    User as UserIcon,
    X,
} from "lucide-react";
import { useAdminSession } from "@/lib/auth/adminSession";
import { getBrowserCache, removeBrowserCache, setBrowserCache } from "@/lib/cache/browserCache";

const ADMIN_USERS_CACHE_KEY = "taggen_admin_users";
const ADMIN_CACHE_TTL_MS = 5 * 60 * 1000;

interface UserItem {
    id: string;
    email: string;
    name: string | null;
    first_name: string | null;
    last_name: string | null;
    phone: string | null;
    tier: string;
    is_admin: boolean;
    is_blocked: boolean;
    created_at: number;
    updated_at: number;
    last_active_at: number;
    last_ip: string | null;
    device_id: string | null;
    blocked_until: number | null;
    multi_account_reasons: string[];
    multi_account_group: string | null;
}

interface FullUserProfile {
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
    has_seen_pro_modal: boolean;
    has_seen_free_modal: boolean;
    last_ip: string | null;
    device_id: string | null;
    last_active_at: number;
    created_at: number;
    updated_at: number;
}

function formatDateTime(ms: number | null | undefined): { date: string; time: string } {
    if (!ms) return { date: "-", time: "" };
    const dt = new Date(ms);
    return {
        date: dt.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }),
        time: dt.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
    };
}

export default function AdminUsersPage() {
    const session = useAdminSession();
    const [users, setUsers] = useState<UserItem[]>(
        () => getBrowserCache<UserItem[]>(ADMIN_USERS_CACHE_KEY, ADMIN_CACHE_TTL_MS) || []
    );
    const [search, setSearch] = useState("");
    const [tierFilter, setTierFilter] = useState<"all" | "free" | "pro">("all");
    const [onlyMultiAccount, setOnlyMultiAccount] = useState(false);
    const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
    const [loading, setLoading] = useState(
        () => !getBrowserCache<UserItem[]>(ADMIN_USERS_CACHE_KEY, ADMIN_CACHE_TTL_MS)
    );
    const [busyId, setBusyId] = useState<string | null>(null);
    const [copiedUid, setCopiedUid] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const [profileUser, setProfileUser] = useState<FullUserProfile | null>(null);
    const [profileSummary, setProfileSummary] = useState<UserItem | null>(null);
    const [profileLoading, setProfileLoading] = useState(false);

    const loadUsers = useCallback(
        async (force = false) => {
            if (!session?.token) return;
            if (!force) {
                const cached = getBrowserCache<UserItem[]>(ADMIN_USERS_CACHE_KEY, ADMIN_CACHE_TTL_MS);
                if (cached) {
                    setUsers(cached);
                    setLoading(false);
                    return;
                }
            }
            setLoading(true);
            setError(null);
            try {
                const res = await fetch("/api/admin/users", {
                    headers: { Authorization: `Bearer ${session.token}` },
                });
                if (!res.ok) throw new Error("Failed to load users");
                const data = (await res.json()) as UserItem[];
                const list = Array.isArray(data) ? data : [];
                setUsers(list);
                setBrowserCache(ADMIN_USERS_CACHE_KEY, list, { syncCookie: false });
            } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to load users");
            } finally {
                setLoading(false);
            }
        },
        [session?.token]
    );

    useEffect(() => {
        void loadUsers(false);
    }, [loadUsers]);

    const handleTierToggle = async (user: UserItem) => {
        if (!session?.token) return;
        const nextTier = user.tier === "pro" ? "free" : "pro";
        setBusyId(user.id);
        try {
            const res = await fetch("/api/admin/users/tier", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${session.token}`,
                },
                body: JSON.stringify({ user_id: user.id, tier: nextTier }),
            });
            if (!res.ok) throw new Error("Failed to update tier");
            const updated = (await res.json()) as UserItem;
            setUsers((prev) => {
                const next = prev.map((u) =>
                    u.id === updated.id
                        ? {
                              ...updated,
                              multi_account_reasons: u.multi_account_reasons,
                              multi_account_group: u.multi_account_group,
                          }
                        : u
                );
                setBrowserCache(ADMIN_USERS_CACHE_KEY, next, { syncCookie: false });
                return next;
            });
            removeBrowserCache(`taggen_admin_user_profile_${updated.id}`);
            if (profileUser?.id === updated.id) {
                setProfileUser((prev) => (prev ? { ...prev, tier: updated.tier } : prev));
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to update tier");
        } finally {
            setBusyId(null);
        }
    };

    const handleBlockToggle = async (user: UserItem) => {
        if (!session?.token) return;
        setBusyId(user.id);
        try {
            const res = await fetch("/api/admin/users/block", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${session.token}`,
                },
                body: JSON.stringify({
                    user_id: user.id,
                    is_blocked: !user.is_blocked,
                    block_reason: !user.is_blocked ? "Suspended by administrator" : null,
                }),
            });
            if (!res.ok) throw new Error("Failed to update user status");
            const updated = (await res.json()) as UserItem;
            setUsers((prev) => {
                const next = prev.map((u) =>
                    u.id === updated.id
                        ? {
                              ...updated,
                              multi_account_reasons: u.multi_account_reasons,
                              multi_account_group: u.multi_account_group,
                          }
                        : u
                );
                setBrowserCache(ADMIN_USERS_CACHE_KEY, next, { syncCookie: false });
                return next;
            });
            removeBrowserCache(`taggen_admin_user_profile_${updated.id}`);
            if (profileUser?.id === updated.id) {
                setProfileUser((prev) =>
                    prev
                        ? {
                              ...prev,
                              is_blocked: updated.is_blocked,
                              blocked_until: updated.blocked_until,
                          }
                        : prev
                );
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to update block status");
        } finally {
            setBusyId(null);
        }
    };

    const handleViewProfile = async (user: UserItem) => {
        if (!session?.token) return;
        setProfileSummary(user);
        setProfileLoading(true);
        setProfileUser(null);
        try {
            const res = await fetch(`/api/admin/users/details?user_id=${encodeURIComponent(user.id)}`, {
                headers: { Authorization: `Bearer ${session.token}` },
            });
            if (!res.ok) throw new Error("Failed to load user profile");
            const details = (await res.json()) as FullUserProfile;
            setProfileUser(details);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to load user profile");
            setProfileSummary(null);
        } finally {
            setProfileLoading(false);
        }
    };

    const handleCopyUid = (uid: string) => {
        navigator.clipboard?.writeText(uid);
        setCopiedUid(uid);
        setTimeout(() => setCopiedUid(null), 1500);
    };

    const multiAccountUsers = useMemo(
        () => users.filter((u) => u.multi_account_reasons && u.multi_account_reasons.length > 0),
        [users]
    );

    const multiGroups = useMemo(() => {
        const map = new Map<string, { group: string; count: number; reasons: Set<string> }>();
        for (const u of multiAccountUsers) {
            if (!u.multi_account_group) continue;
            const entry = map.get(u.multi_account_group) || {
                group: u.multi_account_group,
                count: 0,
                reasons: new Set<string>(),
            };
            entry.count += 1;
            u.multi_account_reasons.forEach((r) => entry.reasons.add(r));
            map.set(u.multi_account_group, entry);
        }
        return Array.from(map.values());
    }, [multiAccountUsers]);

    const tierCounts = useMemo(
        () => ({
            all: users.length,
            free: users.filter((u) => u.tier.toLowerCase() === "free").length,
            pro: users.filter((u) => u.tier.toLowerCase() === "pro").length,
        }),
        [users]
    );

    const filtered = useMemo(() => {
        return users.filter((u) => {
            if (tierFilter !== "all" && u.tier.toLowerCase() !== tierFilter) return false;
            if (onlyMultiAccount && u.multi_account_reasons.length === 0) return false;
            if (selectedGroup && u.multi_account_group !== selectedGroup) return false;

            const q = search.trim().toLowerCase();
            if (!q) return true;
            const fullName = `${u.first_name || ""} ${u.last_name || ""} ${u.name || ""}`.toLowerCase();
            return (
                fullName.includes(q) ||
                u.email.toLowerCase().includes(q) ||
                (u.phone || "").toLowerCase().includes(q) ||
                u.id.toLowerCase().includes(q)
            );
        });
    }, [onlyMultiAccount, search, selectedGroup, tierFilter, users]);

    return (
        <div className="max-w-7xl mx-auto space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black text-white">Users</h1>
                    <p className="text-xs text-slate-400">
                        Manage user accounts, inspect full profiles, and detect multi-account activity
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => void loadUsers(true)}
                    disabled={loading}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-bold text-slate-200 disabled:opacity-50"
                >
                    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    <span>Refresh</span>
                </button>
            </div>

            {/* Multi-Account Detector Panel */}
            <div className="rounded-2xl border border-amber-400/25 bg-[#17140e] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
                            <ShieldAlert className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                                Multi-Account Detector
                            </h2>
                            <p className="text-[11px] text-slate-400">
                                Flags shared Device ID, IP address, Phone number, Gmail alias, or matching Name
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <span
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                multiAccountUsers.length > 0
                                    ? "bg-amber-500/15 text-amber-200 border-amber-400/30"
                                    : "bg-emerald-500/10 text-emerald-300 border-emerald-400/25"
                            }`}
                        >
                            {multiAccountUsers.length} flagged{" "}
                            {multiAccountUsers.length === 1 ? "account" : "accounts"}
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                setOnlyMultiAccount((prev) => !prev);
                                setSelectedGroup(null);
                            }}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                                onlyMultiAccount
                                    ? "bg-amber-400 text-slate-950 border-amber-300"
                                    : "bg-white/[0.04] text-slate-200 border-white/[0.1] hover:bg-white/[0.08]"
                            }`}
                        >
                            {onlyMultiAccount ? "Showing Flagged Only" : "Filter Flagged"}
                        </button>
                    </div>
                </div>

                {multiGroups.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {selectedGroup && (
                            <button
                                type="button"
                                onClick={() => setSelectedGroup(null)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-white/10 text-white hover:bg-white/15"
                            >
                                <X className="w-3 h-3" />
                                Clear cluster
                            </button>
                        )}
                        {multiGroups.map((g) => (
                            <button
                                key={g.group}
                                type="button"
                                onClick={() =>
                                    setSelectedGroup((curr) => (curr === g.group ? null : g.group))
                                }
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                    selectedGroup === g.group
                                        ? "bg-amber-400 text-slate-950 border-amber-300 font-bold"
                                        : "bg-black/35 text-amber-200 border-amber-400/25 hover:bg-amber-500/15"
                                }`}
                            >
                                <AlertTriangle className="w-3 h-3" />
                                <span>{g.group}</span>
                                <span className="opacity-75">({g.count})</span>
                            </button>
                        ))}
                    </div>
                ) : (
                    !loading && (
                        <p className="text-[11px] text-slate-400">
                            No duplicate device, IP, phone, or email-alias clusters detected right now.
                        </p>
                    )
                )}
            </div>

            {/* Search & Tier Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                    <div className="flex-1 min-w-[240px] max-w-lg flex items-center gap-2 rounded-xl border border-white/[0.12] bg-black/40 px-3 py-2 focus-within:border-emerald-400/50">
                        <Search className="w-4 h-4 text-slate-500 shrink-0" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search using name, email, phone, or UID..."
                            className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 outline-none"
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => setSearch("")}
                                className="text-slate-400 hover:text-white"
                                title="Clear search"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    <div className="inline-flex items-center gap-1 rounded-xl border border-white/[0.1] bg-black/40 p-1">
                        {(["all", "free", "pro"] as const).map((tierOption) => {
                            const active = tierFilter === tierOption;
                            return (
                                <button
                                    key={tierOption}
                                    type="button"
                                    onClick={() => setTierFilter(tierOption)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize transition-colors ${
                                        active
                                            ? tierOption === "pro"
                                                ? "bg-amber-400 text-slate-950"
                                                : "bg-emerald-400 text-slate-950"
                                            : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                                    }`}
                                >
                                    {tierOption} ({tierCounts[tierOption]})
                                </button>
                            );
                        })}
                    </div>
                </div>

                <span className="text-xs text-slate-400">
                    Showing <strong className="text-white">{filtered.length}</strong> of {users.length} users
                </span>
            </div>

            {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                    {error}
                </div>
            )}

            {/* Users Table */}
            <div className="card-modern !p-0 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-white/[0.08] bg-white/[0.025] text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                <th className="px-3.5 py-3">First Name</th>
                                <th className="px-3.5 py-3">Last Name</th>
                                <th className="px-3.5 py-3">Email</th>
                                <th className="px-3.5 py-3">UID</th>
                                <th className="px-3.5 py-3">Tier</th>
                                <th className="px-3.5 py-3">Created Date</th>
                                <th className="px-3.5 py-3">Last Active</th>
                                <th className="px-3.5 py-3 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06] text-xs">
                            {filtered.map((u) => {
                                const created = formatDateTime(u.created_at);
                                const active = formatDateTime(u.last_active_at || u.updated_at);
                                const isFlagged = u.multi_account_reasons.length > 0;

                                return (
                                    <tr
                                        key={u.id}
                                        className={`hover:bg-white/[0.025] ${
                                            isFlagged ? "bg-amber-500/[0.03]" : ""
                                        }`}
                                    >
                                        <td className="px-3.5 py-3 font-semibold text-white whitespace-nowrap">
                                            {u.first_name || "-"}
                                        </td>
                                        <td className="px-3.5 py-3 font-semibold text-slate-200 whitespace-nowrap">
                                            {u.last_name || "-"}
                                        </td>
                                        <td className="px-3.5 py-3">
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-semibold text-white">{u.email}</span>
                                                    {u.is_blocked && (
                                                        <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/30 text-[10px] font-bold text-rose-300">
                                                            Blocked
                                                        </span>
                                                    )}
                                                </div>
                                                {u.phone && (
                                                    <p className="text-[11px] text-slate-400">{u.phone}</p>
                                                )}
                                                {isFlagged && (
                                                    <div className="flex flex-wrap gap-1">
                                                        {u.multi_account_reasons.map((reason) => (
                                                            <span
                                                                key={reason}
                                                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-400/30"
                                                            >
                                                                <AlertTriangle className="w-2.5 h-2.5" />
                                                                {reason}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-3.5 py-3">
                                            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-300 bg-white/[0.04] border border-white/[0.08] rounded-lg px-2 py-1">
                                                <span className="max-w-[130px] truncate" title={u.id}>
                                                    {u.id}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyUid(u.id)}
                                                    className="text-slate-400 hover:text-white"
                                                    title="Copy UID"
                                                >
                                                    {copiedUid === u.id ? (
                                                        <Check className="w-3 h-3 text-emerald-400" />
                                                    ) : (
                                                        <Copy className="w-3 h-3" />
                                                    )}
                                                </button>
                                            </div>
                                        </td>
                                        <td className="px-3.5 py-3 whitespace-nowrap">
                                            <span
                                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                                                    u.tier === "pro"
                                                        ? "bg-amber-500/15 text-amber-300 border-amber-400/30"
                                                        : "bg-emerald-500/10 text-emerald-300 border-emerald-400/25"
                                                }`}
                                            >
                                                {u.tier}
                                            </span>
                                        </td>
                                        <td className="px-3.5 py-3 whitespace-nowrap">
                                            <p className="text-slate-200">{created.date}</p>
                                            <p className="text-[11px] text-slate-500">{created.time}</p>
                                        </td>
                                        <td className="px-3.5 py-3 whitespace-nowrap">
                                            <p className="text-slate-200">{active.date}</p>
                                            <p className="text-[11px] text-slate-500">{active.time}</p>
                                        </td>
                                        <td className="px-3.5 py-3 text-right whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1.5">
                                                <Link
                                                    to={`/admin/users/${encodeURIComponent(u.id)}/profile`}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-400/30 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20 text-[11px] font-bold"
                                                >
                                                    <Eye className="w-3 h-3" />
                                                    Full Profile
                                                </Link>
                                                <button
                                                    type="button"
                                                    disabled={busyId === u.id}
                                                    onClick={() => void handleTierToggle(u)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-400/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 disabled:opacity-40 text-[11px] font-bold"
                                                >
                                                    <Crown className="w-3 h-3" />
                                                    {u.tier === "pro" ? "Set Free" : "Set Pro"}
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyId === u.id || u.is_admin}
                                                    onClick={() => void handleBlockToggle(u)}
                                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border disabled:opacity-40 text-[11px] font-bold ${
                                                        u.is_blocked
                                                            ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                                                            : "border-rose-400/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
                                                    }`}
                                                >
                                                    <Ban className="w-3 h-3" />
                                                    {u.is_blocked ? "Unblock" : "Block"}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            {!loading && filtered.length === 0 && (
                                <tr>
                                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                                        No users match your filter.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Full Profile Modal */}
            {(profileSummary || profileLoading) && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
                    <div className="w-full max-w-2xl rounded-2xl border border-emerald-500/25 bg-[#0b1510] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
                        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300">
                                    <UserIcon className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-extrabold text-white">Full User Profile</h3>
                                    <p className="text-[11px] text-slate-400 font-mono">
                                        {profileSummary?.id}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setProfileSummary(null);
                                    setProfileUser(null);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto custom-scrollbar space-y-4 text-xs">
                            {profileLoading ? (
                                <div className="py-12 flex items-center justify-center gap-2 text-emerald-400">
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    <span>Loading full profile...</span>
                                </div>
                            ) : profileUser ? (
                                <>
                                    {profileSummary && profileSummary.multi_account_reasons.length > 0 && (
                                        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 space-y-1.5">
                                            <div className="flex items-center gap-1.5 font-bold text-amber-200">
                                                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                                                Multi-Account Signals Detected
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {profileSummary.multi_account_reasons.map((r) => (
                                                    <span
                                                        key={r}
                                                        className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/20 text-amber-200 border border-amber-400/30"
                                                    >
                                                        {r}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                                First Name
                                            </p>
                                            <p className="text-slate-100 font-semibold mt-0.5">
                                                {profileUser.first_name || "-"}
                                            </p>
                                        </div>
                                        <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                                Last Name
                                            </p>
                                            <p className="text-slate-100 font-semibold mt-0.5">
                                                {profileUser.last_name || "-"}
                                            </p>
                                        </div>
                                        <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                                Email
                                            </p>
                                            <p className="text-slate-100 font-semibold mt-0.5 break-all">
                                                {profileUser.email}
                                            </p>
                                        </div>
                                        <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                                Phone
                                            </p>
                                            <p className="text-slate-100 font-semibold mt-0.5">
                                                {profileUser.phone || "-"}
                                            </p>
                                        </div>
                                        <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                                Tier & Role
                                            </p>
                                            <p className="text-slate-100 font-bold uppercase mt-0.5">
                                                {profileUser.tier}
                                                {profileUser.is_admin ? " • ADMIN" : ""}
                                            </p>
                                        </div>
                                        <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                                Account Status
                                            </p>
                                            <p className="mt-0.5 font-semibold">
                                                {profileUser.is_blocked ? (
                                                    <span className="text-rose-300">
                                                        Blocked ({profileUser.block_reason || "No reason"})
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 text-emerald-300">
                                                        <CheckCircle2 className="w-3.5 h-3.5" /> Active
                                                    </span>
                                                )}
                                            </p>
                                        </div>
                                        <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                                Created Date & Time
                                            </p>
                                            <p className="text-slate-100 mt-0.5">
                                                {new Date(profileUser.created_at).toLocaleString()}
                                            </p>
                                        </div>
                                        <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                                Last Active Date & Time
                                            </p>
                                            <p className="text-slate-100 mt-0.5">
                                                {new Date(profileUser.last_active_at).toLocaleString()}
                                            </p>
                                        </div>
                                        <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                                Last IP Address
                                            </p>
                                            <p className="text-slate-200 font-mono mt-0.5">
                                                {profileUser.last_ip || "-"}
                                            </p>
                                        </div>
                                        <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3">
                                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                                Device ID
                                            </p>
                                            <p className="text-slate-200 font-mono mt-0.5 break-all">
                                                {profileUser.device_id || "-"}
                                            </p>
                                        </div>
                                        <div className="sm:col-span-2 rounded-xl border border-white/[0.08] bg-black/30 p-3">
                                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                                Location / Address
                                            </p>
                                            <p className="text-slate-200 mt-0.5">
                                                {[profileUser.address, profileUser.city, profileUser.division]
                                                    .filter(Boolean)
                                                    .join(", ") || "-"}
                                            </p>
                                        </div>
                                    </div>
                                </>
                            ) : null}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
