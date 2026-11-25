import { RotateCw, FileCode2, FileSpreadsheet, Sparkles } from "lucide-react";

const FEATURES = [
    {
        icon: RotateCw,
        badge: "4 Providers",
        title: "Multi-Key Load Balancing",
        body: "Connect multiple API keys across Gemini, OpenAI, Claude, and OpenRouter for continuous rolling rotation so you never get rate limited.",
    },
    {
        icon: FileCode2,
        badge: "All Formats",
        title: "Photos, EPS & Videos",
        body: "Full support for stock photos, vector EPS/AI illustrations, and videos. High-resolution browser-side thumbnail and metadata extraction.",
    },
    {
        icon: FileSpreadsheet,
        badge: "1-Click Ready",
        title: "Stock CSV Exports",
        body: "Generate pre-formatted CSV files with customized keyword counts and single-word rules for Adobe Stock, Shutterstock, Freepik, and Getty.",
    },
];

export default function HomeFeatures() {
    return (
        <section className="px-4 sm:px-6 max-w-7xl mx-auto w-full mb-16">
            <div className="mb-6 flex flex-col items-center text-center">
                <div className="w-10 h-10 mb-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
                    <Sparkles className="w-5 h-5" />
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-white">Built for stock contributors</h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-400">
                    Key rotation, every file format, and agency-ready exports — without a server.
                </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                {FEATURES.map(({ icon: Icon, badge, title, body }) => (
                    <div
                        key={title}
                        className="p-6 rounded-2xl bg-[#13171e] border border-white/[0.08] hover:border-emerald-500/30 hover:bg-[#161a22] hover:shadow-xl hover:shadow-emerald-950/20 transition-all duration-200 flex flex-col justify-between group"
                    >
                        <div>
                            <div className="flex items-center justify-between mb-4">
                                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center transition-transform group-hover:scale-105">
                                    <Icon className="w-5 h-5" />
                                </div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-500/20">
                                    {badge}
                                </span>
                            </div>
                            <h3 className="text-base font-bold text-white mb-2 group-hover:text-emerald-300 transition-colors">{title}</h3>
                            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">{body}</p>
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}
