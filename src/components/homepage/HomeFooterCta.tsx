import AppLink from "@/components/ui/AppLink";
import { ArrowRight } from "lucide-react";

export default function HomeFooterCta() {
    return (
        <section className="relative px-4 sm:px-6 max-w-5xl mx-auto w-full mb-16 text-center">
            <div className="p-8 sm:p-12 rounded-3xl bg-[#13171e]/90 border border-white/10 shadow-2xl flex flex-col items-center relative overflow-hidden backdrop-blur-sm z-10">
                {/* Subtle top ambient sheen inside card */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-20 bg-emerald-500/10 blur-3xl pointer-events-none" />

                <h2 className="text-2xl sm:text-3xl font-black text-white mb-3">
                    Ready to accelerate your stock workflow?
                </h2>
                <p className="text-sm sm:text-base text-slate-400 max-w-xl mb-8 leading-relaxed">
                    Start generating commercial metadata with your own API keys. 100% private, free, and runs entirely in your browser.
                </p>
                <AppLink
                    id="footer-launch-generator-btn"
                    to="/generator"
                    className="px-8 py-4 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 rounded-xl font-extrabold text-sm shadow-xl shadow-emerald-500/25 hover:shadow-emerald-400/40 hover:scale-[1.02] active:scale-[0.98] border border-emerald-300/50 transition-all flex items-center gap-2.5 group"
                >
                    <span>Open Generator Workspace</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform text-slate-950" />
                </AppLink>
            </div>
        </section>
    );
}
