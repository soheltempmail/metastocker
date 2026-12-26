import AppLink from "@/components/ui/AppLink";
import { LifeBuoy } from "lucide-react";
import HomeHero from "./HomeHero";
import HomeActions from "./HomeActions";
import HomeFeatures from "./HomeFeatures";
import HomeProcess from "./HomeProcess";
import HomeFooterCta from "./HomeFooterCta";
import HomeJsonLd from "./HomeJsonLd";

export default function HomeContent() {
    return (
        <div className="flex-1 flex flex-col bg-[#0d1512] text-white relative selection:bg-emerald-400 selection:text-slate-950 min-h-full">
            <HomeJsonLd />
            {/* 1. First Light: Upper LEFT - Softly illuminates Hero from the top-left */}
            <div className="absolute top-0 -left-20 sm:-left-10 w-[500px] sm:w-[650px] h-[480px] bg-gradient-to-br from-emerald-500/12 via-teal-500/06 to-transparent blur-[140px] rounded-full pointer-events-none" />

            {/* 2. Second Light: Middle RIGHT - Generously spaced down at ~950px, illuminates Process from the right */}
            <div className="absolute top-[900px] sm:top-[950px] -right-20 sm:-right-10 w-[500px] sm:w-[650px] h-[480px] bg-gradient-to-bl from-emerald-500/11 via-teal-500/06 to-transparent blur-[140px] rounded-full pointer-events-none" />

            {/* 3. Third Light: Lower LEFT - Spaced down at ~1650px, illuminates Footer CTA & Footer from the left */}
            <div className="absolute top-[1600px] sm:top-[1650px] -left-20 sm:-left-10 w-[500px] sm:w-[650px] h-[480px] bg-gradient-to-tr from-emerald-500/12 via-teal-500/06 to-transparent blur-[140px] rounded-full pointer-events-none" />

            <HomeHero />
            <HomeActions />
            <HomeFeatures />
            <HomeProcess />
            <HomeFooterCta />

            <footer className="pb-10 pt-4 text-center text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-center gap-4 border-t border-white/5 max-w-7xl mx-auto w-full px-4 relative z-10">
                <div className="inline-flex items-center gap-2 text-emerald-400/80 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20 text-[11px] font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Client-Side Engine Active</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                    <span>© {new Date().getFullYear()} Meta Stocker (metastocker.online)</span>
                    <span className="text-slate-700 hidden sm:inline">·</span>
                    <AppLink to="/generator" className="hover:text-emerald-300 transition-colors">
                        Metadata
                    </AppLink>
                    <span className="text-slate-700">·</span>
                    <AppLink to="/folder" className="hover:text-emerald-300 transition-colors">
                        Folders
                    </AppLink>
                    <span className="text-slate-700">·</span>
                    <a href="/about" className="hover:text-emerald-300 transition-colors">
                        About
                    </a>
                    <span className="text-slate-700">·</span>
                    <a href="/privacy" className="hover:text-emerald-300 transition-colors">
                        Privacy
                    </a>
                    <span className="text-slate-700">·</span>
                    <a href="/site-identity" className="hover:text-emerald-300 transition-colors">
                        Site Identity
                    </a>
                    <span className="text-slate-700">·</span>
                    <a href="/terms" className="hover:text-emerald-300 transition-colors">
                        Terms
                    </a>
                </div>
                <AppLink
                    to="/support"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 hover:border-emerald-400/50 hover:shadow-[0_0_16px_rgba(16,185,129,0.25)] transition-all"
                >
                    <LifeBuoy className="w-3.5 h-3.5" />
                    <span>Support</span>
                </AppLink>
            </footer>
        </div>
    );
}
