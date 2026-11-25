import { useState, useEffect, useRef, forwardRef } from "react";
import { Link, useLocation } from "react-router-dom";
import {
    Sparkles,
    CalendarDays,
    FileText,
    Maximize2,
    TrendingUp,
    ChevronLeft,
    ChevronRight,
    Command,
    Activity,
    type LucideIcon,
} from "lucide-react";
import { isGhostscriptLoaded } from "@/lib/media";
import { useToast } from "@/lib/hooks/useToast";
import { ToastContainer } from "@/components/Toast";

export interface ActionItem {
    id: string;
    label: string;
    href: string;
    icon: LucideIcon;
    color: string;
    hoverGlow: string;
    activeGradient: string;
}

export const ACTION_ITEMS: ActionItem[] = [
    {
        id: "generator",
        label: "Generator",
        href: "/generator",
        icon: Sparkles,
        color: "text-emerald-400",
        hoverGlow: "group-hover:text-emerald-300",
        activeGradient: "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 text-slate-950 font-extrabold shadow-md shadow-emerald-500/25 border border-emerald-300/40",
    },
    {
        id: "events",
        label: "Events",
        href: "/events",
        icon: CalendarDays,
        color: "text-amber-400",
        hoverGlow: "group-hover:text-amber-300",
        activeGradient: "bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 text-white shadow-md shadow-orange-500/30 border border-white/20",
    },
    {
        id: "prompts",
        label: "Prompts",
        href: "/prompts",
        icon: FileText,
        color: "text-teal-400",
        hoverGlow: "group-hover:text-teal-300",
        activeGradient: "bg-gradient-to-r from-emerald-500 via-teal-600 to-cyan-600 text-white shadow-md shadow-emerald-500/30 border border-white/20",
    },
    {
        id: "upscaler",
        label: "Upscaler",
        href: "/upscaler",
        icon: Maximize2,
        color: "text-emerald-400",
        hoverGlow: "group-hover:text-emerald-300",
        activeGradient: "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 text-slate-950 font-extrabold shadow-md shadow-emerald-500/25 border border-emerald-300/40",
    },
    {
        id: "stock-tracker",
        label: "Stock Tracker",
        href: "/stock-tracker",
        icon: TrendingUp,
        color: "text-cyan-400",
        hoverGlow: "group-hover:text-cyan-300",
        activeGradient: "bg-gradient-to-r from-cyan-500 via-teal-600 to-emerald-600 text-white shadow-md shadow-teal-500/30 border border-white/20",
    },
];

export interface ActionPanelProps {
    className?: string;
    style?: React.CSSProperties;
    children?: React.ReactNode;
    onAction?: (actionId: string) => void;
}

