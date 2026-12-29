import { useState, useEffect, useRef, forwardRef } from "react";
import { Link, useLocation } from "react-router-dom";
import {
    ChevronLeft,
    ChevronRight,
    Command,
    Activity,
} from "lucide-react";
import { isGhostscriptLoaded } from "@/lib/media";
import { isExifEngineReady } from "@/lib/metadata/exif";
import { useToast } from "@/lib/hooks/useToast";
import { ToastContainer } from "@/components/Toast";
import { ACTION_ITEMS, type ActionItem } from "./actionItems";

export { ACTION_ITEMS, type ActionItem };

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

    // All engines run in the browser, so readiness is a local check.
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
                // Ghostscript may not be loaded yet.
            }
        }, 2000);
        return () => clearInterval(timer);
    }, []);

    // EXIF uses the local parser; the converter needs a canvas.
    const [exifReady] = useState(() => isExifEngineReady());
    const converterReady =
        typeof document !== "undefined" && Boolean(document.createElement("canvas").getContext("2d"));
    const gsReady = () => gsLoaded;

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
                bg-gradient-to-b from-[#1e293b]/95 via-[#172536]/95 to-[#16202e]/95 backdrop-blur-2xl
                border border-emerald-400/25
                shadow-[0_14px_45px_rgba(0,0,0,0.7)]
                transition-all duration-300 ease-in-out overflow-hidden
                ${isExpanded ? "w-24" : "w-12"}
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
            <div
                className={`relative z-10 flex-1 min-h-0 overflow-y-auto panel-scrollbar ${
                    isExpanded ? "space-y-1.5" : "space-y-1"
                }`}
            >
                {ACTION_ITEMS.map((item) => {
                    const IconComponent = item.icon;
                    const isActive =
                        !item.external &&
                        !item.comingSoon &&
                        (pathname === item.href ||
                            (item.id === "upscaler" && pathname === "/upscaller"));

                    if (item.comingSoon) {
                        return (
                            <div
                                key={item.id}
                                aria-disabled="true"
                                title={`${item.label} (Coming Soon)`}
                                className={`relative flex items-center rounded-xl text-xs font-semibold cursor-not-allowed opacity-60 bg-white/[0.02] text-slate-400 border border-dashed border-white/[0.08] ${
                                    isExpanded
                                        ? "w-full aspect-square flex-col justify-center gap-1.5 p-1.5 text-center"
                                        : "w-full h-9 justify-center !px-0"
                                }`}
                            >
                                {isExpanded && (
                                    <span className="absolute top-1 right-1 px-1 py-px rounded text-[7px] font-bold uppercase tracking-wider leading-none bg-white/[0.08] text-slate-300 border border-white/[0.1]">
                                        Soon
                                    </span>
                                )}
                                <IconComponent
                                    size={isExpanded ? 18 : 15}
                                    className={`shrink-0 ${item.color} opacity-60`}
                                />
                                {isExpanded && (
                                    <span className="w-full text-[10px] leading-tight font-medium tracking-tight text-center">
                                        {item.label}
                                    </span>
                                )}
                            </div>
                        );
                    }

                    const linkClassName = `group flex items-center rounded-xl text-xs font-semibold transition-all hover:scale-[1.02] active:scale-95 ${
                        isExpanded
                            ? "w-full aspect-square flex-col justify-center gap-1.5 p-1.5 text-center"
                            : "w-full h-9 justify-center !px-0"
                    } ${isActive
                            ? item.activeGradient
                            : "bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 border border-white/[0.06] shadow-xs"
                        }`;

                    const linkContent = (
                        <>
                            <IconComponent
                                size={isExpanded ? 18 : 15}
                                className={`shrink-0 transition-transform group-hover:scale-110 ${isActive
                                    ? "text-slate-950"
                                    : `${item.color} ${item.hoverGlow}`
                                    }`}
                            />
                            {isExpanded && (
                                <span className="w-full text-[10px] leading-tight font-medium tracking-tight text-center">
                                    {item.label}
                                </span>
                            )}
                        </>
                    );

                    // Proxied sub-apps live outside the SPA, so they need a full
                    // document request instead of a client-side router navigation.
                    if (item.external) {
                        return (
                            <a
                                key={item.id}
                                href={item.href}
                                onClick={(e) => handleItemClick(e, item)}
                                title={item.label}
                                className={linkClassName}
                            >
                                {linkContent}
                            </a>
                        );
                    }

                    return (
                        <Link
                            key={item.id}
                            to={item.href}
                            onClick={(e) => handleItemClick(e, item)}
                            title={item.label}
                            className={linkClassName}
                        >
                            {linkContent}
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
                            <div className="flex items-center gap-1.5 text-[11px]" title={`EXIF: reads embedded metadata from uploaded images (${exifReady ? "Ready" : "Standby"})`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${exifReady ? "bg-emerald-400" : "bg-slate-500"} shrink-0`} />
                                <span className="text-slate-300 font-medium truncate">EXIF</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px]" title={`Converter: image conversion, compression, and resampling (${converterReady ? "Ready" : "Standby"})`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${converterReady ? "bg-emerald-400" : "bg-slate-500"} shrink-0`} />
                                <span className="text-slate-300 font-medium truncate">Converter</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px]" title={`Ghostscript: rasterizes PDF/AI/EPS vectors (${gsReady() ? "Ready" : "Standby"})`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${gsReady() ? "bg-emerald-400" : "bg-slate-500"} shrink-0`} />
                                <span className="text-slate-300 font-medium truncate">Ghostscript</span>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div
                        className="flex flex-col items-center justify-center gap-1.5 py-1.5"
                        title={`Engine Status: EXIF (${exifReady ? "Ready" : "Standby"}), Converter (${converterReady ? "Ready" : "Standby"}), Ghostscript (${gsReady() ? "Ready" : "Standby"})`}
                    >
                        <Activity size={13} className="text-emerald-400 shrink-0" />
                        <div className="flex flex-col gap-1 items-center">
                            <span className={`w-1.5 h-1.5 rounded-full ${exifReady ? "bg-emerald-400" : "bg-slate-500"}`} title={`EXIF: ${exifReady ? "Ready" : "Standby"}`} />
                            <span className={`w-1.5 h-1.5 rounded-full ${converterReady ? "bg-emerald-400" : "bg-slate-500"}`} title={`Converter: ${converterReady ? "Ready" : "Standby"}`} />
                            <span
                                className={`w-1.5 h-1.5 rounded-full ${gsReady() ? "bg-emerald-400" : "bg-slate-500"}`}
                                title={`Ghostscript: ${gsReady() ? "Ready" : "Standby"}`}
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
