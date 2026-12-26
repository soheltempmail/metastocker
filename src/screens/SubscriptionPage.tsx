import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, Crown, LifeBuoy, Sparkles } from "lucide-react";
import { useSession } from "@/lib/auth/session";
import { getBrowserCache, setBrowserCache } from "@/lib/cache/browserCache";

const TIER_LIMITS_CACHE_KEY = "taggen_tier_limits_all";
const TIER_LIMITS_TTL_MS = 10 * 60 * 1000;

interface TierLimits {
    tier: string;
    max_images_per_album: number;
    max_keys: number;
    hourly_request_limit: number;
    daily_tokens?: number;
    is_unlimited?: boolean;
}

const FALLBACK_LIMITS: Record<"free" | "pro", TierLimits> = {
    free: { tier: "free", max_images_per_album: 100, max_keys: 5, hourly_request_limit: 60, daily_tokens: 100, is_unlimited: false },
    pro: { tier: "pro", max_images_per_album: 500, max_keys: 25, hourly_request_limit: 500, daily_tokens: -1, is_unlimited: true },
};

export default function SubscriptionPage() {
    const session = useSession();
    const currentTier = (session?.user?.tier || "free").toLowerCase();
    const [limits, setLimits] = useState<Record<"free" | "pro", TierLimits>>(
        () =>
            getBrowserCache<Record<"free" | "pro", TierLimits>>(
                TIER_LIMITS_CACHE_KEY,
                TIER_LIMITS_TTL_MS
            ) || FALLBACK_LIMITS
    );

    useEffect(() => {
        const cached = getBrowserCache<Record<"free" | "pro", TierLimits>>(
            TIER_LIMITS_CACHE_KEY,
            TIER_LIMITS_TTL_MS
        );
        if (cached) {
            setLimits(cached);
            return;
        }

        Promise.all([
            fetch("/api/user/tier-limits?tier=free").then((r) => (r.ok ? r.json() : null)),
            fetch("/api/user/tier-limits?tier=pro").then((r) => (r.ok ? r.json() : null)),
        ])
            .then(([freeData, proData]) => {
                const resolved: Record<"free" | "pro", TierLimits> = {
                    free: freeData || FALLBACK_LIMITS.free,
                    pro: proData || FALLBACK_LIMITS.pro,
                };
                setLimits(resolved);
                setBrowserCache(TIER_LIMITS_CACHE_KEY, resolved, { syncCookie: true });
            })
            .catch(() => {});
    }, []);

    const plans = [
        {
            id: "free" as const,
            name: "Free Plan",
            subtitle: "Great for trying Meta Stocker and small batches",
            accent: "border-emerald-400/25 bg-[#0b1814]",
            badge: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
            features: [
                limits.free.is_unlimited || (limits.free.daily_tokens ?? 100) < 0
                    ? "Unlimited daily metadata tokens"
                    : `${limits.free.daily_tokens ?? 100} daily metadata tokens`,
                `Up to ${limits.free.max_images_per_album} images per folder`,
                `${limits.free.hourly_request_limit} requests per hour`,
                `Up to ${limits.free.max_keys} API keys in rotation`,
                "CSV export & EXIF metadata support",
            ],
        },
        {
            id: "pro" as const,
            name: "Pro Plan",
            subtitle: "Built for high-volume stock contributors",
            accent: "border-amber-400/30 bg-[#17140e]",
            badge: "bg-amber-500/15 text-amber-300 border-amber-400/30",
            features: [
                limits.pro.is_unlimited || (limits.pro.daily_tokens ?? -1) < 0
                    ? "Unlimited daily metadata tokens"
                    : `${limits.pro.daily_tokens} daily metadata tokens`,
                `Up to ${limits.pro.max_images_per_album} images per folder`,
                `${limits.pro.hourly_request_limit} requests per hour`,
                "Expanded multi-provider API key rotation",
                "Priority support & full workflow tools",
            ],
        },
    ];

    return (
        <div className="flex-1 min-h-0 p-3 sm:p-5 overflow-y-auto custom-scrollbar">
            <div className="max-w-4xl mx-auto space-y-4">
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
                            <h1 className="text-lg sm:text-xl font-black text-white">Subscription</h1>
                            <p className="text-xs text-slate-400">
                                Current tier:{" "}
                                <span className="font-bold uppercase text-emerald-300">{currentTier}</span>
                            </p>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {plans.map((plan) => {
                        const isCurrent = currentTier === plan.id;
                        return (
                            <div
                                key={plan.id}
                                className={`rounded-2xl border p-5 flex flex-col justify-between gap-5 ${plan.accent}`}
                            >
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            {plan.id === "pro" ? (
                                                <Crown className="w-4 h-4 text-amber-400" />
                                            ) : (
                                                <Sparkles className="w-4 h-4 text-emerald-400" />
                                            )}
                                            <h2 className="text-base font-extrabold text-white">{plan.name}</h2>
                                        </div>
                                        {isCurrent && (
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${plan.badge}`}
                                            >
                                                Current Plan
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-400">{plan.subtitle}</p>
                                    <ul className="space-y-2 pt-2">
                                        {plan.features.map((feat) => (
                                            <li key={feat} className="flex items-center gap-2 text-xs text-slate-200">
                                                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                                <span>{feat}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                {isCurrent ? (
                                    <div className="w-full py-2 rounded-xl border border-white/[0.1] bg-white/[0.04] text-center text-xs font-bold text-slate-300">
                                        Active on your account
                                    </div>
                                ) : (
                                    <Link
                                        to="/support"
                                        className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 font-extrabold text-xs shadow-md shadow-amber-500/20 hover:opacity-95 transition-opacity"
                                    >
                                        <LifeBuoy className="w-3.5 h-3.5" />
                                        <span>{plan.id === "pro" ? "Request Pro Upgrade" : "Contact Support"}</span>
                                    </Link>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
