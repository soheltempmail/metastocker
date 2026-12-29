import { useCallback, useEffect, useRef, useState } from "react";
import {
    Check,
    ChevronDown,
    Download,
    FileSpreadsheet,
    FolderInput,
    LoaderCircle,
} from "lucide-react";
import type { FileWithMetadata, ToastType } from "@/lib/types";
import {
    CSV_FORMATS,
    directImportMetadataToFolder,
    downloadCSV,
    generateCSV,
    isDirectImportSupported,
    pickDirectoryForDirectImport,
    type DirectImportDirectoryHandle,
    type ExportFileItem,
    type ExportSettings,
    type StockCsvFormat,
} from "@/lib/export";
import DirectImportModal, { type DirectImportModalState } from "./DirectImportModal";

interface CSVExportMenuProps {
    albumName: string;
    files: FileWithMetadata[];
    settings?: ExportSettings;
    disabled?: boolean;
    onToast?: (message: string, type: ToastType) => void;
    onOpenChange?: (isOpen: boolean) => void;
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
    onOpenChange,
    className = "",
}: CSVExportMenuProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [lastAction, setLastAction] = useState<StockCsvFormat | "direct-import" | null>(null);
    const [pendingDirHandle, setPendingDirHandle] = useState<DirectImportDirectoryHandle | null>(null);
    const [modalState, setModalState] = useState<DirectImportModalState | null>(null);

    const setMenuOpen = useCallback(
        (next: boolean) => {
            setIsOpen(next);
            onOpenChange?.(next);
        },
        [onOpenChange]
    );

    useEffect(() => {
        if (!isOpen) return;
        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (target && containerRef.current?.contains(target)) return;
            setMenuOpen(false);
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setMenuOpen(false);
            }
        };
        document.addEventListener("pointerdown", handlePointerDown, true);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown, true);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen, setMenuOpen]);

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

    const handlePickFolderForDirectImport = async () => {
        if (isDisabled || isExporting) return;
        setMenuOpen(false);

        if (!isDirectImportSupported()) {
            setModalState({ mode: "unsupported" });
            return;
        }

        try {
            const dirHandle = await pickDirectoryForDirectImport();
            setPendingDirHandle(dirHandle);
            setModalState({
                mode: "confirm",
                folderName: dirHandle.name || "Selected folder",
                fileCount,
            });
        } catch (error) {
            if (error instanceof DOMException && error.name === "AbortError") {
                return;
            }
            const message =
                error instanceof Error ? error.message : "Could not open the selected folder.";
            setModalState({ mode: "error", message });
            onToast?.(message, "error");
        }
    };

    const handleConfirmDirectImport = async () => {
        if (!pendingDirHandle || isExporting) return;
        const dirHandle = pendingDirHandle;
        setPendingDirHandle(null);
        setIsExporting(true);
        setLastAction(null);

        try {
            const summary = await directImportMetadataToFolder(dirHandle, files, {
                settings,
                onProgress: (progress) => {
                    setModalState({ mode: "progress", progress });
                },
            });
            setLastAction("direct-import");
            const { imported, notFound, failed } = summary.counts;
            if (failed > 0) {
                onToast?.(
                    `Direct import finished: ${imported} updated, ${failed} failed, ${notFound} not found`,
                    "warning"
                );
            } else if (imported > 0) {
                onToast?.(
                    `Embedded EXIF/XMP metadata into ${imported} ${imported === 1 ? "file" : "files"}`,
                    "success"
                );
            } else {
                onToast?.(`No matching files were updated (${notFound} not found)`, "warning");
            }
        } catch (error) {
            const message =
                error instanceof Error ? error.message : "Could not write metadata to files.";
            setModalState({ mode: "error", message, folderName: dirHandle.name });
            onToast?.(message, "error");
        } finally {
            setIsExporting(false);
        }
    };

    const closeModal = () => {
        setPendingDirHandle(null);
        setModalState(null);
    };

    return (
        <div
            ref={containerRef}
            className={`relative shrink-0 ${isOpen ? "block w-full" : "inline-block"} ${className}`}
        >
            <button
                type="button"
                disabled={isDisabled || isExporting}
                onClick={() => setMenuOpen(!isOpen)}
                title={fileCount === 0 ? "Upload files to enable export" : "Export metadata and originals"}
                className={`flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/20 via-amber-400/10 to-amber-500/20 hover:border-amber-300/60 hover:from-amber-500/30 hover:to-amber-400/30 px-3 text-xs font-bold text-amber-200 hover:text-amber-100 shadow-md shadow-amber-500/20 hover:shadow-amber-400/30 backdrop-blur-md transition-all disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${isOpen ? "w-full" : ""}`}
            >
                {isExporting ? (
                    <LoaderCircle size={15} className="animate-spin text-amber-400" />
                ) : lastAction ? (
                    <Check size={15} className="text-amber-400" />
                ) : (
                    <Download size={15} className="text-amber-400" />
                )}
                <span>{isExporting ? "Importing…" : "Export"}</span>
                <ChevronDown
                    size={13}
                    className={`text-amber-300 opacity-85 transition-transform duration-200 ${isOpen ? "" : "rotate-180"}`}
                />
            </button>

            {isOpen && !isDisabled && (
                <div className="absolute left-0 right-0 bottom-full z-50 mb-2 w-full rounded-2xl border border-amber-400/35 bg-[#14110b]/95 p-2.5 text-slate-100 shadow-2xl shadow-amber-950/30 backdrop-blur-xl">
                        <div className="flex items-center gap-2 border-b border-amber-400/20 px-1.5 pb-2.5">
                            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/15 text-amber-300">
                                <FileSpreadsheet size={15} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h3 className="text-xs font-bold text-amber-100">Export metadata</h3>
                                <p className="text-[10px] text-amber-200/65">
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
                                        className="group flex w-full items-center gap-2.5 rounded-xl border border-transparent px-2 py-2 text-left transition-all hover:border-amber-400/25 hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-300 transition-transform group-hover:scale-110">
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

                            <div className="my-1 border-t border-amber-400/20" />

                            <button
                                type="button"
                                disabled={isExporting}
                                onClick={() => void handlePickFolderForDirectImport()}
                                className="group flex w-full items-center gap-2.5 rounded-xl border border-transparent px-2 py-2 text-left transition-all hover:border-amber-400/25 hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300 transition-transform group-hover:scale-110">
                                    {lastAction === "direct-import" ? <Check size={16} /> : <FolderInput size={16} />}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-xs font-bold text-slate-100">Direct Import</span>
                                        <span className="rounded border border-amber-400/25 bg-amber-500/15 px-1 py-px text-[8px] font-bold tracking-wide text-amber-300">
                                            EXIF/XMP
                                        </span>
                                    </div>
                                    <p className="truncate text-[10px] text-slate-400">Write metadata directly into your files</p>
                                </div>
                            </button>
                        </div>
                    </div>
            )}

            <DirectImportModal
                state={modalState}
                onClose={closeModal}
                onConfirm={() => void handleConfirmDirectImport()}
                onExportCsv={() => handleCSV("generic")}
            />
        </div>
    );
}
