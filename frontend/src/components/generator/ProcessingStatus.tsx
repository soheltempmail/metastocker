import {
    AlertCircle,
    CheckCircle2,
    Clock3,
    LoaderCircle,
    Pause,
    Play,
    Sparkles,
    Square,
    X,
} from "lucide-react";
import type { GenerationProgress } from "@/lib/types";

interface ProcessingStatusProps {
    progress: GenerationProgress;
    /** Legacy-compatible alias for statusMessage. */
    status?: string;
    statusMessage?: string;
    currentFileName?: string;
    provider?: string;
    etaSeconds?: number;
    succeeded?: number;
    failed?: number;
    onPause?: () => void;
    onResume?: () => void;
    onStop?: () => void;
    onDismiss?: () => void;
    className?: string;
}

function formatEta(seconds?: number): string {
    if (seconds === undefined || seconds < 0) return "Calculating…";
    if (seconds < 60) return `${Math.ceil(seconds)}s left`;
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.ceil(seconds % 60);
    return remainder ? `${minutes}m ${remainder}s left` : `${minutes}m left`;
}

export default function ProcessingStatus({
    progress,
    status,
    statusMessage,
    currentFileName,
    provider,
    etaSeconds,
    succeeded = 0,
    failed = 0,
    onPause,
    onResume,
    onStop,
    onDismiss,
    className = "",
}: ProcessingStatusProps) {
    const { state, current, total } = progress;
    if (state === "idle") return null;

    const isRunning = state === "running";
    const isPaused = state === "paused";
    const isFinished = state === "stopped" || state === "completed";
    const percent = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
    const message = statusMessage ?? status ?? (isPaused ? "Generation paused" : "Generating metadata…");

    return (
        <div
            className={`relative z-20 shrink-0 overflow-hidden rounded-2xl border border-emerald-500/20 bg-gray-900/90 shadow-xl shadow-emerald-950/20 backdrop-blur-xl animate-fadeIn ${className}`}
        >
            <div
                className={`absolute inset-x-0 top-0 h-0.5 ${
                    isPaused
                        ? "bg-gradient-to-r from-amber-400 to-orange-400"
                        : isFinished
                          ? "bg-gradient-to-r from-emerald-400 to-teal-400"
                          : "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-300"
                }`}
            />

            <div className="flex flex-wrap items-center gap-3 p-3">
                <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${
                        isPaused
                            ? "bg-amber-500/15 text-amber-300 ring-amber-400/20"
                            : isFinished
                              ? "bg-emerald-500/15 text-emerald-300 ring-emerald-400/20"
                              : "bg-emerald-500/15 text-emerald-300 ring-emerald-400/20"
                    }`}
                >
                    {isRunning ? (
                        <LoaderCircle size={18} className="animate-spin text-emerald-400" />
                    ) : isPaused ? (
                        <Pause size={17} fill="currentColor" />
                    ) : (
                        <Sparkles size={17} className="text-emerald-400" />
                    )}
                </div>

                <div className="min-w-[150px] flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold text-white">{message}</p>
                        {provider && (
                            <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                                Model: {provider}
                            </span>
                        )}
                    </div>
                    {currentFileName && isRunning && (
                        <p className="mt-0.5 truncate text-[11px] text-slate-400">
                            Processing: <span className="text-slate-200">{currentFileName}</span>
                        </p>
                    )}
                    <div className="mt-2 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                            <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                    isPaused
                                        ? "bg-gradient-to-r from-amber-400 to-orange-400"
                                        : "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-300"
                                }`}
                                style={{ width: `${percent}%` }}
                            />
                        </div>
                        <span className="w-9 shrink-0 text-right font-mono text-[11px] font-semibold text-slate-300">
                            {percent}%
                        </span>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                    <div className="hidden text-right sm:block">
                        <p className="font-mono text-sm font-bold text-white">
                            {current}/{total}
                        </p>
                        <p className="flex items-center justify-end gap-1 text-[10px] text-slate-400">
                            <Clock3 size={10} /> {isFinished ? "Done" : formatEta(etaSeconds)}
                        </p>
                    </div>

                    <div className="flex items-center gap-1.5 border-l border-white/10 pl-3">
                        {succeeded > 0 && (
                            <span className="flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300">
                                <CheckCircle2 size={12} /> {succeeded}
                            </span>
                        )}
                        {failed > 0 && (
                            <span className="flex items-center gap-1 rounded-lg bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-300">
                                <AlertCircle size={12} /> {failed}
                            </span>
                        )}
                    </div>

                    {isRunning && (
                        <>
                            {onPause && (
                                <button
                                    type="button"
                                    onClick={onPause}
                                    className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-200 transition-colors hover:bg-white/10"
                                    title="Pause generation"
                                >
                                    <Pause size={14} />
                                </button>
                            )}
                            {onStop && (
                                <button
                                    type="button"
                                    onClick={onStop}
                                    className="rounded-lg border border-rose-400/20 bg-rose-500/15 p-2 text-rose-300 transition-colors hover:bg-rose-500/25"
                                    title="Stop generation"
                                >
                                    <Square size={14} />
                                </button>
                            )}
                        </>
                    )}

                    {isPaused && onResume && (
                        <button
                            type="button"
                            onClick={onResume}
                            className="flex items-center gap-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 px-3 py-2 text-xs font-bold text-slate-950 transition-colors"
                        >
                            <Play size={13} fill="currentColor" /> Resume
                        </button>
                    )}

                    {isFinished && onDismiss && (
                        <button
                            type="button"
                            onClick={onDismiss}
                            className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 transition-colors hover:bg-white/10"
                            title="Dismiss status"
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
