import { useEffect } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
    CreditCard,
    ExternalLink,
    LayoutDashboard,
    LogOut,
    ShieldCheck,
    Sliders,
    Users,
} from "lucide-react";
import { clearAdminSession, useAdminSession } from "@/lib/auth/adminSession";
import AmbientGlows from "@/components/layout/AmbientGlows";
import {
    getBrowserCache,
    isJwtExpired,
    removeBrowserCache,
    setBrowserCache,
} from "@/lib/cache/browserCache";

const ADMIN_VERIFIED_CACHE_KEY = "taggen_admin_verified";
const ADMIN_VERIFIED_TTL_MS = 10 * 60 * 1000;

const ADMIN_NAV_ITEMS = [
    { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
    { label: "Payments", href: "/admin/payments", icon: CreditCard },
    { label: "Users", href: "/admin/users", icon: Users },
    { label: "Tier Limits", href: "/admin/tier-limits", icon: Sliders },
];

export default function AdminLayout() {
    const session = useAdminSession();
    const { pathname } = useLocation();
    const navigate = useNavigate();

    useEffect(() => {
        if (!session?.token) return;
        if (isJwtExpired(session.token)) {
            removeBrowserCache(ADMIN_VERIFIED_CACHE_KEY);
            clearAdminSession();
            navigate("/admin", { replace: true });
            return;
        }

        const verifiedToken = getBrowserCache<string>(
            ADMIN_VERIFIED_CACHE_KEY,
            ADMIN_VERIFIED_TTL_MS
        );
        if (verifiedToken === session.token) {
            return;
        }

        let cancelled = false;
        fetch("/api/admin/me", {
            headers: { Authorization: `Bearer ${session.token}` },
        })
            .then((res) => {
                if (cancelled) return;
                if (res.status === 401 || res.status === 403) {
                    removeBrowserCache(ADMIN_VERIFIED_CACHE_KEY);
                    clearAdminSession();
                    navigate("/admin", { replace: true });
                } else if (res.ok) {
                    setBrowserCache(ADMIN_VERIFIED_CACHE_KEY, session.token, {
                        syncCookie: true,
                        maxAgeSeconds: 600,
                    });
                }
            })
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, [session?.token, navigate]);

    if (!session?.token) {
        return <Navigate to="/admin" replace />;
    }

    const handleLogout = () => {
        removeBrowserCache(ADMIN_VERIFIED_CACHE_KEY);
        clearAdminSession();
        navigate("/admin", { replace: true });
    };

    return (
        <div className="h-screen w-full flex flex-col md:flex-row bg-[#0d1512] text-slate-100 overflow-hidden">
            {/* Left Sidebar */}
            <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-white/[0.08] bg-[#0a110e] flex flex-col justify-between p-3 md:p-4">
                <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                        <Link to="/admin/dashboard" className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-emerald-400 flex items-center justify-center shadow-md shadow-emerald-500/20">
                                <ShieldCheck className="w-5 h-5 text-slate-950" />
                            </div>
                            <div>
                                <p className="text-sm font-black text-white leading-tight">Meta Stocker</p>
                                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                                    Admin Panel
                                </p>
                            </div>
                        </Link>
                    </div>

                    <nav className="flex md:flex-col gap-1.5 overflow-x-auto md:overflow-visible pb-1 md:pb-0">
                        {ADMIN_NAV_ITEMS.map((item) => {
                            const Icon = item.icon;
                            const isActive = pathname === item.href;
                            return (
                                <Link
                                    key={item.href}
                                    to={item.href}
                                    className={`inline-flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                                        isActive
                                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shadow-sm"
                                            : "text-slate-400 hover:bg-white/[0.05] hover:text-white border border-transparent"
                                    }`}
                                >
                                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-emerald-400" : "text-slate-400"}`} />
                                    <span>{item.label}</span>
                                </Link>
                            );
                        })}
                    </nav>
                </div>

                <div className="hidden md:flex flex-col gap-2 pt-4 border-t border-white/[0.08]">
                    <div className="px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                        <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Signed in as</p>
                        <p className="text-xs font-semibold text-slate-200 truncate">{session.username}</p>
                    </div>

                    <Link
                        to="/"
                        className="w-full inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-white/[0.05] hover:text-white transition-colors"
                    >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>View Site</span>
                    </Link>

                    <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-500/10 hover:text-rose-200 transition-colors"
                    >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Logout</span>
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="relative flex-1 min-w-0 min-h-0 overflow-y-auto p-4 sm:p-6 custom-scrollbar">
                <AmbientGlows />
                <div className="relative z-10">
                    <Outlet />
                </div>
            </main>
        </div>
    );
}
