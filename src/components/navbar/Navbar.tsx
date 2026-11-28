import { useEffect, useState } from "react";
import { useInRouterContext, useLocation } from "react-router-dom";
import AppLink from "@/components/ui/AppLink";
import AccountMenu from "./AccountMenu";
import { useSession } from "@/lib/auth/session";
import { REQUIRE_LOGIN } from "@/lib/config/features";
import { fileRepository } from "@/lib/storage";
import {
  Sparkles,
  Folder,
  Wand2,
} from "lucide-react";

interface NavLinkItem {
  label: string;
  href: string;
  icon: typeof Sparkles;
}

function RouterNavLinks({ navLinks }: { navLinks: NavLinkItem[] }) {
  const { pathname } = useLocation();
  return <NavLinksList navLinks={navLinks} pathname={pathname} />;
}

function NavLinksList({ navLinks, pathname }: { navLinks: NavLinkItem[]; pathname: string }) {
  return (
    <nav className="flex items-center justify-center gap-1 sm:gap-2 shrink-0">
      {navLinks.map((link) => {
        const Icon = link.icon;
        const isActive = pathname === link.href;
        return (
          <AppLink
            key={link.href}
            to={link.href}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              isActive
                ? "bg-emerald-500/15 text-emerald-300 shadow-sm border border-emerald-500/30"
                : "text-slate-400 hover:bg-white/[0.05] hover:text-white border border-transparent"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{link.label}</span>
          </AppLink>
        );
      })}
    </nav>
  );
}

export default function Navbar() {
  const inRouter = useInRouterContext();
  const session = useSession();
  const [hasUploads, setHasUploads] = useState(false);
  const isDark = typeof window !== "undefined" ? localStorage.getItem("theme") !== "light" : true;

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
      root.classList.remove("light");
      localStorage.setItem("theme", "dark");
    } else {
      root.classList.remove("dark");
      root.classList.add("light");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  // Once this browser holds uploaded content, the Generator entry is redundant.
  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      void fileRepository
        .count()
        .then((count) => {
          if (!cancelled) setHasUploads(count > 0);
        })
        .catch(() => {
          // Storage may be unavailable in private browsing.
        });
    };

    refresh();
    window.addEventListener("taggen-upload-change", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("taggen-upload-change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  // Folders are visible to all users during promo open-access, or when signed in.
  const navLinks = [
    ...(!hasUploads ? [{ label: "Generator", href: "/generator", icon: Sparkles }] : []),
    ...(!REQUIRE_LOGIN || session ? [{ label: "Folder", href: "/folder", icon: Folder }] : []),
  ];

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

          {/* Center: Generator & Albums Navigation */}
          {inRouter ? (
            <RouterNavLinks navLinks={navLinks} />
          ) : (
            <NavLinksList navLinks={navLinks} pathname="/" />
          )}

          {/* Right Side: User Profile & Login */}
          <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
            <AccountMenu />
          </div>
        </div>
      </div>
    </header>
  );
}
