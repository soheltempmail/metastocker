import { useState, useRef, useEffect } from "react";
import { LayoutGrid } from "lucide-react";
import type { GridSize } from "./FileGrid";

interface GridSizeDropdownProps {
    value: GridSize;
    onChange: (size: GridSize) => void;
    dropdownPosition?: 'top' | 'bottom';
}

const GRID_SIZE_LABELS: Record<GridSize, string> = {
    small: 'Small',
    medium: 'Medium',
    big: 'Large',
};

export function GridSizeDropdown({ value, onChange, dropdownPosition = 'bottom' }: GridSizeDropdownProps) {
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

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                onClick={() => setDropdownOpen((o) => !o)}
                className="h-10 px-3 bg-slate-900/70 hover:bg-slate-900/95 text-white backdrop-blur-md border border-white/15 hover:border-white/30 rounded-xl shadow-lg hover:shadow-xl opacity-75 hover:opacity-100 transition-all hover:scale-105 flex items-center gap-2"
                title={`Grid Size: ${GRID_SIZE_LABELS[value]}. Click to change.`}
            >
                <LayoutGrid size={16} className="text-emerald-400" />
                <span className="text-xs font-medium hidden sm:inline">{GRID_SIZE_LABELS[value]}</span>
            </button>

            {dropdownOpen && (
                <div className={`absolute ${dropdownPosition === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'} left-0 w-36 bg-slate-900/95 backdrop-blur-xl border border-white/20 rounded-xl shadow-2xl py-1 overflow-hidden z-40 animate-scaleIn`}>
                    {(['small', 'medium', 'big'] as GridSize[]).map((size) => (
                        <button
                            key={size}
                            onClick={() => {
                                onChange(size);
                                setDropdownOpen(false);
                            }}
                            className={`w-full text-left px-3.5 py-2 text-xs font-medium flex items-center justify-between transition-colors ${
                                value === size
                                    ? 'bg-emerald-500/20 text-emerald-300 font-bold'
                                    : 'text-gray-300 hover:bg-white/10 hover:text-white'
                            }`}
                        >
                            <span>{GRID_SIZE_LABELS[size]}</span>
                            {value === size && <span className="text-emerald-400 text-xs font-bold">✓</span>}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
