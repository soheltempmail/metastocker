import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
    AlertTriangle,
    CheckCircle2,
    FileSpreadsheet,
    FolderOpen,
    FolderSearch,
    Loader2,
    MinusCircle,
    SearchX,
    X,
    XCircle,
} from "lucide-react";
import type {
    DirectImportItemStatus,
    DirectImportProgress,
} from "@/lib/export";

export type DirectImportModalState =
    | { mode: "confirm"; folderName: string; fileCount: number }
    | { mode: "progress"; progress: DirectImportProgress }
    | { mode: "unsupported" }
    | { mode: "error"; message: string; folderName?: string };

interface DirectImportModalProps {
    state: DirectImportModalState | null;
    onClose: () => void;
    onConfirm?: () => void;
    onExportCsv?: () => void;
}

type ResultFilter = "all" | DirectImportItemStatus;

function StatusIcon({ status }: { status: DirectImportItemStatus }) {
    if (status === "imported") {
        return <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />;
    }
    if (status === "not-found") {
        return <SearchX size={14} className="shrink-0 text-amber-400" />;
    }
    if (status === "skipped") {
        return <MinusCircle size={14} className="shrink-0 text-slate-400" />;
    }
    return <XCircle size={14} className="shrink-0 text-rose-400" />;
}

