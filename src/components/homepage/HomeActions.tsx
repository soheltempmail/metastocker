import AppLink from "@/components/ui/AppLink";
import { ArrowUpRight, ArrowRight, LayoutGrid } from "lucide-react";
import { ACTION_ITEMS } from "@/components/generator/actionItems";

const ACTION_DESCRIPTIONS: Record<string, string> = {
    generator: "Upload media and batch-generate stock-ready titles, descriptions, and keywords.",
    "video-maker": "Turn HTML, CSS, or React TSX animation code into renderable After Effects and Premiere Pro projects.",
    taggen: "Generate optimized tags and metadata for your creative assets on taggen.site.",
    events: "Group your media by shoot, client, or deadline in one place.",
    prompts: "Browse reusable prompt presets to keep your metadata style consistent.",
    upscaler: "Upscale and enhance images fully in your browser before exporting.",
    "stock-tracker": "Track submissions, approvals, and revenue across stock agencies.",
};

/** Per-workspace accent used for the button tint, glow, and ambient card light. */
const ACTION_ACCENTS: Record<string, { button: string; glow: string; base: string }> = {
    generator: {
        button:
            "border-emerald-500/25 text-emerald-300 hover:bg-emerald-500/15 hover:border-emerald-400/50 hover:shadow-[0_0_18px_rgba(16,185,129,0.28)]",
        glow: "bg-emerald-500/20",
        base: "from-emerald-500/15 via-emerald-500/[0.06]",
    },
    taggen: {
        button:
            "border-sky-500/25 text-sky-300 hover:bg-sky-500/15 hover:border-sky-400/50 hover:shadow-[0_0_18px_rgba(56,189,248,0.28)]",
        glow: "bg-sky-500/20",
        base: "from-sky-500/15 via-sky-500/[0.06]",
    },
    events: {
        button:
            "border-amber-500/25 text-amber-300 hover:bg-amber-500/15 hover:border-amber-400/50 hover:shadow-[0_0_18px_rgba(245,158,11,0.28)]",
        glow: "bg-amber-500/20",
        base: "from-amber-500/15 via-amber-500/[0.06]",
    },
    prompts: {
        button:
            "border-teal-500/25 text-teal-300 hover:bg-teal-500/15 hover:border-teal-400/50 hover:shadow-[0_0_18px_rgba(20,184,166,0.28)]",
        glow: "bg-teal-500/20",
        base: "from-teal-500/15 via-teal-500/[0.06]",
    },
    upscaler: {
        button:
            "border-emerald-500/25 text-emerald-300 hover:bg-emerald-500/15 hover:border-emerald-400/50 hover:shadow-[0_0_18px_rgba(16,185,129,0.28)]",
        glow: "bg-emerald-500/20",
        base: "from-emerald-500/15 via-emerald-500/[0.06]",
    },
    "stock-tracker": {
        button:
            "border-cyan-500/25 text-cyan-300 hover:bg-cyan-500/15 hover:border-cyan-400/50 hover:shadow-[0_0_18px_rgba(34,211,238,0.28)]",
        glow: "bg-cyan-500/20",
        base: "from-cyan-500/15 via-cyan-500/[0.06]",
    },
    "video-maker": {
        button:
            "border-violet-500/25 text-violet-300 hover:bg-violet-500/15 hover:border-violet-400/50 hover:shadow-[0_0_18px_rgba(139,92,246,0.28)]",
        glow: "bg-violet-500/20",
        base: "from-violet-500/15 via-violet-500/[0.06]",
    },
};

/** The same workspaces as the side action panel, offered as cards on the home page. */
export default function HomeActions() {
    return (
        <section className="px-4 sm:px-6 max-w-7xl mx-auto w-full mb-16">
            <div className="mb-6 flex flex-col items-center text-center">
                <div className="w-10 h-10 mb-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
                    <LayoutGrid className="w-5 h-5" />
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-white">Jump into a workspace</h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-400">
                    Pick a tool to get started — everything runs locally in your browser.
                </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {ACTION_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const accent = ACTION_ACCENTS[item.id];
                    const linkClassName = `w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.04] border text-xs font-semibold active:scale-[0.98] transition-all ${accent?.button ?? "border-white/[0.08] text-slate-200 hover:bg-emerald-500/15 hover:border-emerald-500/40 hover:text-emerald-300"}`;
                    const linkContent = (
                        <>
                            <span>Open {item.label}</span>
                            <ArrowRight className="w-3 h-3" />
                        </>
                    );
                    return (
                        <div
                            key={item.id}
                            className={`group relative overflow-hidden flex flex-col h-full rounded-2xl bg-[#13171e] border border-white/[0.08] p-4 transition-all duration-200 ${
                                item.comingSoon
                                    ? "opacity-70"
                                    : "hover:border-emerald-500/30 hover:bg-[#161a22] hover:shadow-xl hover:shadow-emerald-950/20 hover:-translate-y-0.5"
                            }`}
                        >
                            {/* Soft ambient glow tinted to the workspace accent */}
                            {!item.comingSoon && (
                                <div
                                    className={`pointer-events-none absolute -top-14 -left-10 w-36 h-36 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${accent?.glow ?? "bg-emerald-500/20"}`}
                                />
                            )}

                            {/* Tinted wash along the bottom edge of the card */}
                            <div
                                className={`pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t to-transparent opacity-70 transition-opacity duration-300 ${
                                    item.comingSoon ? "" : "group-hover:opacity-100"
                                } ${accent?.base ?? "from-emerald-500/15 via-emerald-500/[0.06]"}`}
                            />

                            <div className="relative flex items-start justify-between">
                                <div
                                    className={`w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center ${item.color} ${
                                        item.comingSoon ? "opacity-70" : ""
                                    }`}
                                >
                                    <Icon className="w-[18px] h-[18px]" />
                                </div>
                                {item.comingSoon ? (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-white/[0.06] border border-white/[0.1] text-slate-300">
                                        Coming Soon
                                    </span>
                                ) : (
                                    <ArrowUpRight className="w-4 h-4 text-slate-500 transition-colors group-hover:text-emerald-300" />
                                )}
                            </div>
                            <h3
                                className={`relative mt-3 text-sm sm:text-base font-bold text-white transition-colors ${
                                    item.comingSoon ? "" : "group-hover:text-emerald-300"
                                }`}
                            >
                                {item.label}
                            </h3>
                            <p className="relative mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
                                {ACTION_DESCRIPTIONS[item.id] ?? ""}
                            </p>

                            <div className="relative mt-auto pt-4">
                                {/* Proxied sub-apps are served outside the SPA and need
                                    a real document request to reach the rewrite. */}
                                {item.comingSoon ? (
                                    <span
                                        aria-disabled="true"
                                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.03] border border-dashed border-white/[0.1] text-xs font-semibold text-slate-400 cursor-not-allowed"
                                    >
                                        Coming Soon
                                    </span>
                                ) : item.external ? (
                                    <a
                                        href={item.href}
                                        aria-label={`Open ${item.label}`}
                                        className={linkClassName}
                                    >
                                        {linkContent}
                                    </a>
                                ) : (
                                    <AppLink
                                        to={item.href}
                                        aria-label={`Open ${item.label}`}
                                        className={linkClassName}
                                    >
                                        {linkContent}
                                    </AppLink>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
