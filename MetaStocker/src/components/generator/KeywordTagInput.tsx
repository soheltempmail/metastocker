import React, { useState, useRef, useEffect, KeyboardEvent, ClipboardEvent } from "react";
import { X, Tag } from "lucide-react";

interface KeywordTagInputProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    className?: string;
    colorTheme?: 'purple' | 'blue' | 'emerald';
    disabled?: boolean;
}

export function KeywordTagInput({
    value,
    onChange,
    placeholder = "Type keyword and press comma or enter...",
    className = "",
    colorTheme = 'emerald',
    disabled = false,
}: KeywordTagInputProps) {
    // Parse comma-separated keywords into a clean array
    const keywords = value
        ? value.split(",").map((k) => k.trim()).filter((k) => k.length > 0)
        : [];

    const [insertIndex, setInsertIndex] = useState<number>(keywords.length);
    const [inputValue, setInputValue] = useState("");
    const [editingIndex, setEditingIndex] = useState<number | null>(null);
    const [editValue, setEditValue] = useState("");
    const [isRawMode, setIsRawMode] = useState(false);

    const containerRef = useRef<HTMLDivElement>(null);
    const activeInputRef = useRef<HTMLInputElement>(null);
    const editInputRef = useRef<HTMLInputElement>(null);
    const clampedInsertIndex = Math.min(insertIndex, keywords.length);

    // Keep active input focused
    useEffect(() => {
        if (!disabled && editingIndex === null && activeInputRef.current) {
            activeInputRef.current.focus();
        }
    }, [insertIndex, editingIndex, disabled]);

    // Auto focus editing input
    useEffect(() => {
        if (!disabled && editingIndex !== null && editInputRef.current) {
            editInputRef.current.focus();
            editInputRef.current.select();
        }
    }, [editingIndex, disabled]);

    const updateKeywords = (newKeywords: string[]) => {
        onChange(newKeywords.join(", "));
    };

    const handleInsertKeywords = (rawText: string) => {
        const parts = rawText
            .split(",")
            .map((k) => k.trim())
            .filter((k) => k.length > 0);

        if (parts.length === 0) return;

        const newKeywords = [...keywords];
        newKeywords.splice(clampedInsertIndex, 0, ...parts);
        updateKeywords(newKeywords);
        setInsertIndex(clampedInsertIndex + parts.length);
        setInputValue("");
    };

    const handleRemoveKeyword = (indexToRemove: number) => {
        if (indexToRemove < 0 || indexToRemove >= keywords.length) return;
        const newKeywords = keywords.filter((_, idx) => idx !== indexToRemove);
        updateKeywords(newKeywords);
        if (clampedInsertIndex > indexToRemove) {
            setInsertIndex(Math.max(0, clampedInsertIndex - 1));
        }
    };

    const handleSaveEdit = (index: number) => {
        const trimmed = editValue.trim();
        if (trimmed === "") {
            handleRemoveKeyword(index);
        } else {
            const updated = [...keywords];
            updated[index] = trimmed;
            updateKeywords(updated);
        }
        setEditingIndex(null);
        setEditValue("");
    };

    const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            handleInsertKeywords(inputValue);
        } else if (e.key === "Backspace" && inputValue === "") {
            if (clampedInsertIndex > 0) {
                e.preventDefault();
                // Removes front one (left of cursor)
                handleRemoveKeyword(clampedInsertIndex - 1);
            }
        } else if (e.key === "Delete" && inputValue === "") {
            if (clampedInsertIndex < keywords.length) {
                e.preventDefault();
                // Removes back one (right of cursor)
                handleRemoveKeyword(clampedInsertIndex);
            }
        } else if (e.key === "ArrowLeft" && inputValue === "") {
            if (clampedInsertIndex > 0) {
                e.preventDefault();
                setInsertIndex(clampedInsertIndex - 1);
            }
        } else if (e.key === "ArrowRight" && inputValue === "") {
            if (clampedInsertIndex < keywords.length) {
                e.preventDefault();
                setInsertIndex(clampedInsertIndex + 1);
            }
        }
    };

    const handleTagClick = (e: React.MouseEvent<HTMLElement>, index: number) => {
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        const clickX = e.clientX;
        const midX = rect.left + rect.width / 2;

        if (clickX < midX) {
            setInsertIndex(index); // Before tag
        } else {
            setInsertIndex(index + 1); // After tag
        }
        activeInputRef.current?.focus();
    };

    const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if (keywords.length === 0) {
            setInsertIndex(0);
            activeInputRef.current?.focus();
            return;
        }

        const container = containerRef.current;
        if (!container) return;

        const tagElements = container.querySelectorAll<HTMLElement>('[data-tag-index]');
        if (tagElements.length === 0) {
            setInsertIndex(keywords.length);
            activeInputRef.current?.focus();
            return;
        }

        let bestSlot = keywords.length;
        let minDistance = Infinity;

        tagElements.forEach((el) => {
            const idx = parseInt(el.getAttribute('data-tag-index') || '0', 10);
            const rect = el.getBoundingClientRect();

            // Distance to left edge of tag
            const distLeft = Math.hypot(e.clientX - rect.left, e.clientY - (rect.top + rect.height / 2));
            if (distLeft < minDistance) {
                minDistance = distLeft;
                bestSlot = idx;
            }

            // Distance to right edge of tag
            const distRight = Math.hypot(e.clientX - rect.right, e.clientY - (rect.top + rect.height / 2));
            if (distRight < minDistance) {
                minDistance = distRight;
                bestSlot = idx + 1;
            }
        });

        setInsertIndex(bestSlot);
        activeInputRef.current?.focus();
    };

    const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
        const pastedText = e.clipboardData.getData("text");
        if (pastedText.includes(",")) {
            e.preventDefault();
            handleInsertKeywords(pastedText);
        }
    };

    const handleInputBlur = () => {
        if (inputValue.trim()) {
            handleInsertKeywords(inputValue);
        }
    };

    const themes = {
        purple: {
            container: "bg-[#12111d] border border-violet-400/25 focus-within:ring-2 focus-within:ring-violet-400/30 focus-within:border-violet-400/65",
            tag: "bg-violet-500/12 text-slate-100 border border-violet-400/25 hover:bg-violet-500/20 shadow-xs",
            icon: "text-slate-400 hover:text-rose-400 hover:bg-rose-950/40",
            cursorLine: "border-l-2 border-violet-400",
            inputUnderline: "border-violet-400",
        },
        blue: {
            container: "bg-[#0b151e] border border-sky-400/25 focus-within:ring-2 focus-within:ring-sky-400/30 focus-within:border-sky-400/65",
            tag: "bg-sky-500/12 text-slate-100 border border-sky-400/25 hover:bg-sky-500/20 shadow-xs",
            icon: "text-slate-400 hover:text-rose-400 hover:bg-rose-950/40",
            cursorLine: "border-l-2 border-sky-400",
            inputUnderline: "border-sky-400",
        },
        emerald: {
            container: "bg-[#0b1814] border border-emerald-400/25 focus-within:ring-2 focus-within:ring-emerald-400/30 focus-within:border-emerald-400/65",
            tag: "bg-emerald-500/12 text-slate-100 border border-emerald-400/25 hover:bg-emerald-500/20 shadow-xs",
            icon: "text-slate-400 hover:text-rose-400 hover:bg-rose-950/40",
            cursorLine: "border-l-2 border-emerald-400",
            inputUnderline: "border-emerald-400",
        },
    };

    const currentTheme = themes[colorTheme] || themes.emerald;

    if (disabled) {
        return (
            <div className={`w-full min-h-[120px] h-auto p-2.5 ${currentTheme.container} border rounded-lg flex flex-col justify-start text-xs text-gray-500 cursor-default select-none ${className}`}>
                <span className="italic">{placeholder}</span>
            </div>
        );
    }

    if (isRawMode) {
        return (
            <div className="space-y-1">
                <div className="flex justify-end">
                    <button
                        type="button"
                        onClick={() => setIsRawMode(false)}
                        className="text-[11px] font-semibold text-emerald-400 hover:underline flex items-center gap-1"
                    >
                        <Tag size={12} /> Switch to Tag Boxes
                    </button>
                </div>
                <textarea
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={placeholder}
                    rows={3}
                    className={`w-full px-2.5 py-2 ${currentTheme.container} border rounded-lg outline-none text-sm resize-y text-white`}
                />
            </div>
        );
    }

    // Zero-width layout cursor at current insertIndex
    const renderZeroShiftCursor = () => {
        if (inputValue.length === 0) {
            return (
                <span className="inline-flex items-center shrink-0 -mx-0.5 z-10 pointer-events-none">
                    <span className={`w-0.5 h-4 border-l-2 ${currentTheme.cursorLine} animate-pulse`} />
                </span>
            );
        }

        return (
            <input
                ref={activeInputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleInputKeyDown}
                onPaste={handlePaste}
                onBlur={handleInputBlur}
                style={{ width: `${Math.max(30, inputValue.length * 9)}px` }}
                className={`bg-transparent text-xs sm:text-sm font-semibold text-white focus:outline-none py-0 px-0.5 border-b-2 ${currentTheme.inputUnderline}`}
            />
        );
    };

    return (
        <div
            ref={containerRef}
            onClick={handleContainerClick}
            className={`w-full min-h-[120px] h-auto p-2 ${currentTheme.container} border rounded-lg transition-all flex flex-wrap gap-1.5 items-start content-start cursor-text relative ${className}`}
        >
            {/* Hidden input to capture key events when input is empty */}
            <input
                ref={activeInputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleInputKeyDown}
                onPaste={handlePaste}
                onBlur={handleInputBlur}
                placeholder={keywords.length === 0 ? placeholder : ""}
                className="sr-only"
                aria-hidden="true"
            />

            {keywords.map((kw, idx) => {
                const isEditingThis = editingIndex === idx;

                return (
                    <React.Fragment key={`${kw}-${idx}`}>
                        {/* Zero-Shift Cursor Slot at Index `idx` */}
                        {clampedInsertIndex === idx && renderZeroShiftCursor()}

                        {/* The Tag Box */}
                        {isEditingThis ? (
                            <input
                                ref={editInputRef}
                                type="text"
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                        e.preventDefault();
                                        handleSaveEdit(idx);
                                    } else if (e.key === "Escape") {
                                        setEditingIndex(null);
                                    }
                                }}
                                onBlur={() => handleSaveEdit(idx)}
                                className={`px-2 py-0.5 rounded-md text-xs font-semibold bg-gray-900 border-2 ${currentTheme.inputUnderline} text-white outline-none min-w-[70px] max-w-[180px]`}
                            />
                        ) : (
                            <span
                                data-tag-index={idx}
                                onClick={(e) => handleTagClick(e, idx)}
                                onDoubleClick={(e) => {
                                    e.stopPropagation();
                                    setEditingIndex(idx);
                                    setEditValue(kw);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border transition-all cursor-pointer select-none ${currentTheme.tag}`}
                                title="Click to place blinking cursor here. Double-click to edit."
                            >
                                <span className="truncate max-w-[180px]">{kw}</span>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleRemoveKeyword(idx);
                                    }}
                                    className={`p-0.5 rounded-full transition-colors shrink-0 ${currentTheme.icon}`}
                                    title={`Delete "${kw}"`}
                                >
                                    <X size={11} />
                                </button>
                            </span>
                        )}
                    </React.Fragment>
                );
            })}

            {/* Insertion Cursor Slot at the end (`insertIndex === keywords.length`) */}
            {clampedInsertIndex === keywords.length && renderZeroShiftCursor()}
        </div>
    );
}
