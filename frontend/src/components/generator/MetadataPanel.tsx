import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, Video as VideoIcon, Check, Copy } from "lucide-react";
import type { FileWithMetadata, GeneratorSettings } from "@/lib/types";
import { getMetadataStatus } from "./FileGrid";
import { KeywordTagInput } from "./KeywordTagInput";

interface MetadataPanelProps {
    selectedFile: FileWithMetadata | null;
    fileCount: number;
    onMetadataChange: (id: string, field: 'title' | 'description' | 'keywords', value: string) => void;
    className?: string;
    style?: React.CSSProperties;
    floatingActions?: React.ReactNode;
    settings?: GeneratorSettings;
}

export function MetadataPanel({
    selectedFile,
    fileCount,
    onMetadataChange,
    className = "",
    style,
    floatingActions,
    settings,
}: MetadataPanelProps) {
    const [copiedField, setCopiedField] = useState<string | null>(null);

    const handleCopy = (field: string, text: string) => {
        if (!text || !text.trim()) return;
        navigator.clipboard.writeText(text.trim());
        setCopiedField(field);
        setTimeout(() => setCopiedField(null), 1800);
    };

    const fileStatus = selectedFile ? getMetadataStatus(selectedFile.title, selectedFile.description, selectedFile.keywords, settings) : null;
    return (
        <div style={style} className={`card-modern !p-0 flex flex-col shrink-0 h-full md:h-full relative ${className}`}>
            {/* FIXED TOP SECTION: Image Preview & File Name */}
            {selectedFile ? (
                <div className="shrink-0 p-2.5 sm:p-3 border-b border-white/[0.08] bg-black/40 space-y-2 rounded-t-[1.25rem] overflow-hidden">
                    {selectedFile.type === 'video' ? (
                        <video
                            src={selectedFile.preview}
                            controls
                            className="max-h-40 max-w-full mx-auto rounded-lg shadow object-contain"
                        />
                    ) : (
                        <img
                            src={selectedFile.preview}
                            alt={selectedFile.originalName || selectedFile.fileName}
                            className="max-h-40 max-w-full mx-auto rounded-lg shadow object-contain"
                        />
                    )}
                    <div className="flex items-center gap-2 px-1">
                        {fileStatus && (
                            <span
                                title={
                                    fileStatus === 'complete'
                                        ? 'Complete'
                                        : fileStatus === 'partial'
                                            ? 'Partial'
                                            : 'Empty'
                                }
                                aria-label={
                                    fileStatus === 'complete'
                                        ? 'Complete'
                                        : fileStatus === 'partial'
                                            ? 'Partial'
                                            : 'Empty'
                                }
                                className={`w-3 h-3 rounded-full shrink-0 shadow-md ring-1 ring-black/60 ${
                                    fileStatus === 'complete'
                                        ? 'bg-emerald-400'
                                        : fileStatus === 'partial'
                                            ? 'bg-rose-500'
                                            : 'bg-white'
                                }`}
                            />
                        )}
                        <div className="text-sm font-medium text-white truncate flex-1 text-center" title={selectedFile.originalName || selectedFile.fileName}>
                            {selectedFile.originalName || selectedFile.fileName}
                        </div>
                    </div>
                </div>
            ) : (
                <div className="shrink-0 p-5 border-b border-white/[0.08] bg-black/30 flex flex-col items-center justify-center gap-2 text-center rounded-t-[1.25rem] overflow-hidden">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shadow-xs">
                        <ImageIcon size={20} />
                    </div>
                    <p className="text-xs font-semibold text-slate-200">No Asset Selected</p>
                    <p className="text-[11px] text-gray-400 max-w-[200px]">
                        Select any file or drop media to inspect and edit metadata.
                    </p>
                </div>
            )}

            {/* SCROLLABLE BOTTOM SECTION: Metadata Header & Form Fields */}
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col panel-scrollbar rounded-b-[1.25rem]">
                <div className="shrink-0 px-2.5 py-2 border-b border-white/[0.08] flex items-center justify-between bg-black/60 sticky top-0 z-10 backdrop-blur-sm">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-base font-bold text-white">Metadata</h3>
                        {selectedFile && (selectedFile.title?.trim() || selectedFile.description?.trim() || selectedFile.keywords?.trim()) && (
                            <button
                                type="button"
                                onClick={() => {
                                    const allText = [
                                        selectedFile.title ? `Title:\n${selectedFile.title}` : "",
                                        selectedFile.description ? `Description:\n${selectedFile.description}` : "",
                                        selectedFile.keywords ? `Keywords:\n${selectedFile.keywords}` : "",
                                    ].filter(Boolean).join("\n\n");
                                    handleCopy("all", allText);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold text-slate-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] transition-all hover:scale-[1.02] active:scale-95"
                                title="Copy Title, Description, and Keywords together"
                            >
                                {copiedField === "all" ? (
                                    <>
                                        <Check size={10} className="text-emerald-400" />
                                        <span className="text-emerald-400 font-bold">All Copied!</span>
                                    </>
                                ) : (
                                    <>
                                        <Copy size={10} className="text-emerald-400" />
                                        <span>Copy All</span>
                                    </>
                                )}
                            </button>
                        )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                        <span className="font-bold">{fileCount} {fileCount === 1 ? 'File' : 'Files'}</span>
                        {selectedFile && (
                            <div className="flex items-center gap-1.5 text-emerald-400">
                                {selectedFile.type === 'video' ? (
                                    <VideoIcon size={16} />
                                ) : (
                                    <ImageIcon size={16} />
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <div className={`px-2.5 py-3 space-y-3 flex-1 flex flex-col min-h-0 ${floatingActions ? 'pb-20' : ''}`}>
                    <MetadataField
                        label="Title"
                        value={selectedFile ? selectedFile.title : ""}
                        charCount={selectedFile ? selectedFile.title.length : 0}
                        onChange={(v) => selectedFile && onMetadataChange(selectedFile.id, 'title', v)}
                        onCopy={() => selectedFile?.title && handleCopy("title", selectedFile.title)}
                        isCopied={copiedField === "title"}
                        placeholder={selectedFile ? "Enter title..." : "Title will appear here..."}
                        rows={2}
                        colorTheme="blue"
                        disabled={!selectedFile}
                    />

                    <MetadataField
                        label="Description"
                        value={selectedFile ? selectedFile.description : ""}
                        charCount={selectedFile ? selectedFile.description.length : 0}
                        onChange={(v) => selectedFile && onMetadataChange(selectedFile.id, 'description', v)}
                        onCopy={() => selectedFile?.description && handleCopy("description", selectedFile.description)}
                        isCopied={copiedField === "description"}
                        placeholder={selectedFile ? "Enter description..." : "Description will appear here..."}
                        rows={2}
                        colorTheme="emerald"
                        disabled={!selectedFile}
                    />

                    <div>
                        <label className="block text-xs mb-1.5 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 text-violet-200 font-semibold text-xs">
                                    <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />
                                    Keywords
                                </span>
                                {selectedFile?.keywords?.trim() && (
                                    <button
                                        type="button"
                                        onClick={() => handleCopy("keywords", selectedFile.keywords)}
                                        className="inline-flex items-center gap-1 text-[10px] text-slate-300 hover:text-violet-200 px-1.5 py-0.5 rounded-md hover:bg-violet-500/15 transition-colors"
                                        title="Copy all keywords"
                                    >
                                        {copiedField === "keywords" ? (
                                            <>
                                                <Check size={10} className="text-violet-300" />
                                                <span className="text-violet-200 font-bold">Copied!</span>
                                            </>
                                        ) : (
                                            <>
                                                <Copy size={10} />
                                                <span>Copy</span>
                                            </>
                                        )}
                                    </button>
                                )}
                            </div>
                            <span className="text-[10px] font-semibold text-violet-200/85 bg-violet-500/10 border border-violet-400/25 px-1.5 py-0.5 rounded-md">
                                {selectedFile?.keywords ? selectedFile.keywords.split(',').filter(k => k.trim()).length : 0} keywords
                            </span>
                        </label>
                        <KeywordTagInput
                            value={selectedFile ? selectedFile.keywords : ""}
                            onChange={(v) => selectedFile && onMetadataChange(selectedFile.id, 'keywords', v)}
                            placeholder={selectedFile ? "Enter keywords..." : "Keywords will appear here..."}
                            colorTheme="purple"
                            className="min-h-[120px] h-auto"
                            disabled={!selectedFile}
                        />
                    </div>
                </div>
            </div>

            {/* FLOATING ACTION BAR: Generate & Export Buttons */}
            {floatingActions && (
                <div className="absolute bottom-2.5 left-2.5 right-2.5 z-20 pointer-events-auto">
                    {floatingActions}
                </div>
            )}
        </div>
    );
}

interface MetadataFieldProps {
    label: string;
    value: string;
    charCount: number | string;
    onChange: (value: string) => void;
    placeholder: string;
    rows?: number;
    heightClass?: string;
    colorTheme?: 'blue' | 'emerald' | 'purple';
    disabled?: boolean;
    onCopy?: () => void;
    isCopied?: boolean;
}

const THEMES = {
    blue: {
        dot: "bg-sky-400",
        bg: "bg-[#0b151e]",
        border: "border-sky-400/25",
        focus: "focus:ring-2 focus:ring-sky-400/30 focus:border-sky-400/65",
        label: "text-sky-200 font-semibold text-xs",
        badge: "text-sky-200/85 bg-sky-500/10 border border-sky-400/25",
        copyHover: "hover:text-sky-200 hover:bg-sky-500/15",
        copyDone: "text-sky-300",
    },
    emerald: {
        dot: "bg-emerald-400",
        bg: "bg-[#0b1814]",
        border: "border-emerald-400/25",
        focus: "focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-400/65",
        label: "text-emerald-200 font-semibold text-xs",
        badge: "text-emerald-200/85 bg-emerald-500/10 border border-emerald-400/25",
        copyHover: "hover:text-emerald-200 hover:bg-emerald-500/15",
        copyDone: "text-emerald-300",
    },
    purple: {
        dot: "bg-violet-400",
        bg: "bg-[#12111d]",
        border: "border-violet-400/25",
        focus: "focus:ring-2 focus:ring-violet-400/30 focus:border-violet-400/65",
        label: "text-violet-200 font-semibold text-xs",
        badge: "text-violet-200/85 bg-violet-500/10 border border-violet-400/25",
        copyHover: "hover:text-violet-200 hover:bg-violet-500/15",
        copyDone: "text-violet-300",
    },
};

function MetadataField({
    label,
    value,
    charCount,
    onChange,
    placeholder,
    rows = 2,
    heightClass = "",
    colorTheme = 'emerald',
    disabled = false,
    onCopy,
    isCopied = false,
}: MetadataFieldProps) {
    const theme = THEMES[colorTheme] || THEMES.emerald;
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.style.height = "auto";
        const minHeight = 52; // 2 lines
        const maxHeight = 72; // 3 lines
        el.style.height = `${Math.min(Math.max(el.scrollHeight, minHeight), maxHeight)}px`;
    }, [value]);

    return (
        <div>
            <label className="block text-xs mb-1.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 ${theme.label}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${theme.dot}`} />
                        {label}
                    </span>
                    {onCopy && value?.trim() && (
                        <button
                            type="button"
                            onClick={onCopy}
                            className={`inline-flex items-center gap-1 text-[10px] text-slate-300 px-1.5 py-0.5 rounded-md transition-colors ${theme.copyHover}`}
                            title={`Copy ${label}`}
                        >
                            {isCopied ? (
                                <>
                                    <Check size={10} className={theme.copyDone} />
                                    <span className={`${theme.copyDone} font-bold`}>Copied!</span>
                                </>
                            ) : (
                                <>
                                    <Copy size={10} />
                                    <span>Copy</span>
                                </>
                            )}
                        </button>
                    )}
                </div>
                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${theme.badge}`}>
                    {charCount} chars
                </span>
            </label>
            <textarea
                ref={textareaRef}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                rows={rows}
                disabled={disabled}
                className={`w-full min-h-[52px] max-h-[72px] ${heightClass} px-2.5 py-1.5 ${theme.bg} border ${theme.border} rounded-lg ${
                    disabled
                        ? "cursor-default text-slate-400 placeholder-slate-500"
                        : theme.focus + " text-slate-100 placeholder-slate-500"
                } outline-none text-xs font-normal leading-relaxed resize-none overflow-y-auto custom-scrollbar transition-all`}
            />
        </div>
    );
}
