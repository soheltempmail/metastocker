import { useEffect, useRef, useState, type ReactNode } from "react";
import { useInRouterContext, useNavigate } from "react-router-dom";
import AppLink from "@/components/ui/AppLink";
import { ChevronDown, Coins, Crown, LifeBuoy, LogIn, LogOut, User } from "lucide-react";
import { clearSession, saveSession, useSession, userInitials } from "@/lib/auth/session";
import { ENFORCE_CREDITS, REQUIRE_LOGIN } from "@/lib/config/features";
import { useTokenQuota } from "@/lib/hooks/useTokenQuota";

function RouterLogoutButton({
    className,
    onAfterClear,
    children,
}: {
    className: string;
    onAfterClear: () => void;
    children: ReactNode;
}) {
    const navigate = useNavigate();
    return (
        <button
            type="button"
            role="menuitem"
            onClick={() => {
                clearSession();
                onAfterClear();
                navigate("/login");
            }}
            className={className}
        >
            {children}
        </button>
    );
}

export default function AccountMenu() {
    const inRouter = useInRouterContext();
    const session = useSession();
    const quota = useTokenQuota();
    const [isOpen, setIsOpen] = useState(false);
    const [imgError, setImgError] = useState(false);
    const hydratedUserIdRef = useRef<string | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    // Hydrate lastName and profile image for already-signed-in sessions missing them.
    useEffect(() => {
        if (!session?.token || !session.user?.id) return;
        if (session.user.lastName && session.user.image) return;
        if (hydratedUserIdRef.current === session.user.id) return;
        hydratedUserIdRef.current = session.user.id;

        let cancelled = false;
        fetch("/api/auth/me", {
            headers: { Authorization: `Bearer ${session.token}` },
        })
            .then((res) => (res.ok ? res.json() : null))
            .then((data: { last_name?: string | null; image?: string | null } | null) => {
                if (cancelled || !data) return;
                const nextLastName = data.last_name?.trim() || session.user.lastName;
                const nextImage = data.image?.trim() || session.user.image;
                if (nextLastName !== session.user.lastName || nextImage !== session.user.image) {
                    void saveSession({
                        ...session,
                        user: {
                            ...session.user,
                            lastName: nextLastName,
                            image: nextImage,
                        },
                    });
                }
            })
            .catch(() => {
                // Offline or invalid token; keep existing session display.
            });

        return () => {
            cancelled = true;
        };
    }, [session]);

    useEffect(() => {
        setImgError(false);
    }, [session?.user?.image]);

    useEffect(() => {
        if (!isOpen) return;
        const onPointerDown = (event: MouseEvent) => {
            if (!menuRef.current?.contains(event.target as Node)) setIsOpen(false);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") setIsOpen(false);
        };
        document.addEventListener("mousedown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("mousedown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [isOpen]);

    if (!session) {
        if (!REQUIRE_LOGIN) return null;
        return (
            <AppLink
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200 hover:scale-[1.02] active:scale-[0.98] transition-all"
            >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
            </AppLink>
        );
    }

    const { email, tier, lastName, image } = session.user;
    const displayName = lastName?.trim() || email.split("@")[0] || "Account";

    return (
        <div className="relative" ref={menuRef}>
            <button
                type="button"
                onClick={() => setIsOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={isOpen}
                aria-label="User profile and account menu"
                className="inline-flex items-center gap-1.5 sm:gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] pl-1.5 pr-2 sm:pr-2.5 py-1.5 hover:bg-white/[0.08] hover:border-emerald-500/30 transition-all cursor-pointer"
            >
                {image && !imgError ? (
                    <img
                        src={image}
                        alt={displayName}
                        onError={() => setImgError(true)}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-lg object-cover shrink-0 border border-white/10"
                    />
                ) : (
                    <span className="w-6 h-6 rounded-lg bg-gradient-to-tr from-emerald-500 via-teal-500 to-emerald-400 text-slate-950 text-[10px] font-black flex items-center justify-center shrink-0">
                        {userInitials(email)}
                    </span>
                )}
                <span className="hidden md:block max-w-[120px] truncate text-xs font-semibold text-slate-200">
                    {displayName}
                </span>

                {/* Token / Credits Badge */}
                {ENFORCE_CREDITS && (
                <span
                    className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-lg text-[10px] sm:text-[11px] font-bold border transition-colors ${
                        quota?.is_unlimited
                            ? "bg-amber-500/15 border-amber-400/30 text-amber-300"
                            : (quota?.remaining ?? 0) > 0
                            ? "bg-emerald-500/15 border-emerald-400/30 text-emerald-300"
                            : "bg-rose-500/15 border-rose-400/30 text-rose-300"
                    }`}
                    title={
                        quota?.is_unlimited
                            ? "Unlimited AI generation credits"
                            : `${quota?.remaining ?? 0} of ${quota?.daily_limit ?? 100} daily credits remaining`
                    }
                >
                    <Coins className="w-3 h-3 text-amber-400 shrink-0" />
                    <span>
                        {quota
                            ? quota.is_unlimited
                                ? "∞"
                                : quota.remaining
                            : "..."}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
                        Credits
                    </span>
                </span>
                )}

                <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
                />
            </button>

            {isOpen && (
                <div
                    role="menu"
                    className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-emerald-500/20 bg-[#0d1a14] shadow-xl shadow-black/50 p-1.5 z-50"
                >
                    <div className="px-2.5 py-2 border-b border-white/[0.06]">
                        <p className="text-[11px] uppercase tracking-wider text-slate-500 font-bold">Signed in</p>
                        <p className="text-xs font-semibold text-slate-200 truncate">{email}</p>
                        {tier && (
                            <span className="mt-1 inline-block text-[10px] font-bold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded-md uppercase tracking-wider">
                                {tier}
                            </span>
                        )}
                    </div>

                    {/* Token Credits Summary */}
                    {ENFORCE_CREDITS && (
                    <div className="m-1.5 p-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03]">
                        <div className="flex items-center justify-between mb-1.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                                <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span>Token Credits</span>
                            </span>
                            <span className="text-[11px] font-bold">
                                {quota?.is_unlimited ? (
                                    <span className="text-amber-300 font-bold">Unlimited</span>
                                ) : (
                                    <>
                                        <span className={(quota?.remaining ?? 0) > 0 ? "text-emerald-400" : "text-rose-400"}>
                                            {quota?.remaining ?? 0}
                                        </span>
                                        <span className="text-slate-500 font-normal"> / {quota?.daily_limit ?? 100}</span>
                                    </>
                                )}
                            </span>
                        </div>

                        {!quota?.is_unlimited && (
                            <div className="w-full bg-white/[0.06] rounded-full h-1.5 overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                        (quota?.remaining ?? 0) > 0
                                            ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                                            : "bg-rose-500"
                                    }`}
                                    style={{
                                        width: `${Math.min(
                                            100,
                                            Math.max(
                                                0,
                                                ((quota?.remaining ?? 0) / Math.max(1, quota?.daily_limit ?? 100)) * 100
                                            )
                                        )}%`,
                                    }}
                                />
                            </div>
                        )}

                        <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-white/[0.06] text-[10px]">
                            <span className="text-slate-400">Resets daily (UTC)</span>
                            {tier.toLowerCase() !== "pro" ? (
                                <AppLink
                                    to="/subscription"
                                    onClick={() => setIsOpen(false)}
                                    className="text-amber-300 hover:text-amber-200 font-bold hover:underline"
                                >
                                    Upgrade to Pro &rarr;
                                </AppLink>
                            ) : (
                                <span className="text-emerald-400 font-medium">Pro Active</span>
                            )}
                        </div>
                    </div>
                    )}

                    <div className="py-1 space-y-0.5">
                        <AppLink
                            to="/profile"
                            role="menuitem"
                            onClick={() => setIsOpen(false)}
                            className="w-full inline-flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.06] hover:text-white transition-colors"
                        >
                            <User className="w-3.5 h-3.5 text-sky-400" />
                            <span>Profile</span>
                        </AppLink>

                        <AppLink
                            to="/subscription"
                            role="menuitem"
                            onClick={() => setIsOpen(false)}
                            className="w-full inline-flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.06] hover:text-white transition-colors"
                        >
                            <span className="inline-flex items-center gap-2.5">
                                <Crown className="w-3.5 h-3.5 text-amber-400" />
                                <span>Subscription</span>
                            </span>
                            {tier && (
                                <span className="text-[10px] font-bold uppercase text-amber-300 bg-amber-500/10 border border-amber-400/25 px-1.5 py-0.5 rounded-md">
                                    {tier}
                                </span>
                            )}
                        </AppLink>

                        <AppLink
                            to="/support"
                            role="menuitem"
                            onClick={() => setIsOpen(false)}
                            className="w-full inline-flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.06] hover:text-white transition-colors"
                        >
                            <LifeBuoy className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Support</span>
                        </AppLink>
                    </div>

                    <div className="pt-1 border-t border-white/[0.06]">
                        {inRouter ? (
                            <RouterLogoutButton
                                onAfterClear={() => setIsOpen(false)}
                                className="w-full inline-flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 hover:text-rose-200 transition-colors"
                            >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>Logout</span>
                            </RouterLogoutButton>
                        ) : (
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                    clearSession();
                                    setIsOpen(false);
                                    if (typeof window !== "undefined") window.location.assign("/login");
                                }}
                                className="w-full inline-flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 hover:text-rose-200 transition-colors"
                            >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>Logout</span>
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
