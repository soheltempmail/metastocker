import AppLink from "@/components/ui/AppLink";
import { REQUIRE_LOGIN } from "@/lib/config/features";
import { LogIn, Sparkles, Wand2 } from "lucide-react";

/**
 * Lightweight, auth-free navbar for the home page so `/` renders immediately
 * without reading session storage, querying IndexedDB, or fetching user/quota APIs.
 */
export default function HomeNavbar() {
  return (
    <header className="sticky top-0 z-40 shrink-0 border-b border-white/[0.08] bg-[#0d1512] transition-colors duration-200">
      <div className="w-full px-3 sm:px-5 lg:px-6">
        <div className="h-14 sm:h-16 flex items-center justify-between gap-4">
          {/* Left Side: Logo & Brand */}
          <div className="flex-1 flex items-center justify-start min-w-0">
            <AppLink
              to="/"
              className="flex items-center gap-2.5 group transition-transform hover:scale-[1.02] active:scale-[0.98] shrink-0"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-emerald-400 flex items-center justify-center shadow-lg shadow-emerald-500/25 border border-emerald-400/30">
                <Wand2 className="w-5 h-5 text-slate-950 transition-transform group-hover:rotate-12" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xl sm:text-2xl font-black tracking-tight bg-gradient-to-r from-emerald-300 via-teal-200 to-emerald-400 bg-clip-text text-transparent drop-shadow-sm">
                  Meta Stocker
                </span>
                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded-md leading-none shadow-xs tracking-wider">
                  v2.0
                </span>
              </div>
            </AppLink>
          </div>

          {/* Center: Generator Navigation */}
          <nav className="flex items-center justify-center gap-1 sm:gap-2 shrink-0">
            <AppLink
              to="/generator"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-400 hover:bg-white/[0.05] hover:text-white border border-transparent transition-all"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generator</span>
            </AppLink>
          </nav>

          {/* Right Side: Static Login Link (hidden during promo open-access) */}
          <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
            {REQUIRE_LOGIN && (
              <AppLink
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200 hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </AppLink>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
