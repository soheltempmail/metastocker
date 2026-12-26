import { useCallback, useEffect, useState } from "react";
import { Check, CreditCard, Loader2, RefreshCw, Search, X } from "lucide-react";
import { useAdminSession } from "@/lib/auth/adminSession";
import { getBrowserCache, removeBrowserCache, setBrowserCache } from "@/lib/cache/browserCache";

const ADMIN_PAYMENTS_CACHE_KEY = "taggen_admin_payments";
const ADMIN_USERS_CACHE_KEY = "taggen_admin_users";
const ADMIN_CACHE_TTL_MS = 5 * 60 * 1000;

interface PaymentItem {
    id: string;
    user_id: string;
    user_email: string;
    user_name: string;
    pack: string;
    amount: number;
    currency: string;
    method: string;
    sender_phone: string | null;
    sender_email: string;
    transaction_id: string | null;
    status: string;
    created_at: number;
}

export default function AdminPaymentsPage() {
    const session = useAdminSession();
    const [payments, setPayments] = useState<PaymentItem[]>(
        () => getBrowserCache<PaymentItem[]>(ADMIN_PAYMENTS_CACHE_KEY, ADMIN_CACHE_TTL_MS) || []
    );
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [loading, setLoading] = useState(
        () => !getBrowserCache<PaymentItem[]>(ADMIN_PAYMENTS_CACHE_KEY, ADMIN_CACHE_TTL_MS)
    );
    const [updatingId, setUpdatingId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const loadPayments = useCallback(
        async (force = false) => {
            if (!session?.token) return;
            if (!force) {
                const cached = getBrowserCache<PaymentItem[]>(
                    ADMIN_PAYMENTS_CACHE_KEY,
                    ADMIN_CACHE_TTL_MS
                );
                if (cached) {
                    setPayments(cached);
                    setLoading(false);
                    return;
                }
            }
            setLoading(true);
            setError(null);
            try {
                const res = await fetch("/api/admin/payments", {
                    headers: { Authorization: `Bearer ${session.token}` },
                });
                if (!res.ok) throw new Error("Failed to load payments");
                const data = (await res.json()) as PaymentItem[];
                const list = Array.isArray(data) ? data : [];
                setPayments(list);
                setBrowserCache(ADMIN_PAYMENTS_CACHE_KEY, list, { syncCookie: false });
            } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to load payments");
            } finally {
                setLoading(false);
            }
        },
        [session?.token]
    );

    useEffect(() => {
        void loadPayments(false);
    }, [loadPayments]);

    const handleStatusChange = async (paymentId: string, status: "approved" | "rejected") => {
        if (!session?.token) return;
        setUpdatingId(paymentId);
        try {
            const res = await fetch("/api/admin/payments/status", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${session.token}`,
                },
                body: JSON.stringify({ payment_id: paymentId, status }),
            });
            if (!res.ok) throw new Error("Failed to update payment status");
            const updated = (await res.json()) as PaymentItem;
            setPayments((prev) => {
                const next = prev.map((p) => (p.id === updated.id ? updated : p));
                setBrowserCache(ADMIN_PAYMENTS_CACHE_KEY, next, { syncCookie: false });
                return next;
            });
            // Payment approval can upgrade user tier, so invalidate cached users & profile
            removeBrowserCache(ADMIN_USERS_CACHE_KEY);
            removeBrowserCache(`taggen_admin_user_profile_${updated.user_id}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to update payment");
        } finally {
            setUpdatingId(null);
        }
    };

    const filtered = payments.filter((p) => {
        if (statusFilter !== "all" && p.status !== statusFilter) return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
            p.user_email.toLowerCase().includes(q) ||
            p.user_name.toLowerCase().includes(q) ||
            (p.transaction_id || "").toLowerCase().includes(q)
        );
    });

    return (
        <div className="max-w-6xl mx-auto space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black text-white">Payments</h1>
                    <p className="text-xs text-slate-400">Review and approve or reject subscription payments</p>
                </div>
                <button
                    type="button"
                    onClick={() => void loadPayments(true)}
                    disabled={loading}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-bold text-slate-200 disabled:opacity-50"
                >
                    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    <span>Refresh</span>
                </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[220px] flex items-center gap-2 rounded-xl border border-white/[0.1] bg-black/40 px-3 py-2">
                    <Search className="w-4 h-4 text-slate-500" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search by email, name, or transaction ID..."
                        className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 outline-none"
                    />
                </div>
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-xl border border-white/[0.1] bg-[#0d1a14] px-3 py-2 text-xs font-semibold text-slate-200 outline-none"
                >
                    <option value="all">All statuses</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                </select>
            </div>

            {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                    {error}
                </div>
            )}

            <div className="card-modern !p-0 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-white/[0.08] bg-white/[0.02] text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                <th className="px-4 py-3">User</th>
                                <th className="px-4 py-3">Pack / Amount</th>
                                <th className="px-4 py-3">Method / TxID</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06] text-xs">
                            {filtered.map((p) => (
                                <tr key={p.id} className="hover:bg-white/[0.02]">
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-white">{p.user_name}</p>
                                        <p className="text-[11px] text-slate-400">{p.user_email}</p>
                                    </td>
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-slate-200">{p.pack}</p>
                                        <p className="text-[11px] text-emerald-300 font-bold">
                                            {p.amount} {p.currency}
                                        </p>
                                    </td>
                                    <td className="px-4 py-3">
                                        <p className="text-slate-200">{p.method}</p>
                                        <p className="text-[11px] font-mono text-slate-400">
                                            {p.transaction_id || p.sender_phone || "-"}
                                        </p>
                                    </td>
                                    <td className="px-4 py-3">
                                        <span
                                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                                                p.status === "approved"
                                                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
                                                    : p.status === "rejected"
                                                    ? "bg-rose-500/15 text-rose-300 border-rose-400/30"
                                                    : "bg-amber-500/15 text-amber-300 border-amber-400/30"
                                            }`}
                                        >
                                            {p.status}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <div className="inline-flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                disabled={updatingId === p.id || p.status === "approved"}
                                                onClick={() => void handleStatusChange(p.id, "approved")}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/25 disabled:opacity-40 text-[11px] font-bold"
                                            >
                                                <Check className="w-3 h-3" />
                                                Approve
                                            </button>
                                            <button
                                                type="button"
                                                disabled={updatingId === p.id || p.status === "rejected"}
                                                onClick={() => void handleStatusChange(p.id, "rejected")}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-400/30 hover:bg-rose-500/25 disabled:opacity-40 text-[11px] font-bold"
                                            >
                                                <X className="w-3 h-3" />
                                                Reject
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {!loading && filtered.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                                        <CreditCard className="w-6 h-6 mx-auto mb-2 text-slate-600" />
                                        No payment records found.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
