import AppLink from "@/components/ui/AppLink";
import { Wand2, ArrowRight, Sparkles, Folder } from "lucide-react";

export default function HomeHero() {
    return (
        <section className="relative pt-16 sm:pt-20 pb-14 px-4 sm:px-6 max-w-7xl mx-auto text-center flex flex-col items-center">
            {/* Version & Feature Pill */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#13171e]/90 border border-white/10 backdrop-blur-md mb-8 text-xs text-slate-300 font-medium shadow-sm hover:border-emerald-500/30 transition-all">
                <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-emerald-400 font-semibold tracking-wide">Meta Stocker v2.0</span>
                <span className="text-slate-600">•</span>
                <span className="text-slate-300 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-emerald-400" />
                    <span>Multi-Key AI Balancing</span>
                </span>
            </div>

            {/* Main Headline: Unified Clean Mint Green */}
            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white max-w-5xl leading-[1.08] mb-6">
                <span className="bg-gradient-to-r from-emerald-300 via-teal-200 to-emerald-400 bg-clip-text text-transparent drop-shadow-sm">
                    Free AI Stock Image Metadata Generator
                </span>
            </h1>

            {/* Subtitle */}
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl font-normal leading-relaxed mb-9">
                No login required, unlimited use. Simultaneously load balance multiple API keys across Gemini, OpenAI, Claude &amp; OpenRouter. Instantly generate commercial titles, descriptions, and 50 optimized tags with 1-click CSV exports.
            </p>

            {/* Action Buttons: Mint Green Primary Launch Engine + Clean Charcoal Secondary */}
            <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto mb-12">
                <AppLink
                    id="hero-launch-generator-btn"
                    to="/generator"
                    className="w-full sm:w-auto px-8 py-3.5 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 rounded-xl font-extrabold text-sm shadow-xl shadow-emerald-500/25 hover:shadow-emerald-400/40 hover:scale-[1.02] active:scale-[0.98] border border-emerald-300/50 transition-all flex items-center justify-center gap-2.5 group"
                >
                    <Wand2 className="w-4 h-4 group-hover:rotate-12 transition-transform text-slate-950" />
                    <span>Launch Generator</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform text-slate-950" />
                </AppLink>

                <AppLink
                    to="/folder"
                    className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#13171e] border border-white/10 hover:border-emerald-500/40 hover:bg-[#161a22] text-slate-300 hover:text-emerald-300 font-semibold text-sm transition-all flex items-center justify-center gap-2 group shadow-sm"
                >
                    <Folder className="w-4 h-4 text-slate-400 group-hover:text-emerald-400 transition-colors" />
                    <span>View Folders</span>
                </AppLink>
            </div>

            {/* Supported Formats Strip: Clean Charcoal Badges */}
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-xs text-slate-300">
                <span className="text-emerald-400 font-semibold text-[11px] uppercase tracking-wider mr-1">Supported Formats:</span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#13171e] border border-white/10 text-slate-300 shadow-xs hover:border-emerald-500/30 hover:text-emerald-200 transition-colors">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>JPG, PNG, WebP</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#13171e] border border-white/10 text-slate-300 shadow-xs hover:border-emerald-500/30 hover:text-emerald-200 transition-colors">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>EPS, AI &amp; SVG Vectors</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#13171e] border border-white/10 text-slate-300 shadow-xs hover:border-emerald-500/30 hover:text-emerald-200 transition-colors">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>MP4 &amp; MOV Video</span>
                </span>
            </div>
        </section>
    );
}
