import {
    Wand2,
    CalendarDays,
    BookOpen,
    ImageUp,
    ChartLine,
    Clapperboard,
    Tags,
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
    /**
     * Set for workspaces served by the server (proxied sub-apps) rather than by the
     * react-router SPA. These must render a plain <a> so the browser makes a real
     * document request and the Vercel rewrite can take over.
     */
    external?: boolean;
    /** Marks workspaces that are not yet live and should display a "Coming Soon" state. */
    comingSoon?: boolean;
}

export const ACTION_ITEMS: ActionItem[] = [
    {
        id: "generator",
        label: "Metadata",
        href: "/generator",
        icon: Wand2,
        color: "text-emerald-400",
        hoverGlow: "group-hover:text-emerald-300",
        activeGradient: "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 text-slate-950 font-extrabold shadow-md shadow-emerald-500/25 border border-emerald-300/40",
    },
    {
        // Served by the proxied Keybridge app — see the /keybridge rewrite in vercel.json.
        // Absolute so the button always lands on the production domain, even when the
        // app is opened through a *.vercel.app deployment URL.
        id: "video-maker",
        label: "Video Maker",
        href: "https://www.metastocker.online/keybridge",
        icon: Clapperboard,
        color: "text-violet-400",
        hoverGlow: "group-hover:text-violet-300",
        activeGradient: "bg-gradient-to-r from-violet-500 via-fuchsia-500 to-purple-600 text-white shadow-md shadow-fuchsia-500/30 border border-white/20",
        external: true,
    },
    {
        id: "taggen",
        label: "TagGen",
        href: "https://taggen.site",
        icon: Tags,
        color: "text-sky-400",
        hoverGlow: "group-hover:text-sky-300",
        activeGradient: "bg-gradient-to-r from-sky-500 via-blue-500 to-indigo-600 text-white shadow-md shadow-sky-500/30 border border-white/20",
        external: true,
    },
    {
        id: "upscaler",
        label: "Upscaler",
        href: "/upscaler",
        icon: ImageUp,
        color: "text-emerald-400",
        hoverGlow: "group-hover:text-emerald-300",
        activeGradient: "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 text-slate-950 font-extrabold shadow-md shadow-emerald-500/25 border border-emerald-300/40",
        external: true,
        comingSoon: true,
    },
    {
        id: "events",
        label: "Events",
        href: "/events",
        icon: CalendarDays,
        color: "text-amber-400",
        hoverGlow: "group-hover:text-amber-300",
        activeGradient: "bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 text-white shadow-md shadow-orange-500/30 border border-white/20",
        external: true,
        comingSoon: true,
    },
    {
        id: "prompts",
        label: "Prompts",
        href: "/prompts",
        icon: BookOpen,
        color: "text-teal-400",
        hoverGlow: "group-hover:text-teal-300",
        activeGradient: "bg-gradient-to-r from-emerald-500 via-teal-600 to-cyan-600 text-white shadow-md shadow-emerald-500/30 border border-white/20",
        external: true,
        comingSoon: true,
    },
    {
        id: "stock-tracker",
        label: "Stock Tracker",
        href: "/stock-tracker",
        icon: ChartLine,
        color: "text-cyan-400",
        hoverGlow: "group-hover:text-cyan-300",
        activeGradient: "bg-gradient-to-r from-cyan-500 via-teal-600 to-emerald-600 text-white shadow-md shadow-teal-500/30 border border-white/20",
        external: true,
        comingSoon: true,
    },
];
