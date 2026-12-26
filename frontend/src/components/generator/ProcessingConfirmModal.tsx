import { useEffect, useMemo, useState } from "react";
import {
    AlertCircle,
    Box,
    CheckCircle2,
    Clock3,
    FileImage,
    Film,
    Sparkles,
    X,
} from "lucide-react";
import { settingsRepository } from "@/lib/storage";
import type { FileWithMetadata, ProviderSettings, ProviderStats } from "@/lib/types";

interface ProcessingConfirmModalProps {
    isOpen: boolean;
    fileCount: number;
    files: FileWithMetadata[];
    onConfirm: () => void;
    onClose: () => void;
    /** Pre-loaded provider stats; the modal loads them from local storage when omitted. */
    providerStats?: ProviderStats;
}

export interface FileTypeBreakdown {
    photos: number;
    vectors: number;
    videos: number;
}

const VECTOR_EXTENSIONS = /\.(eps|ai|svg|pdf)$/i;
const VIDEO_EXTENSIONS = /\.(mp4|mov|webm|avi|mkv|m4v)$/i;

export function getFileTypeBreakdown(files: FileWithMetadata[]): FileTypeBreakdown {
    return files.reduce<FileTypeBreakdown>(
        (counts, file) => {
            const name = file.originalName || file.fileName;
            if (file.type === "video" || VIDEO_EXTENSIONS.test(name)) counts.videos += 1;
            else if (VECTOR_EXTENSIONS.test(name)) counts.vectors += 1;
            else counts.photos += 1;
            return counts;
        },
        { photos: 0, vectors: 0, videos: 0 }
    );
}

export function getProviderStats(providers: ProviderSettings[]): ProviderStats {
    const active = providers
        .filter((provider) => provider.enabled !== false)
        .map((provider) => ({
            provider: provider.name,
            keyCount: Array.isArray(provider.keys)
                ? provider.keys.filter((k) => Boolean(k?.key?.trim())).length
                : 0,
        }))
        .filter((item) => item.keyCount > 0);
    return {
        totalProviders: active.length,
        totalKeys: active.reduce((sum, item) => sum + item.keyCount, 0),
        breakdown: active,
    };
}

/**
 * Mirrors universal rate-limit windows:
 * 1-2 keys -> 10s, 3-4 keys -> 5s, 5+ keys -> 3s between calls.
 * With no configured keys the local fallback engine runs immediately.
 */
export function estimateProcessingSeconds(fileCount: number, totalKeys: number): number {
    if (fileCount <= 0) return 0;
    const delayMs =
        totalKeys === 0 ? 250 : totalKeys <= 2 ? 10_000 : totalKeys <= 4 ? 5_000 : 3_000;
    return Math.ceil((fileCount * delayMs) / 1000);
}

