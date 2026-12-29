import { Check, X, Sparkles, RefreshCw, Loader2 } from "lucide-react";
import type { GeneratorSettings } from "@/lib/types";

export type GridSize = 'small' | 'medium' | 'big';

interface FileGridProps {
    files: Array<{
        id: string;
        fileName: string;
        originalName?: string;
        preview?: string;
        title: string;
        description?: string;
        keywords?: string;
        type?: string;
    }>;
    selectedFileId: string | null;
    onSelectFile: (id: string) => void;
    onDeleteFile?: (id: string) => void;
    /** Runs metadata generation for a single file. Omit to hide the per-tile button. */
    onGenerateFile?: (id: string) => void;
    /** File currently being generated on its own, so its tile can show a spinner. */
    generatingFileId?: string | null;
    /** File a batch run is working on right now, so its tile can show a spinner. */
    processingFileId?: string | null;
    /** Hide the per-tile button entirely, e.g. while a batch run owns the key queue. */
    showGenerateButton?: boolean;
    /** Number of configured API keys across all providers. Disables per-tile generate when 0. */
    apiKeyCount?: number;
    gridSize?: GridSize;
    settings?: GeneratorSettings;
    activeModelName?: string;
    topLeftControls?: React.ReactNode;
    topRightControls?: React.ReactNode;
}

const getFormatInfo = (fileName: string) => {
    const ext = fileName.slice(fileName.lastIndexOf(".") + 1).toUpperCase();
    if (!ext || ext === fileName.toUpperCase()) return { text: "FILE", color: "bg-slate-900/80 text-white border border-white/20" };

    if (["EPS", "AI", "SVG"].includes(ext)) {
        return { text: ext, color: "bg-teal-600/90 text-white border border-teal-400/30" };
    }
    if (["MP4", "MOV", "AVI", "MKV", "WEBM"].includes(ext)) {
        return { text: ext, color: "bg-amber-600/90 text-white border border-amber-400/30" };
    }
    if (["PNG"].includes(ext)) {
        return { text: ext, color: "bg-emerald-600/90 text-white border border-emerald-400/30" };
    }
    if (["JPG", "JPEG"].includes(ext)) {
        return { text: ext, color: "bg-emerald-700/90 text-white border border-emerald-400/30" };
    }
    return { text: ext, color: "bg-slate-900/85 backdrop-blur-md text-white border border-white/20" };
};

const GRID_SIZE_CLASSES: Record<GridSize, string> = {
    small: "grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10",
    medium: "grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7",
    big: "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5",
};

export type MetadataStatus = 'empty' | 'partial' | 'complete';
export type ColorFilter = 'all' | MetadataStatus;

export function getMetadataStatus(
    title: string,
    description: string | undefined,
    keywords: string | undefined,
    settings?: GeneratorSettings
): MetadataStatus {
    const hasTitle = title && title.trim().length > 0;
    const hasDescription = description && description.trim().length > 0;
    const hasKeywords = keywords && keywords.trim().length > 0;

    if (!hasTitle && !hasDescription && !hasKeywords) {
        return 'empty';
    }

    if (!hasTitle || !hasDescription || !hasKeywords) {
        return 'partial';
    }

    if (settings) {
        const titleMax = settings.titleLimit || 120;
        const titleMin = Math.min(
            titleMax,
            settings.titleMin ?? Math.max(50, Math.min(80, Math.round(titleMax * 0.8)))
        );
        const descriptionMax = settings.descriptionLimit || 120;
        const descriptionMin = Math.min(
            descriptionMax,
            settings.descriptionMin ?? Math.max(50, Math.min(80, Math.round(descriptionMax * 0.8)))
        );
        const keywordsMax = settings.keywordsLimit || 50;
        const keywordsMin = Math.min(
            keywordsMax,
            settings.keywordsMin ?? Math.max(3, Math.round(keywordsMax * 0.8))
        );

        const titleLen = title.trim().length;
        const descLen = description.trim().length;
        if (titleLen < titleMin || titleLen > titleMax || descLen < descriptionMin || descLen > descriptionMax) {
            return 'partial';
        }

        const keywordArray = keywords.split(',').map(k => k.trim()).filter(k => k.length > 0);
        if (keywordArray.length < keywordsMin || keywordArray.length > keywordsMax) {
            return 'partial';
        }
    }

    return 'complete';
}

