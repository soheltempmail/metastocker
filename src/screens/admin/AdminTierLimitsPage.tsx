import { useCallback, useEffect, useState } from "react";
import { Check, Infinity as InfinityIcon, Loader2, RefreshCw, Save, Sliders } from "lucide-react";
import { useAdminSession } from "@/lib/auth/adminSession";
import { getBrowserCache, removeBrowserCache, setBrowserCache } from "@/lib/cache/browserCache";

const ADMIN_TIER_LIMITS_CACHE_KEY = "taggen_admin_tier_limits";
const PUBLIC_TIER_LIMITS_CACHE_KEY = "taggen_tier_limits_all";
const ADMIN_TIER_LIMITS_TTL_MS = 10 * 60 * 1000;

interface TierLimitItem {
    tier: string;
    max_requests: number;
    max_images_per_album: number;
    max_albums: number;
    daily_tokens: number;
    updated_at: number;
}

export default function AdminTierLimitsPage() {
    const session = useAdminSession();
    const [tiers, setTiers] = useState<TierLimitItem[]>(
        () => getBrowserCache<TierLimitItem[]>(ADMIN_TIER_LIMITS_CACHE_KEY, ADMIN_TIER_LIMITS_TTL_MS) || []
    );
    const [loading, setLoading] = useState(
        () => !getBrowserCache<TierLimitItem[]>(ADMIN_TIER_LIMITS_CACHE_KEY, ADMIN_TIER_LIMITS_TTL_MS)
    );
    const [savingTier, setSavingTier] = useState<string | null>(null);
    const [savedTier, setSavedTier] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const loadTiers = useCallback(
        async (force = false) => {
            if (!session?.token) return;
            if (!force) {
                const cached = getBrowserCache<TierLimitItem[]>(
                    ADMIN_TIER_LIMITS_CACHE_KEY,
                    ADMIN_TIER_LIMITS_TTL_MS
                );
                if (cached) {
                    setTiers(cached);
                    setLoading(false);
                    return;
                }
            }
            setLoading(true);
            setError(null);
            try {
                const res = await fetch("/api/admin/tier-limits", {
                    headers: { Authorization: `Bearer ${session.token}` },
                });
                if (!res.ok) throw new Error("Failed to load tier limits");
                const data = (await res.json()) as { tiers?: TierLimitItem[] };
                const list = Array.isArray(data?.tiers) ? data.tiers : [];
                list.sort((a, b) => (a.tier === "free" ? -1 : b.tier === "free" ? 1 : a.tier.localeCompare(b.tier)));
                setTiers(list);
                setBrowserCache(ADMIN_TIER_LIMITS_CACHE_KEY, list, { syncCookie: true });
            } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to load tier limits");
            } finally {
                setLoading(false);
            }
        },
        [session?.token]
    );

    useEffect(() => {
        void loadTiers(false);
    }, [loadTiers]);

    const updateField = (tierName: string, field: keyof TierLimitItem, value: number) => {
        setTiers((prev) =>
            prev.map((t) => {
                if (t.tier !== tierName) return t;
                if (field === "daily_tokens") {
                    return { ...t, daily_tokens: value < 0 ? -1 : Math.max(0, value) };
                }
                return { ...t, [field]: Math.max(1, value || 1) };
            })
        );
    };

    const handleSave = async (item: TierLimitItem) => {
        if (!session?.token) return;
        setSavingTier(item.tier);
        setError(null);
        try {
            const res = await fetch("/api/admin/tier-limits", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${session.token}`,
                },
                body: JSON.stringify({
                    tier: item.tier,
                    max_requests: Number(item.max_requests),
                    max_images_per_album: Number(item.max_images_per_album),
                    max_albums: Number(item.max_albums),
                    daily_tokens: Number(item.daily_tokens),
                }),
            });
            if (!res.ok) throw new Error("Failed to update tier limits");
            const updated = (await res.json()) as TierLimitItem;
            setTiers((prev) => {
                const next = prev.map((t) => (t.tier === updated.tier ? updated : t));
                setBrowserCache(ADMIN_TIER_LIMITS_CACHE_KEY, next, { syncCookie: true });
                return next;
            });
            removeBrowserCache(PUBLIC_TIER_LIMITS_CACHE_KEY);
            setSavedTier(item.tier);
            setTimeout(() => setSavedTier(null), 1800);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to save tier limits");
        } finally {
            setSavingTier(null);
        }
    };

    return (
        <div className="max-w-4xl mx-auto space-y-5">
            <div className="flex items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black text-white">Tier Limits</h1>
                    <p className="text-xs text-slate-400">
                        Configure daily metadata generation tokens (1 token = 1 AI provider generation) and tier caps
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => void loadTiers(true)}
                    disabled={loading}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-bold text-slate-200 disabled:opacity-50"
                >
                    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    <span>Refresh</span>
                </button>
            </div>

            {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                    {error}
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tiers.map((item) => {
                    const isUnlimited = item.daily_tokens < 0;
                    const isPro = item.tier === "pro";

                    return (
                        <div
                            key={item.tier}
                            className={`rounded-2xl border p-5 space-y-4 ${
                                isPro
                                    ? "border-amber-400/25 bg-[#17140e]"
                                    : "border-emerald-400/25 bg-[#0b1814]"
                            }`}
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Sliders className={`w-4 h-4 ${isPro ? "text-amber-400" : "text-emerald-400"}`} />
                                    <h2 className="text-base font-extrabold uppercase text-white">{item.tier} Tier</h2>
                                </div>
                                <span
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                                        isUnlimited
                                            ? "bg-amber-500/15 text-amber-300 border-amber-400/30"
                                            : "bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
                                    }`}
                                >
                                    {isUnlimited ? "Unlimited Tokens" : `${item.daily_tokens} / day`}
                                </span>
                            </div>

                            <div className="space-y-3">
                                <div className="rounded-xl border border-white/[0.1] bg-black/35 p-3 space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-bold text-slate-200">Daily Token Limit</span>
                                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-300">
                                            <input
                                                type="checkbox"
                                                checked={isUnlimited}
                                                onChange={(e) =>
                                                    updateField(
                                                        item.tier,
                                                        "daily_tokens",
                                                        e.target.checked ? -1 : isPro ? 1000 : 100
                                                    )
                                                }
                                                className="rounded accent-emerald-400"
                                            />
                                            <span>Unlimited</span>
                                        </label>
                                    </div>

                                    {isUnlimited ? (
                                        <div className="flex items-center gap-2 rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-200">
                                            <InfinityIcon className="w-4 h-4 text-amber-400" />
                                            <span>Unlimited daily metadata tokens</span>
                                        </div>
                                    ) : (
                                        <input
                                            type="number"
                                            min={0}
                                            value={item.daily_tokens}
                                            onChange={(e) =>
                                                updateField(item.tier, "daily_tokens", Number(e.target.value))
                                            }
                                            className="w-full rounded-xl border border-white/[0.12] bg-black/45 px-3 py-2 text-sm font-bold text-white outline-none focus:border-emerald-400/60"
                                        />
                                    )}
                                </div>

                                <label className="block">
                                    <span className="text-[11px] font-semibold text-slate-300">Hourly Request Limit</span>
                                    <input
                                        type="number"
                                        min={1}
                                        value={item.max_requests}
                                        onChange={(e) =>
                                            updateField(item.tier, "max_requests", Number(e.target.value))
                                        }
                                        className="mt-1 w-full rounded-xl border border-white/[0.12] bg-black/45 px-3 py-2 text-sm font-bold text-white outline-none focus:border-emerald-400/60"
                                    />
                                </label>

                                <label className="block">
                                    <span className="text-[11px] font-semibold text-slate-300">Max Images Per Folder</span>
                                    <input
                                        type="number"
                                        min={1}
                                        value={item.max_images_per_album}
                                        onChange={(e) =>
                                            updateField(item.tier, "max_images_per_album", Number(e.target.value))
                                        }
                                        className="mt-1 w-full rounded-xl border border-white/[0.12] bg-black/45 px-3 py-2 text-sm font-bold text-white outline-none focus:border-emerald-400/60"
                                    />
                                </label>

                                <label className="block">
                                    <span className="text-[11px] font-semibold text-slate-300">Max Folders</span>
                                    <input
                                        type="number"
                                        min={1}
                                        value={item.max_albums}
                                        onChange={(e) => updateField(item.tier, "max_albums", Number(e.target.value))}
                                        className="mt-1 w-full rounded-xl border border-white/[0.12] bg-black/45 px-3 py-2 text-sm font-bold text-white outline-none focus:border-emerald-400/60"
                                    />
                                </label>
                            </div>

                            <button
                                type="button"
                                disabled={savingTier === item.tier}
                                onClick={() => void handleSave(item)}
                                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-md shadow-emerald-500/20 hover:opacity-95 disabled:opacity-60"
                            >
                                {savingTier === item.tier ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : savedTier === item.tier ? (
                                    <Check className="w-3.5 h-3.5" />
                                ) : (
                                    <Save className="w-3.5 h-3.5" />
                                )}
                                <span>{savedTier === item.tier ? "Saved!" : "Save Limits"}</span>
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
