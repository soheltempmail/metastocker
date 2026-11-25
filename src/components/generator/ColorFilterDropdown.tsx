import { useState, useRef, useEffect } from "react";
import { Filter, Check, RotateCw } from "lucide-react";
import type { ColorFilter } from "./FileGrid";

interface ColorFilterDropdownProps {
    value: ColorFilter;
    onChange: (filter: ColorFilter) => void;
    counts: {
        all: number;
        complete: number;
        partial: number;
        empty: number;
    };
    dropdownPosition?: 'top' | 'bottom';
    onSync?: () => void;
    isSyncing?: boolean;
}

export function ColorFilterDropdown({
    value,
    onChange,
    counts,
    dropdownPosition = 'bottom',
    onSync,
    isSyncing = false,
}: ColorFilterDropdownProps) {
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const options: { id: ColorFilter; label: string; count: number; colorClass: string; isComplete?: boolean }[] = [
        { id: "all", label: "All Files", count: counts.all, colorClass: "border border-gray-400 bg-gray-500/30" },
        { id: "complete", label: "Complete (Green)", count: counts.complete, colorClass: "bg-emerald-400", isComplete: true },
        { id: "partial", label: "Partial (Red)", count: counts.partial, colorClass: "bg-rose-400" },
        { id: "empty", label: "Empty (White)", count: counts.empty, colorClass: "bg-white" },
    ];

    const currentOption = options.find((o) => o.id === value) || options[0];

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                onClick={() => setDropdownOpen((o) => !o)}
                className={`h-10 px-3 bg-slate-900/70 hover:bg-slate-900/95 text-white backdrop-blur-md border rounded-xl shadow-lg hover:shadow-xl transition-all hover:scale-105 flex items-center gap-2 ${
                    value !== "all"
                        ? "border-emerald-400/50 opacity-100 ring-1 ring-emerald-400/30"
                        : "border-white/15 hover:border-white/30 opacity-75 hover:opacity-100"
                }`}
                title={`Color Filter: ${currentOption.label}. Click to change.`}
            >
                <Filter size={16} className={value !== "all" ? "text-emerald-400" : "text-gray-300"} />
                <span className="text-xs font-medium hidden sm:inline">Color Filter</span>
                {value !== "all" ? (
                    <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            value === "complete" ? "bg-emerald-400" : value === "partial" ? "bg-rose-400" : "bg-white"
                        }`}
                    />
                ) : (
                    <span className="text-[11px] text-gray-400 font-mono hidden md:inline">({counts.all})</span>
                )}
            </button>

            {dropdownOpen && (
                <div className={`absolute ${dropdownPosition === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'} right-0 w-52 bg-slate-900/95 backdrop-blur-xl border border-white/20 rounded-xl shadow-2xl py-1.5 overflow-hidden z-40 animate-scaleIn`}>
                    <div className="px-3.5 py-1.5 text-[10px] font-bold text-gray-400 uppercase tracking-wider border-b border-white/10">
                        Color Filter
                    </div>
                    {options.map((opt) => (
                        <button
                            key={opt.id}
                            onClick={() => {
                                onChange(opt.id);
                                setDropdownOpen(false);
                            }}
                            className={`w-full text-left px-3.5 py-2 text-xs font-medium flex items-center justify-between transition-colors ${
                                value === opt.id
                                    ? "bg-emerald-500/20 text-emerald-300 font-bold"
                                    : "text-gray-300 hover:bg-white/10 hover:text-white"
                            }`}
                        >
                            <div className="flex items-center gap-2 min-w-0">
                                {opt.isComplete ? (
                                    <span className="inline-flex items-center justify-center w-3 h-3 rounded-full bg-emerald-400 text-slate-950 font-bold shrink-0">
                                        <Check size={8} strokeWidth={3.5} aria-hidden="true" />
                                    </span>
                                ) : (
                                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${opt.colorClass}`} />
                                )}
                                <span className="truncate">{opt.label}</span>
                            </div>
                            <span className="text-[11px] opacity-70 ml-2 font-mono shrink-0">({opt.count})</span>
                        </button>
                    ))}
                    {onSync && (
                        <div className="pt-1 mt-1 border-t border-white/10 px-1">
                            <button
                                type="button"
                                onClick={() => {
                                    setDropdownOpen(false);
                                    onSync();
                                }}
                                disabled={isSyncing}
                                className="w-full text-left px-2.5 py-1.5 text-[11px] font-semibold rounded-lg text-emerald-300 hover:bg-emerald-500/20 flex items-center gap-2 transition-colors disabled:opacity-50"
                            >
                                <RotateCw size={13} className={`shrink-0 ${isSyncing ? "animate-spin" : ""}`} />
                                <span>Recheck & Sync Indicators</span>
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