export function FileGrid({
    files,
    selectedFileId,
    onSelectFile,
    onDeleteFile,
    onGenerateFile,
    generatingFileId = null,
    processingFileId = null,
    showGenerateButton = true,
    apiKeyCount = 0,
    gridSize = 'medium',
    settings,
    activeModelName,
    topLeftControls,
    topRightControls,
}: FileGridProps) {
    return (
        <div className="card-modern flex-[4] overflow-hidden relative">
            {topLeftControls && (
                <div className="absolute top-3 left-3 z-40">
                    {topLeftControls}
                </div>
            )}
            {topRightControls && (
                <div className="absolute top-3 right-3 z-40">
                    {topRightControls}
                </div>
            )}
            <div className={`relative z-0 h-full overflow-y-auto p-3 ${topLeftControls || topRightControls ? 'pt-16' : 'pt-3'} pb-20`}>
                {files.length === 0 ? (
                    <div className="h-full min-h-[220px] flex flex-col items-center justify-center p-8 text-center text-gray-400">
                        <p className="text-sm font-medium text-gray-300">No images match this filter.</p>
                        <p className="text-xs text-gray-500 mt-1">Try selecting another filter or &quot;All Files&quot; to view your images.</p>
                    </div>
                ) : (
                    <div className={`grid gap-2 transition-all duration-300 ${GRID_SIZE_CLASSES[gridSize]}`}>
                        {files.map((file) => {
                        const displayName = file.originalName || file.fileName;
                        const format = getFormatInfo(displayName);
                        const status = getMetadataStatus(file.title, file.description, file.keywords, settings);
                        const isComplete = status === 'complete';
                        // Either path can own a tile: a one-off generate/regenerate, or the
                        // batch loop working through the album. Both read the same way.
                        const isGenerating = generatingFileId === file.id || processingFileId === file.id;
                        return (
                            <div
                                key={file.id}
                                className={`group relative cursor-pointer transition-all hover:scale-105 rounded-lg overflow-hidden aspect-square bg-gray-900/40 border flex items-center justify-center ${
                                    selectedFileId === file.id
                                        ? 'ring-2 ring-amber-400 shadow-lg shadow-amber-500/25 border-amber-400'
                                        : isComplete
                                            ? 'border-amber-500/30 hover:border-amber-500/70'
                                            : status === 'partial'
                                                ? 'border-rose-500/30 hover:border-rose-500/70'
                                                : 'border-white/10 hover:border-white/30'
                                }`}
                                onClick={() => onSelectFile(file.id)}
                            >
                                {/* Format & Status Badges in Top-Left Corner */}
                                <div className="absolute top-1.5 left-1.5 z-20 flex items-center gap-1">
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shadow-md tracking-wider leading-none ${format.color}`}>
                                        {format.text}
                                    </span>
                                    {isComplete ? (
                                        <span
                                            title="Complete: Meets all required limits"
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/95 text-slate-950 font-black backdrop-blur-md shadow-md border border-emerald-300 leading-none"
                                        >
                                            <Check size={9} strokeWidth={3.5} aria-hidden="true" />
                                            <span className="hidden sm:inline">Ready</span>
                                        </span>
                                    ) : status === 'partial' ? (
                                        <span
                                            title="Partial: Metadata exists but is below required limits"
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-600/95 text-white backdrop-blur-md shadow-md border border-rose-400/50 leading-none"
                                        >
                                            <span className="font-black text-[11px] leading-none">!</span>
                                            <span className="hidden sm:inline">Partial</span>
                                        </span>
                                    ) : (
                                        <span
                                            title="Empty: No metadata generated yet"
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-900/95 text-slate-100 backdrop-blur-md shadow-md border border-white/40 leading-none"
                                        >
                                            <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                                            <span className="hidden sm:inline">Empty</span>
                                        </span>
                                    )}
                                </div>

                                {/* Remove / Delete Cross Button */}
                                {onDeleteFile && (
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onDeleteFile(file.id);
                                        }}
                                        title="Remove file"
                                        className="absolute top-1 right-1 z-20 p-1 rounded-full bg-black/70 hover:bg-rose-600 text-white/80 hover:text-white transition-all shadow opacity-80 hover:opacity-100"
                                    >
                                        <X size={12} />
                                    </button>
                                )}

                                {file.preview ? (
                                    <img
                                        src={file.preview}
                                        alt={displayName}
                                        className={`w-full h-full object-cover transition-all duration-300 ${isGenerating ? 'blur-[2px] opacity-50' : ''}`}
                                    />
                                ) : (
                                    <div className={`text-gray-400 text-xs text-center p-1 font-mono truncate transition-all duration-300 ${isGenerating ? 'blur-[2px] opacity-50' : ''}`}>
                                        {displayName}
                                    </div>
                                )}

                                {/* In-flight state for this tile */}
                                {isGenerating && (
                                    <div
                                        role="status"
                                        aria-live="polite"
                                        className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-1 bg-slate-950/75 backdrop-blur-[2px] pointer-events-none p-1 text-center"
                                    >
                                        <Loader2 size={18} className="animate-spin text-emerald-400 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" />
                                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                                            Generating
                                        </span>
                                        {activeModelName && (
                                            <span className="text-[9px] font-semibold text-emerald-200 bg-emerald-950/90 px-1.5 py-0.5 rounded border border-emerald-400/40 truncate max-w-[95%] shadow">
                                                {activeModelName}
                                            </span>
                                        )}
                                    </div>
                                )}

                                {/* Per-tile generate control */}
                                {showGenerateButton && onGenerateFile && !isGenerating && (
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onGenerateFile(file.id);
                                        }}
                                        disabled={apiKeyCount === 0}
                                        title={apiKeyCount === 0 ? "Add an API key before generating" : isComplete ? "Regenerate metadata for this file" : "Generate metadata for this file"}
                                        aria-label={apiKeyCount === 0 ? "Add an API key before generating" : isComplete ? "Regenerate metadata for this file" : "Generate metadata for this file"}
                                        className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex max-w-[92%] items-center justify-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-semibold leading-none text-white bg-slate-900/90 backdrop-blur-md border border-white/15 shadow-lg opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-200 hover:bg-emerald-400 hover:border-emerald-300 hover:text-slate-950 hover:font-bold disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        {isComplete ? (
                                            <>
                                                <RefreshCw size={10} className="shrink-0" />
                                                <span className="truncate">Regenerate</span>
                                            </>
                                        ) : (
                                            <>
                                                <Sparkles size={10} className="shrink-0" />
                                                <span className="truncate">Generate</span>
                                            </>
                                        )}
                                    </button>
                                )}

                                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-transparent pt-6 pb-1.5 px-1.5 z-10 pointer-events-none">
                                    <div className="flex gap-1.5 items-center">
                                        {isComplete ? (
                                            <span
                                                title="Complete (Green)"
                                                className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-emerald-400 text-slate-950 shrink-0 shadow-md ring-1 ring-black/70 font-bold"
                                            >
                                                <Check size={10} strokeWidth={3.5} aria-hidden="true" />
                                            </span>
                                        ) : status === 'partial' ? (
                                            <span
                                                title="Partial (Red)"
                                                className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-rose-500 text-white shrink-0 shadow-md ring-1 ring-black/70 font-black text-[10px] leading-none"
                                            >
                                                !
                                            </span>
                                        ) : (
                                            <span
                                                title="Empty (White)"
                                                className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-white text-slate-900 shrink-0 shadow-md ring-1 ring-black/70"
                                            >
                                                <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />
                                            </span>
                                        )}
                                        <p className="text-[11px] text-white truncate font-medium drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">{displayName}</p>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
                )}
            </div>
        </div>
    );
}
