import { useState } from "react";
import {
    Archive,
    Check,
    ChevronDown,
    Download,
    FileSpreadsheet,
    LoaderCircle,
} from "lucide-react";
import type { FileWithMetadata, ToastType } from "@/lib/types";
import {
    CSV_FORMATS,
    downloadCSV,
    exportAlbumZip,
    generateCSV,
    type ExportSettings,
    type StockCsvFormat,
    type ExportFileItem,
} from "@/lib/export";

interface CSVExportMenuProps {
    albumName: string;
    files: FileWithMetadata[];
    settings?: ExportSettings;
    disabled?: boolean;
    onToast?: (message: string, type: ToastType) => void;
    className?: string;
}

const CSV_OPTIONS: StockCsvFormat[] = ["adobe", "shutterstock", "freepik", "generic"];

const BADGES: Record<StockCsvFormat, { text: string; className: string }> = {
    adobe: { text: "ADOBE", className: "bg-rose-500/15 text-rose-300 border-rose-400/20" },
    shutterstock: { text: "SSTK", className: "bg-amber-500/15 text-amber-300 border-amber-400/20" },
    freepik: { text: "FP", className: "bg-teal-500/15 text-teal-300 border-teal-400/20" },
    generic: { text: "CSV", className: "bg-emerald-500/15 text-emerald-300 border-emerald-400/20" },
};

function toItems(files: FileWithMetadata[]): ExportFileItem[] {
    return files.map((file) => ({
        fileName: file.fileName,
        originalName: file.originalName,
        title: file.title,
        description: file.description,
        keywords: file.keywords,
    }));
}

export default function CSVExportMenu({
    albumName,
    files,
    settings,
    disabled = false,
    onToast,
    className = "",
}: CSVExportMenuProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [progress, setProgress] = useState(0);
    const [lastAction, setLastAction] = useState<StockCsvFormat | "zip" | null>(null);

    const fileCount = files.length;
    const isDisabled = disabled || fileCount === 0;

    const handleCSV = (format: StockCsvFormat) => {
        if (isDisabled || isExporting) return;

        try {
            const info = CSV_FORMATS[format];
            const csv = generateCSV(toItems(files), { format, settings });
            const safeAlbum = (albumName.trim() || "album").replace(/[\\/:*?"<>|]/g, "_");
            downloadCSV(csv, `${safeAlbum}_${info.fileSuffix}.csv`);
            setLastAction(format);
            onToast?.(`${info.label} downloaded (${fileCount} files)`, "success");
        } catch {
            onToast?.("Could not generate the CSV file", "error");
        }
    };

    const handleZip = async () => {
        if (isDisabled || isExporting) return;
        setIsExporting(true);
        setProgress(0);
        setLastAction(null);

        try {
            await exportAlbumZip(albumName, files, {
                format: "generic",
                settings,
                onProgress: setProgress,
            });
            setLastAction("zip");
            onToast?.(`ZIP bundle downloaded (${fileCount} files)`, "success");
        } catch (error) {
            onToast?.(
                error instanceof Error ? error.message : "Could not create the ZIP bundle",
                "error"
            );
        } finally {
            setIsExporting(false);
            setProgress(0);
        }
    };

    return (
        <div className={`relative inline-block shrink-0 ${className}`}>
            <button
                type="button"
                disabled={isDisabled || isExporting}
                onClick={() => setIsOpen((open) => !open)}
                title={fileCount === 0 ? "Upload files to enable export" : "Export metadata and originals"}
                className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-300/40 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 px-3 text-xs font-extrabold text-slate-950 shadow-md shadow-emerald-500/25 transition-all disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
            >
                {isExporting ? (
                    <LoaderCircle size={15} className="animate-spin text-slate-950" />
                ) : lastAction ? (
                    <Check size={15} />
                ) : (
                    <Download size={15} />
                )}
                <span>{isExporting ? `${progress}%` : "Export"}</span>
                <ChevronDown
                    size={13}
                    className={`opacity-80 transition-transform duration-200 ${isOpen ? "" : "rotate-180"}`}
                />
            </button>

            {isOpen && !isDisabled && (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
                    <div className="absolute right-0 bottom-full z-50 mb-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/10 bg-gray-900/95 p-2.5 text-slate-100 shadow-2xl backdrop-blur-xl">
                        <div className="flex items-center gap-2 border-b border-white/10 px-1.5 pb-2.5">
                            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
                                <FileSpreadsheet size={15} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h3 className="text-xs font-bold text-white">Export metadata</h3>
                                <p className="text-[10px] text-slate-400">
                                    {fileCount} {fileCount === 1 ? "file" : "files"} in this folder
                                </p>
                            </div>
                        </div>

                        <div className="mt-2 flex flex-col gap-1">
                            {CSV_OPTIONS.map((format) => {
                                const info = CSV_FORMATS[format];
                                const badge = BADGES[format];
                                return (
                                    <button
                                        key={format}
                                        type="button"
                                        disabled={isExporting}
                                        onClick={() => handleCSV(format)}
                                        className="group flex w-full items-center gap-2.5 rounded-xl border border-transparent px-2 py-2 text-left transition-all hover:border-white/10 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 transition-transform group-hover:scale-110">
                                            {lastAction === format ? <Check size={16} /> : <FileSpreadsheet size={16} />}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-xs font-bold text-slate-100">{info.label}</span>
                                                <span className={`rounded border px-1 py-px text-[8px] font-bold tracking-wide ${badge.className}`}>
                                                    {badge.text}
                                                </span>
                                            </div>
                                            <p className="truncate text-[10px] text-slate-400">{info.description}</p>
                                        </div>
                                    </button>
                                );
                            })}

                            <div className="my-1 border-t border-white/10" />

                            <button
                                type="button"
                                disabled={isExporting}
                                onClick={() => void handleZip()}
                                className="group flex w-full items-center gap-2.5 rounded-xl border border-transparent px-2 py-2 text-left transition-all hover:border-white/10 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500/15 text-teal-300 transition-transform group-hover:scale-110">
                                    {lastAction === "zip" ? <Check size={16} /> : <Archive size={16} />}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-xs font-bold text-slate-100">Full ZIP Bundle</span>
                                        <span className="rounded border border-teal-400/20 bg-teal-500/15 px-1 py-px text-[8px] font-bold tracking-wide text-teal-300">
                                            ALL
                                        </span>
                                    </div>
                                    <p className="truncate text-[10px] text-slate-400">Original files + CSV metadata</p>
                                </div>
                                {isExporting && <span className="text-[10px] font-semibold text-teal-300">{progress}%</span>}
                            </button>

                            {isExporting && (
                                <div className="mx-2 mt-1 h-1 overflow-hidden rounded-full bg-white/10">
                                    <div
                                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-400 transition-all duration-200"
                                        style={{ width: `${progress}%` }}
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
