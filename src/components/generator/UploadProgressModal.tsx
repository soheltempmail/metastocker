import {
    CheckCircle2,
    Circle,
    FileCheck2,
    FileImage,
    FileX2,
    Layers,
    Loader2,
    ScanLine,
    UploadCloud,
    X,
} from "lucide-react";

export type UploadStage = "uploading" | "converting" | "compressing" | "checking-exif" | "done";

export interface UploadResult {
    name: string;
    hasMetadata: boolean;
    /** True when the EXIF result came from the browser's local cache. */
    fromCache?: boolean;
}

export interface UploadProgressState {
    stage: UploadStage;
    total: number;
    completed: number;
    currentFileName?: string;
    results: UploadResult[];
}

interface UploadProgressModalProps {
    progress: UploadProgressState | null;
    onClose: () => void;
}

const STEPS = [
    { id: "uploading", label: "Uploading", hint: "Reading files into your browser", icon: UploadCloud },
    { id: "converting", label: "Converting", hint: "Preparing vectors and formats", icon: Layers },
    { id: "compressing", label: "Compressing", hint: "Building previews and thumbnails", icon: FileImage },
    { id: "checking-exif", label: "Checking EXIF", hint: "Browser cache first, then the file", icon: ScanLine },
] as const;

function stepStatus(stepIndex: number, stageIndex: number, isDone: boolean): "done" | "active" | "pending" {
    if (isDone) return "done";
    if (stepIndex < stageIndex) return "done";
    if (stepIndex === stageIndex) return "active";
    return "pending";
}

export default function UploadProgressModal({ progress, onClose }: UploadProgressModalProps) {
    if (!progress) return null;

    const isDone = progress.stage === "done";
    const stageIndex = STEPS.findIndex((step) => step.id === progress.stage);
    const activeIndex = stageIndex < 0 ? STEPS.length : stageIndex;
    const percent =
        progress.total > 0
            ? Math.min(
                  100,
                  Math.round(
                      ((progress.completed + (isDone ? 0 : activeIndex / STEPS.length)) / progress.total) * 100
                  )
              )
            : 0;
    const withMetadata = progress.results.filter((result) => result.hasMetadata).length;
    const withoutMetadata = progress.results.length - withMetadata;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm animate-fadeIn" />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="upload-progress-title"
                className="relative w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-gray-900/95 shadow-2xl animate-scaleIn"
            >
                <div className="pointer-events-none absolute -top-20 left-1/2 h-44 w-64 -translate-x-1/2 rounded-full bg-emerald-500/15 blur-3xl" />

                <div className="relative flex items-start justify-between gap-4 border-b border-white/10 p-5">
                    <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 text-emerald-300 ring-1 ring-inset ring-emerald-500/30">
                            {isDone ? <CheckCircle2 size={19} /> : <Loader2 size={19} className="animate-spin" />}
                        </div>
                        <div>
                            <h2 id="upload-progress-title" className="text-base font-bold text-white">
                                {isDone ? "Upload complete" : "Adding files"}
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-400">
                                {isDone
                                    ? `${progress.total} ${progress.total === 1 ? "file" : "files"} processed and checked.`
                                    : `File ${Math.min(progress.completed + 1, progress.total)} of ${progress.total} — keep this tab open.`}
                            </p>
                        </div>
                    </div>
                    {isDone && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                            aria-label="Close"
                        >
                            <X size={17} />
                        </button>
                    )}
                </div>

                <div className="relative space-y-4 p-5">
                    <div>
                        <div className="flex items-center justify-between gap-3">
                            <p className="min-w-0 truncate text-[11px] font-medium text-slate-300">
                                {isDone ? "All done" : progress.currentFileName ?? "Preparing…"}
                            </p>
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-300">{percent}%</span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-300 transition-all duration-300"
                                style={{ width: `${percent}%` }}
                            />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        {STEPS.map((step, index) => {
                            const status = stepStatus(index, activeIndex, isDone);
                            const Icon = step.icon;
                            return (
                                <div
                                    key={step.id}
                                    className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
                                        status === "active"
                                            ? "border-emerald-500/30 bg-emerald-500/10"
                                            : "border-white/[0.06] bg-white/[0.02]"
                                    }`}
                                >
                                    <Icon
                                        size={15}
                                        className={
                                            status === "pending"
                                                ? "shrink-0 text-slate-500"
                                                : "shrink-0 text-emerald-400"
                                        }
                                    />
                                    <div className="min-w-0 flex-1">
                                        <p
                                            className={`text-xs font-semibold ${
                                                status === "pending" ? "text-slate-400" : "text-white"
                                            }`}
                                        >
                                            {step.label}
                                        </p>
                                        <p className="truncate text-[10px] text-slate-500">{step.hint}</p>
                                    </div>
                                    {status === "done" ? (
                                        <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
                                    ) : status === "active" ? (
                                        <Loader2 size={15} className="shrink-0 animate-spin text-emerald-400" />
                                    ) : (
                                        <Circle size={15} className="shrink-0 text-slate-600" />
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {isDone && (
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="flex items-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300">
                                    <FileCheck2 size={13} /> {withMetadata} with metadata
                                </span>
                                <span className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300">
                                    <FileX2 size={13} /> {withoutMetadata} without
                                </span>
                            </div>

                            <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.02] p-2 panel-scrollbar">
                                {progress.results.map((result, index) => (
                                    <div
                                        key={`${result.name}-${index}`}
                                        className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5"
                                    >
                                        <span className="min-w-0 truncate text-[11px] text-slate-300">{result.name}</span>
                                        {result.hasMetadata ? (
                                            <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold text-emerald-400">
                                                <CheckCircle2 size={11} />
                                                {result.fromCache ? "Metadata (cached)" : "Metadata found"}
                                            </span>
                                        ) : (
                                            <span className="flex shrink-0 items-center gap-1 text-[10px] font-medium text-slate-500">
                                                <FileX2 size={11} /> No metadata
                                            </span>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <div className="relative flex justify-end border-t border-white/10 p-4">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={!isDone}
                        className="rounded-xl px-5 py-2.5 text-sm font-extrabold bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 shadow-lg shadow-emerald-500/25 transition-all hover:scale-[1.02] border border-emerald-300/40 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
                    >
                        {isDone ? "View files" : "Processing…"}
                    </button>
                </div>
            </div>
        </div>
    );
}
