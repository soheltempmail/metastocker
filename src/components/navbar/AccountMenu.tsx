import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, LogIn, LogOut } from "lucide-react";
import { clearSession, useSession, userInitials } from "@/lib/auth/session";

export default function AccountMenu() {
    const session = useSession();
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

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
        return (
            <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200 hover:scale-[1.02] active:scale-[0.98] transition-all"
            >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
            </Link>
        );
    }

    const { email, tier } = session.user;

    return (
        <div className="relative" ref={menuRef}>
            <button
                type="button"
                onClick={() => setIsOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={isOpen}
                className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] pl-1.5 pr-2 py-1.5 hover:bg-white/[0.08] hover:border-emerald-500/30 transition-all"
            >
                <span className="w-6 h-6 rounded-lg bg-gradient-to-tr from-emerald-500 via-teal-500 to-emerald-400 text-slate-950 text-[10px] font-black flex items-center justify-center">
                    {userInitials(email)}
                </span>
                <span className="hidden sm:block max-w-[140px] truncate text-xs font-semibold text-slate-200">
                    {email}
                </span>
                <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
                />
            </button>

            {isOpen && (
                <div
                    role="menu"
                    className="absolute right-0 top-full mt-2 w-60 rounded-2xl border border-emerald-500/20 bg-[#0d1a14] shadow-xl shadow-black/40 p-1.5 z-50 animate-fadeIn"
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
                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                            clearSession();
                            setIsOpen(false);
                        }}
                        className="w-full mt-1 inline-flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors"
                    >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign out</span>
                    </button>
                </div>
            )}
        </div>
    );
}
