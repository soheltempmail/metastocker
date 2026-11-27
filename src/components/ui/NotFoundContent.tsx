import { Home, LifeBuoy, Sparkles, Compass } from "lucide-react";
import AppLink from "@/components/ui/AppLink";

export default function NotFoundContent() {
  return (
    <div className="flex-1 min-h-full flex items-center justify-center p-4 sm:p-6 bg-[#0d1512] text-white relative overflow-hidden">
      <div className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] h-[320px] bg-gradient-to-tr from-emerald-500/12 via-teal-500/08 to-transparent blur-[120px] rounded-full" />

      <div className="relative z-10 w-full max-w-lg rounded-3xl border border-white/10 bg-[#13171e]/90 p-7 sm:p-10 text-center shadow-2xl backdrop-blur-md space-y-6">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-lg shadow-emerald-500/10">
          <Compass className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-bold tracking-widest uppercase text-emerald-300">
            Error 404
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Page not found
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-md mx-auto">
            The page you are looking for does not exist or may have been moved. Jump back to the home page or launch the metadata generator.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <AppLink
            to="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 font-extrabold text-xs shadow-lg shadow-emerald-500/20 hover:opacity-95 transition-opacity"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Go Home</span>
          </AppLink>

          <AppLink
            to="/generator"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 font-bold text-xs transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open Generator</span>
          </AppLink>

          <AppLink
            to="/support"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white font-semibold text-xs transition-colors"
          >
            <LifeBuoy className="w-3.5 h-3.5" />
            <span>Support</span>
          </AppLink>
        </div>
      </div>
    </div>
  );
}