export function formatDuration(seconds: number): string {
    if (seconds < 60) return `~${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return remainder === 0 ? `~${minutes}m` : `~${minutes}m ${remainder}s`;
}

function plural(value: number, singular: string): string {
    return `${value} ${singular}${value === 1 ? "" : "s"}`;
}

export default function ProcessingConfirmModal({
    isOpen,
    fileCount,
    files,
    onConfirm,
    onClose,
    providerStats: providedStats,
}: ProcessingConfirmModalProps) {
    const [loadedStats, setLoadedStats] = useState<ProviderStats>({
        totalProviders: 0,
        totalKeys: 0,
        breakdown: [],
    });

    useEffect(() => {
        if (!isOpen || providedStats) return;
        let cancelled = false;
        void settingsRepository
            .getAllProviders()
            .then((providers) => {
                if (!cancelled) setLoadedStats(getProviderStats(providers));
            })
            .catch(() => {
                if (!cancelled) setLoadedStats({ totalProviders: 0, totalKeys: 0, breakdown: [] });
            });
        return () => {
            cancelled = true;
        };
    }, [isOpen, providedStats]);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [isOpen, onClose]);

    const stats = providedStats ?? loadedStats;
    const breakdown = useMemo(() => getFileTypeBreakdown(files), [files]);
    const estimatedSeconds = useMemo(
        () => estimateProcessingSeconds(fileCount || files.length, stats.totalKeys),
        [fileCount, files.length, stats.totalKeys]
    );

    if (!isOpen) return null;

    const hasProviders = stats.totalProviders > 0;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm animate-fadeIn"
                onClick={onClose}
            />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="processing-confirm-title"
                className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-gray-900/95 shadow-2xl animate-scaleIn"
            >
                <div className="pointer-events-none absolute -top-20 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-emerald-500/15 blur-3xl" />

                <div className="relative flex items-start justify-between gap-4 border-b border-white/10 p-5">
                    <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 text-emerald-300 ring-1 ring-inset ring-emerald-500/30">
                            <Sparkles size={19} />
                        </div>
                        <div>
                            <h2 id="processing-confirm-title" className="text-base font-bold text-white">
                                Confirm Batch Generation
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-400">
                                Review the queue before starting the rotation.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                        aria-label="Close"
                    >
                        <X size={17} />
                    </button>
                </div>

                <div className="relative max-h-[70vh] space-y-4 overflow-y-auto p-5 panel-scrollbar">
                    {/* Total + type breakdown */}
                    <div className="rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 to-teal-500/5 p-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                            Batch size
                        </p>
                        <p className="mt-1 text-lg font-bold text-white">
                            Generate commercial metadata for {fileCount || files.length}{" "}
                            {(fileCount || files.length) === 1 ? "asset" : "assets"}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                            <span className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200">
                                <FileImage size={13} className="text-emerald-300" /> {plural(breakdown.photos, "Photo")}
                            </span>
                            <span className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200">
                                <Box size={13} className="text-teal-300" /> {plural(breakdown.vectors, "Vector")}
                            </span>
                            <span className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200">
                                <Film size={13} className="text-amber-300" /> {plural(breakdown.videos, "Video")}
                            </span>
                        </div>
                    </div>

                    {/* Provider rotation */}
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                        <div className="mb-3 flex items-center justify-between">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                                Active AI providers
                            </h3>
                            <span className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                Rotation
                            </span>
                        </div>

                        {hasProviders ? (
                            <>
                                <p className="text-xs leading-relaxed text-slate-300">
                                    {stats.breakdown
                                        .map(
                                            (item) =>
                                                `${item.provider} (${plural(item.keyCount, "key")} active)`
                                        )
                                        .join(", ")}
                                </p>
                                <div className="mt-3 space-y-1.5">
                                    {stats.breakdown.map((item) => (
                                        <div key={item.provider} className="flex items-center justify-between text-xs">
                                            <span className="flex items-center gap-2 text-slate-300">
                                                <CheckCircle2 size={13} className="text-emerald-400" />
                                                {item.provider}
                                            </span>
                                            <span className="text-slate-400">{plural(item.keyCount, "key")}</span>
                                        </div>
                                    ))}
                                </div>
                            </>
                        ) : (
                            <p className="text-xs text-slate-400">
                                No API keys configured — the local fallback engine will process this batch.
                            </p>
                        )}
                    </div>

                    {/* Estimate */}
                    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                        <Clock3 size={18} className="shrink-0 text-emerald-400" />
                        <div className="flex-1">
                            <p className="text-xs font-semibold text-slate-200">Estimated processing time</p>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                                Based on {stats.totalKeys === 0 ? "instant local processing" : `${plural(stats.totalKeys, "key")} and the universal rate-limit window`}.
                            </p>
                        </div>
                        <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-sm font-bold text-emerald-300">
                            {formatDuration(estimatedSeconds)}
                        </span>
                    </div>

                    {stats.totalKeys > 0 && stats.totalKeys < (fileCount || files.length) && (
                        <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-500/10 p-3.5">
                            <AlertCircle size={16} className="mt-0.5 shrink-0 text-amber-300" />
                            <p className="text-[11px] leading-relaxed text-amber-100">
                                You have fewer active keys ({stats.totalKeys}) than files (
                                {fileCount || files.length}). Keys will rotate, which may increase the total time.
                            </p>
                        </div>
                    )}
                </div>

                <div className="relative flex gap-3 border-t border-white/10 p-4">
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-200 transition-colors hover:bg-white/10"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            onConfirm();
                            onClose();
                        }}
                        disabled={(fileCount || files.length) === 0}
                        className="flex-1 rounded-xl px-5 py-3 text-sm font-extrabold bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 shadow-lg shadow-emerald-500/25 transition-all hover:scale-[1.02] border border-emerald-300/40 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
                    >
                        Start Generating
                    </button>
                </div>
            </div>
        </div>
    );
}