export default function DirectImportModal({
    state,
    onClose,
    onConfirm,
    onExportCsv,
}: DirectImportModalProps) {
    const [filter, setFilter] = useState<ResultFilter>("all");
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (!state) setFilter("all");
    }, [state]);

    if (!state || !mounted) return null;

    const isBusy = state.mode === "progress" && state.progress.stage !== "done";
    const isDone = state.mode === "progress" && state.progress.stage === "done";

    const filteredResults =
        state.mode === "progress"
            ? state.progress.results.filter((item) =>
                  filter === "all" ? true : item.status === filter
              )
            : [];

    const percent =
        state.mode === "progress" && state.progress.total > 0
            ? state.progress.stage === "done"
                ? 100
                : state.progress.stage === "scanning"
                  ? 8
                  : Math.min(99, Math.round((state.progress.current / state.progress.total) * 100))
            : 0;

    return createPortal(
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm animate-fadeIn"
                onClick={() => {
                    if (!isBusy) onClose();
                }}
            />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="direct-import-title"
                className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-gray-900/95 text-slate-100 shadow-2xl animate-scaleIn"
            >
                <div className="pointer-events-none absolute -top-20 left-1/2 h-44 w-64 -translate-x-1/2 rounded-full bg-emerald-500/15 blur-3xl" />

                {/* Header */}
                <div className="relative flex items-start justify-between gap-4 border-b border-white/10 p-5">
                    <div className="flex items-start gap-3 min-w-0">
                        <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${
                                state.mode === "error"
                                    ? "bg-rose-500/15 text-rose-300 ring-rose-500/30"
                                    : state.mode === "unsupported"
                                      ? "bg-amber-500/15 text-amber-300 ring-amber-500/30"
                                      : "bg-gradient-to-br from-emerald-500/20 to-teal-500/20 text-emerald-300 ring-emerald-500/30"
                            }`}
                        >
                            {state.mode === "error" || state.mode === "unsupported" ? (
                                <AlertTriangle size={19} />
                            ) : state.mode === "confirm" ? (
                                <FolderOpen size={19} />
                            ) : isDone ? (
                                <CheckCircle2 size={19} />
                            ) : state.progress.stage === "scanning" ? (
                                <FolderSearch size={19} className="animate-pulse" />
                            ) : (
                                <Loader2 size={19} className="animate-spin" />
                            )}
                        </div>
                        <div className="min-w-0">
                            <h2 id="direct-import-title" className="text-base font-bold text-white">
                                {state.mode === "unsupported"
                                    ? "Browser Not Supported"
                                    : state.mode === "error"
                                      ? "Direct Import Failed"
                                      : state.mode === "confirm"
                                        ? "Confirm Direct Import"
                                        : isDone
                                          ? "Direct Import Complete"
                                          : state.progress.stage === "scanning"
                                            ? "Scanning Folder"
                                            : "Importing Metadata"}
                            </h2>
                            <p className="mt-0.5 truncate text-xs text-slate-400">
                                {state.mode === "unsupported"
                                    ? "File System Access API is required for direct folder writing."
                                    : state.mode === "error"
                                      ? state.folderName || "Could not complete direct import."
                                      : `Folder: ${state.mode === "confirm" ? state.folderName : state.progress.folderName}`}
                            </p>
                        </div>
                    </div>

                    {!isBusy && (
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

                {/* Body */}
                <div className="relative space-y-4 p-5">
                    {state.mode === "confirm" && (
                        <div className="space-y-3 text-xs leading-relaxed text-slate-300">
                            <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-amber-100">
                                <p className="font-semibold">
                                    Ready to embed metadata directly into files inside{" "}
                                    <span className="font-mono text-amber-300">{state.folderName}</span>.
                                </p>
                                <p className="mt-1 text-[11px] text-amber-200/80">
                                    Matching files from your {state.fileCount} album{" "}
                                    {state.fileCount === 1 ? "item" : "items"} will be updated in place
                                    with EXIF/XMP metadata (JPEG, PNG, and SVG).
                                </p>
                            </div>
                            <p className="text-[11px] text-slate-400">
                                Original image pixels are preserved losslessly. Files whose names
                                don&apos;t match will not be modified.
                            </p>
                        </div>
                    )}

                    {state.mode === "unsupported" && (
                        <div className="space-y-3 text-xs leading-relaxed text-slate-300">
                            <p>
                                Your browser does not support writing directly into local folders via
                                the File System Access API. Please open MetaStocker in{" "}
                                <strong className="text-white">Chrome</strong>,{" "}
                                <strong className="text-white">Edge</strong>,{" "}
                                <strong className="text-white">Brave</strong>, or{" "}
                                <strong className="text-white">Opera</strong> (on HTTPS or localhost).
                            </p>
                            <p className="text-slate-400">
                                You can also use <strong className="text-emerald-300">Export CSV</strong>{" "}
                                right now to download your metadata with columns{" "}
                                <span className="font-mono text-slate-200">
                                    Filename, Title, Description, Keywords
                                </span>
                                .
                            </p>
                        </div>
                    )}

                    {state.mode === "error" && (
                        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200">
                            {state.message}
                        </div>
                    )}

                    {state.mode === "progress" && (
                        <>
                            {/* Progress bar */}
                            <div>
                                <div className="flex items-center justify-between gap-3 text-[11px]">
                                    <span className="min-w-0 truncate font-medium text-slate-300">
                                        {state.progress.stage === "scanning"
                                            ? `Found ${state.progress.scannedCount} files in folder…`
                                            : isDone
                                              ? `Checked ${state.progress.total} album ${state.progress.total === 1 ? "file" : "files"} against ${state.progress.scannedCount} folder ${state.progress.scannedCount === 1 ? "file" : "files"}`
                                              : state.progress.currentFileName
                                                ? `Writing: ${state.progress.currentFileName}`
                                                : `Processing ${state.progress.current} of ${state.progress.total}…`}
                                    </span>
                                    <span className="shrink-0 font-mono font-semibold text-emerald-300">
                                        {percent}%
                                    </span>
                                </div>
                                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                                    <div
                                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-300 transition-all duration-300"
                                        style={{ width: `${percent}%` }}
                                    />
                                </div>
                            </div>

                            {/* Summary Badges */}
                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setFilter(filter === "imported" ? "all" : "imported")}
                                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                        filter === "imported"
                                            ? "border-emerald-400/50 bg-emerald-500/25 text-emerald-200"
                                            : "border-emerald-500/20 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                                    }`}
                                >
                                    <CheckCircle2 size={13} />
                                    {state.progress.counts.imported} imported
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setFilter(filter === "not-found" ? "all" : "not-found")}
                                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                        filter === "not-found"
                                            ? "border-amber-400/50 bg-amber-500/25 text-amber-200"
                                            : "border-amber-500/20 bg-amber-500/10 text-amber-300 hover:bg-amber-500/15"
                                    }`}
                                >
                                    <SearchX size={13} />
                                    {state.progress.counts.notFound} not found
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setFilter(filter === "skipped" ? "all" : "skipped")}
                                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                        filter === "skipped"
                                            ? "border-slate-300/40 bg-white/15 text-white"
                                            : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                                    }`}
                                >
                                    <MinusCircle size={13} />
                                    {state.progress.counts.skipped} skipped
                                </button>
                                {state.progress.counts.failed > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setFilter(filter === "failed" ? "all" : "failed")}
                                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                            filter === "failed"
                                                ? "border-rose-400/50 bg-rose-500/25 text-rose-200"
                                                : "border-rose-500/20 bg-rose-500/10 text-rose-300 hover:bg-rose-500/15"
                                        }`}
                                    >
                                        <XCircle size={13} />
                                        {state.progress.counts.failed} failed
                                    </button>
                                )}
                            </div>

                            {/* Results list */}
                            {state.progress.results.length > 0 && (
                                <div className="max-h-60 overflow-y-auto rounded-xl border border-white/[0.08] bg-black/30 p-2 panel-scrollbar">
                                    {filteredResults.length === 0 ? (
                                        <p className="py-4 text-center text-xs text-slate-500">
                                            No files in this category.
                                        </p>
                                    ) : (
                                        <div className="space-y-1">
                                            {filteredResults.map((item, idx) => (
                                                <div
                                                    key={`${item.relativePath || item.fileName}-${idx}`}
                                                    className="flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-white/[0.04]"
                                                >
                                                    <div className="mt-0.5">
                                                        <StatusIcon status={item.status} />
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="truncate font-medium text-slate-200" title={item.relativePath || item.fileName}>
                                                            {item.relativePath || item.fileName}
                                                        </p>
                                                        {item.reason && (
                                                            <p className="text-[10px] text-slate-400">
                                                                {item.reason}
                                                            </p>
                                                        )}
                                                    </div>
                                                    <span
                                                        className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                                                            item.status === "imported"
                                                                ? "bg-emerald-500/15 text-emerald-300"
                                                                : item.status === "not-found"
                                                                  ? "bg-amber-500/15 text-amber-300"
                                                                  : item.status === "failed"
                                                                    ? "bg-rose-500/15 text-rose-300"
                                                                    : "bg-white/10 text-slate-300"
                                                        }`}
                                                    >
                                                        {item.status === "not-found" ? "Missing" : item.status}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {isDone && (
                                <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                                    <FolderOpen size={12} className="shrink-0 text-emerald-400" />
                                    <span>
                                        Metadata embedded directly into matching JPEG, PNG, and SVG files.
                                    </span>
                                </p>
                            )}
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="relative flex items-center justify-end gap-2 border-t border-white/10 p-4">
                    {state.mode === "confirm" ? (
                        <>
                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={onConfirm}
                                className="rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-amber-500/25 px-5 py-2 text-sm font-bold text-amber-100 shadow-lg shadow-amber-500/20 transition-all hover:from-amber-500/35 hover:to-amber-400/35 hover:border-amber-300/60"
                            >
                                Confirm &amp; Import
                            </button>
                        </>
                    ) : (
                        <>
                            {state.mode === "unsupported" && onExportCsv && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        onExportCsv();
                                        onClose();
                                    }}
                                    className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/10"
                                >
                                    <FileSpreadsheet size={14} className="text-emerald-400" />
                                    <span>Export CSV Instead</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={isBusy}
                                className="rounded-xl border border-emerald-300/40 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 px-5 py-2 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 transition-all hover:scale-[1.02] hover:from-emerald-300 hover:to-teal-300 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
                            >
                                {isBusy ? "Importing…" : "Done"}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
}
