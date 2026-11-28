import {
    Wand2,
    CalendarDays,
    BookOpen,
    ImageUp,
    ChartLine,
    type LucideIcon,
} from "lucide-react";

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
        icon: Wand2,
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
        icon: BookOpen,
        color: "text-teal-400",
        hoverGlow: "group-hover:text-teal-300",
        activeGradient: "bg-gradient-to-r from-emerald-500 via-teal-600 to-cyan-600 text-white shadow-md shadow-emerald-500/30 border border-white/20",
    },
    {
        id: "upscaler",
        label: "Upscaler",
        href: "/upscaler",
        icon: ImageUp,
        color: "text-emerald-400",
        hoverGlow: "group-hover:text-emerald-300",
        activeGradient: "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 text-slate-950 font-extrabold shadow-md shadow-emerald-500/25 border border-emerald-300/40",
    },
    {
        id: "stock-tracker",
        label: "Stock Tracker",
        href: "/stock-tracker",
        icon: ChartLine,
        color: "text-cyan-400",
        hoverGlow: "group-hover:text-cyan-300",
        activeGradient: "bg-gradient-to-r from-cyan-500 via-teal-600 to-emerald-600 text-white shadow-md shadow-teal-500/30 border border-white/20",
    },
];
