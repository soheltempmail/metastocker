import { Play, Pause, Square, Loader2, RefreshCw } from "lucide-react";

export type GenerationState = "idle" | "running" | "paused" | "stopped";

interface ControlButtonsProps {
    state: GenerationState;
    onStart: () => void;
    onPause: () => void;
    onResume: () => void;
    onStop: () => void;
    disabled?: boolean;
    generateLabel?: string;
    count?: number;
}

export function ControlButtons({
    state,
    onStart,
    onPause,
    onResume,
    onStop,
    disabled = false,
    generateLabel = "Generate All",
    count,
}: ControlButtonsProps) {
    const isGenerating = state === "running";
    const isPaused = state === "paused";
    const isActive = isGenerating || isPaused;

    return (
        <div className="flex items-center gap-1.5 w-full min-w-0">
            {/* Main Action Button (Start / Generating / Resume / Restart) */}
            {isGenerating ? (
                <button
                    disabled={true}
                    className="flex-[1.6] min-w-0 h-8 px-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shadow-md opacity-90 cursor-not-allowed bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center justify-center gap-1.5"
                >
                    <Loader2 size={15} className="animate-spin shrink-0 text-emerald-400" />
                    <span className="truncate">Generating…</span>
                </button>
            ) : isPaused ? (
                <button
                    onClick={onResume}
                    disabled={disabled}
                    className="flex-[1.6] min-w-0 h-8 px-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shadow-md hover:shadow-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center gap-1.5 transition-all"
                >
                    <Play size={14} className="shrink-0" fill="currentColor" />
                    <span className="truncate">Resume</span>
                </button>
            ) : state === "stopped" ? (
                <button
                    onClick={onStart}
                    disabled={disabled}
                    className="flex-[1.6] min-w-0 h-8 px-2.5 rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap shadow-md shadow-emerald-500/25 hover:shadow-emerald-500/40 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 border border-emerald-300/40 flex items-center justify-center gap-1.5 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <RefreshCw size={14} className="shrink-0" />
                    <span className="truncate">{generateLabel}</span>
                    {count !== undefined && (
                        <span className="text-[11px] font-mono opacity-80 shrink-0">({count})</span>
                    )}
                </button>
            ) : (
                <button
                    onClick={onStart}
                    disabled={disabled}
                    className="flex-[1.6] min-w-0 h-8 px-2.5 rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap shadow-md shadow-emerald-500/25 hover:shadow-emerald-500/40 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 border border-emerald-300/40 flex items-center justify-center gap-1.5 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <Play size={14} className="shrink-0" fill="currentColor" />
                    <span className="truncate">{generateLabel}</span>
                    {count !== undefined && (
                        <span className="text-[11px] font-mono opacity-80 shrink-0">({count})</span>
                    )}
                </button>
            )}

            {/* Pause / Stop - visible during generation */}
            {isActive && (
                <>
                    <button
                        onClick={isPaused ? onResume : onPause}
                        disabled={disabled || !isActive}
                        className={`flex-1 min-w-0 h-8 text-xs px-2 rounded-xl transition-all flex items-center justify-center gap-1 font-semibold ${isActive ? "shadow-md opacity-100" : "opacity-40 cursor-not-allowed"} bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold`}
                    >
                        <Pause size={13} className="shrink-0" />
                        <span className="truncate">{isPaused ? "Paused" : "Pause"}</span>
                    </button>

                    <button
                        onClick={onStop}
                        disabled={disabled || !isActive}
                        className={`flex-1 min-w-0 h-8 text-xs px-2 rounded-xl transition-all flex items-center justify-center gap-1 font-semibold ${isActive ? "shadow-md opacity-100" : "opacity-40 cursor-not-allowed"} bg-rose-600 hover:bg-rose-500 text-white`}
                    >
                        <Square size={13} className="shrink-0" />
                        <span className="truncate">Stop</span>
                    </button>
                </>
            )}
        </div>
    );
}