export const ActionPanel = forwardRef<HTMLDivElement, ActionPanelProps>(function ActionPanel(
    { className = "", style, children, onAction },
    ref
) {
    // Default to collapsed (not expanded), restoring pinned preference lazily
    const [isPinned, setIsPinned] = useState(() => {
        if (typeof window === "undefined") return false;
        try {
            return localStorage.getItem("taggen_action_panel_pinned") === "true";
        } catch {
            return false;
        }
    });
    const [isHovered, setIsHovered] = useState(false);

    const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const ignoreHoverRef = useRef(false);

    const { pathname } = useLocation();
    const { toasts, removeToast } = useToast();

    // Dynamically track Ghostscript engine status
    const [gsLoaded, setGsLoaded] = useState(() => {
        try {
            return isGhostscriptLoaded();
        } catch {
            return false;
        }
    });

    useEffect(() => {
        const timer = setInterval(() => {
            try {
                setGsLoaded(isGhostscriptLoaded());
            } catch {
                // Ignore errors
            }
        }, 2000);
        return () => clearInterval(timer);
    }, []);

    // Cleanup timeout on unmount
    useEffect(() => {
        return () => {
            if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
        };
    }, []);

    const isExpanded = isPinned || isHovered;

    // Hover handlers
    const handleMouseEnter = () => {
        if (ignoreHoverRef.current) return;
        if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
        hoverTimeoutRef.current = setTimeout(() => {
            setIsHovered(true);
        }, 100);
    };

    const handleMouseLeave = () => {
        ignoreHoverRef.current = false;
        if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
        hoverTimeoutRef.current = setTimeout(() => {
            setIsHovered(false);
        }, 150);
    };

    // Toggle button handler: pins/unpins or collapses
    const handleToggleClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);

        if (isExpanded) {
            // Collapse & unpin immediately
            setIsPinned(false);
            setIsHovered(false);
            ignoreHoverRef.current = true;
            try {
                localStorage.setItem("taggen_action_panel_pinned", "false");
            } catch {
                // Storage may be unavailable in private browsing.
            }
        } else {
            // Expand & pin open
            setIsPinned(true);
            setIsHovered(true);
            ignoreHoverRef.current = false;
            try {
                localStorage.setItem("taggen_action_panel_pinned", "true");
            } catch {
                // Storage may be unavailable in private browsing.
            }
        }
    };

    const handleItemClick = (_e: React.MouseEvent, item: ActionItem) => {
        if (onAction) {
            onAction(item.id);
        }
    };

    // Do not render on the home page
    if (pathname === "/") return null;

    return (
        <aside
            ref={ref}
            style={style}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            className={`group/panel relative z-20 flex flex-col shrink-0 h-full min-h-full self-stretch p-1.5 rounded-2xl
                bg-[#0c0c0e]/95 backdrop-blur-2xl
                border border-white/[0.08]
                shadow-[0_14px_45px_rgba(0,0,0,0.7)]
                transition-all duration-300 ease-in-out overflow-hidden
                ${isExpanded ? "w-36" : "w-12"}
                ${className}`}
        >
            {/* Ambient distinctive lighting effects */}
            <div className="pointer-events-none absolute -top-12 -left-12 w-32 h-32 rounded-full bg-gradient-to-br from-emerald-500/20 via-teal-500/10 to-transparent blur-xl" />
            <div className="pointer-events-none absolute -bottom-12 -right-12 w-32 h-32 rounded-full bg-gradient-to-tl from-teal-500/20 via-emerald-500/10 to-transparent blur-xl" />

            {/* Header: Title & Collapse/Expand Toggle Button */}
            <div className="relative z-10 flex items-center justify-between pb-1.5 mb-1.5 border-b border-white/[0.08] shrink-0 h-6">
                {isExpanded ? (
                    <>
                        <div className="flex items-center gap-1.5 min-w-0 pl-0.5">
                            <div className="w-5 h-5 rounded-lg bg-gradient-to-tr from-emerald-400 via-teal-400 to-emerald-500 flex items-center justify-center shrink-0 shadow-sm shadow-emerald-500/30 text-slate-950 font-bold">
                                <Command size={11} strokeWidth={2.5} />
                            </div>
                            <h2 className="text-[11px] font-bold tracking-tight bg-gradient-to-r from-white via-emerald-200 to-slate-200 bg-clip-text text-transparent truncate">
                                Actions
                            </h2>
                        </div>
                        <button
                            type="button"
                            onClick={handleToggleClick}
                            className="w-5 h-5 flex items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
                            title={isPinned ? "Unpin / Collapse Actions Panel" : "Collapse Actions Panel"}
                        >
                            <ChevronLeft size={13} />
                        </button>
                    </>
                ) : (
                    <div className="w-full flex items-center justify-center">
                        <button
                            type="button"
                            onClick={handleToggleClick}
                            className="w-5 h-5 flex items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
                            title="Expand & Pin Actions Panel"
                        >
                            <ChevronRight size={13} />
                        </button>
                    </div>
                )}
            </div>

            {/* Buttons List Container */}
            <div className="relative z-10 flex-1 min-h-0 overflow-y-auto space-y-1 panel-scrollbar">
                {ACTION_ITEMS.map((item) => {
                    const IconComponent = item.icon;
                    const isActive =
                        pathname === item.href ||
                        (item.id === "upscaler" && pathname === "/upscaller");
                    return (
                        <Link
                            key={item.id}
                            to={item.href}
                            onClick={(e) => handleItemClick(e, item)}
                            title={item.label}
                            className={`group w-full h-9 flex items-center gap-2 rounded-xl text-xs font-semibold transition-all hover:scale-[1.02] active:scale-95 ${!isExpanded ? "justify-center !px-0" : "px-2"
                                } ${isActive
                                    ? item.activeGradient
                                    : "bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 border border-white/[0.06] shadow-xs"
                                }`}
                        >
                            <IconComponent
                                size={15}
                                className={`shrink-0 transition-transform group-hover:scale-110 ${isActive
                                    ? "text-slate-950"
                                    : `${item.color} ${item.hoverGlow}`
                                    }`}
                            />
                            {isExpanded && (
                                <span className="truncate text-xs font-medium tracking-tight">
                                    {item.label}
                                </span>
                            )}
                        </Link>
                    );
                })}

                {/* Any additional children if passed */}
                {children}
            </div>

            {/* Engine Status */}
            <div className="relative z-10 mt-auto pt-1.5 border-t border-white/[0.08] shrink-0">
                {isExpanded ? (
                    <div className="p-2 border border-white/[0.08] rounded-xl bg-white/[0.02]">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                            <Activity size={12} className="text-emerald-400 shrink-0" />
                            <span className="truncate">Engine Status</span>
                        </div>
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-1 text-[11px]" title="Reads embedded EXIF metadata from uploaded images">
                                <span className="flex items-center gap-1 text-slate-300 font-medium truncate">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                                    EXIF
                                </span>
                                <span className="text-[10px] font-bold text-emerald-400 shrink-0">Ready</span>
                            </div>
                            <div className="flex items-center justify-between gap-1 text-[11px]" title="Client-side image conversion, compression, and resampling">
                                <span className="flex items-center gap-1 text-slate-300 font-medium truncate">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                                    Converter
                                </span>
                                <span className="text-[10px] font-bold text-emerald-400 shrink-0">Ready</span>
                            </div>
                            <div className="flex items-center justify-between gap-1 text-[11px]" title="Rasterizes EPS/AI vectors. Loads on demand.">
                                <span className="flex items-center gap-1 text-slate-300 font-medium truncate">
                                    <span className={`w-1.5 h-1.5 rounded-full ${gsLoaded ? "bg-emerald-400" : "bg-slate-500"} shrink-0`} />
                                    Ghostscript
                                </span>
                                <span className={`text-[10px] font-bold ${gsLoaded ? "text-emerald-400" : "text-slate-400"} shrink-0`}>
                                    {gsLoaded ? "Ready" : "Standby"}
                                </span>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div
                        className="flex flex-col items-center justify-center gap-1.5 py-1.5"
                        title={`Engine Status: EXIF (Ready), Converter (Ready), Ghostscript (${gsLoaded ? "Ready" : "Standby"})`}
                    >
                        <Activity size={13} className="text-emerald-400 shrink-0" />
                        <div className="flex flex-col gap-1 items-center">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="EXIF: Ready" />
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="Converter: Ready" />
                            <span
                                className={`w-1.5 h-1.5 rounded-full ${gsLoaded ? "bg-emerald-400" : "bg-slate-500"}`}
                                title={`Ghostscript: ${gsLoaded ? "Ready" : "Standby"}`}
                            />
                        </div>
                    </div>
                )}
            </div>

            <ToastContainer toasts={toasts} onRemove={removeToast} />
        </aside>
    );
});

export default ActionPanel;
