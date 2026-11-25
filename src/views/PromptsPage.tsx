import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    ArrowRight,
    Box,
    CalendarDays,
    Camera,
    Check,
    Copy,
    Layers,
    PenTool,
    Search,
    Sparkles,
    X,
} from "lucide-react";
import { ToastContainer } from "@/components/Toast";
import { useToast } from "@/lib/hooks/useToast";
import {
    PROMPT_CATEGORIES,
    STOCK_PROMPTS,
    type PromptCategoryId,
    type StockPrompt,
} from "@/data/prompts";

const CATEGORY_ICONS: Record<PromptCategoryId, typeof Camera> = {
    commercial: Camera,
    "flat-vector": PenTool,
    "3d-renders": Box,
    backgrounds: Layers,
    seasonal: CalendarDays,
};

const CATEGORY_ACCENTS: Record<PromptCategoryId, string> = {
    commercial: "from-indigo-500/20 to-cyan-500/10 text-indigo-300 border-indigo-400/20",
    "flat-vector": "from-fuchsia-500/20 to-violet-500/10 text-fuchsia-300 border-fuchsia-400/20",
    "3d-renders": "from-amber-500/20 to-orange-500/10 text-amber-300 border-amber-400/20",
    backgrounds: "from-teal-500/20 to-emerald-500/10 text-teal-300 border-teal-400/20",
    seasonal: "from-rose-500/20 to-pink-500/10 text-rose-300 border-rose-400/20",
};

export default function PromptsPage() {
    const navigate = useNavigate();
    const { toasts, addToast, removeToast } = useToast();

    const [activeCategory, setActiveCategory] = useState<PromptCategoryId>("commercial");
    const [activeTopic, setActiveTopic] = useState<string>("All");
    const [searchQuery, setSearchQuery] = useState("");
    const [copiedId, setCopiedId] = useState<string | null>(null);

    useEffect(() => {
        if (!copiedId) return;
        const timer = setTimeout(() => setCopiedId(null), 1800);
        return () => clearTimeout(timer);
    }, [copiedId]);

    const category = PROMPT_CATEGORIES.find((item) => item.id === activeCategory)!;

    const topics = useMemo(() => {
        const set = new Set<string>();
        STOCK_PROMPTS.filter((prompt) => prompt.category === activeCategory).forEach((prompt) =>
            prompt.topics.forEach((topic) => set.add(topic))
        );
        return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
    }, [activeCategory]);

    const visiblePrompts = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        return STOCK_PROMPTS.filter((prompt) => {
            if (prompt.category !== activeCategory) return false;
            if (activeTopic !== "All" && !prompt.topics.includes(activeTopic)) return false;
            if (!query) return true;

            const haystack = [
                prompt.title,
                prompt.summary,
                prompt.prompt,
                ...prompt.topics,
                category.label,
            ]
                .join(" ")
                .toLowerCase();
            return haystack.includes(query);
        });
    }, [activeCategory, activeTopic, category.label, searchQuery]);

    const handleCategoryChange = (id: PromptCategoryId) => {
        setActiveCategory(id);
        setActiveTopic("All");
    };

    const handleCopy = async (prompt: StockPrompt) => {
        try {
            await navigator.clipboard.writeText(prompt.prompt);
            setCopiedId(prompt.id);
            addToast("Prompt copied to clipboard", "success");
        } catch {
            addToast("Could not copy prompt – check clipboard permissions", "error");
        }
    };

    const handleOpenInGenerator = (prompt: StockPrompt) => {
        const params = new URLSearchParams({
            prompt: prompt.prompt,
            promptTitle: prompt.title,
        });
        navigate(`/generator?${params.toString()}`);
    };

    const clearFilters = () => {
        setSearchQuery("");
        setActiveTopic("All");
    };

    const CategoryIcon = CATEGORY_ICONS[activeCategory];

    return (
        <div className="relative flex min-h-0 flex-1 w-full max-w-7xl mx-auto flex-col gap-5 p-4 md:p-6">
            <ToastContainer toasts={toasts} onRemove={removeToast} />

            {/* Ambient glow */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-64 overflow-hidden">
                <div className="absolute -top-24 left-1/3 h-64 w-96 rounded-full bg-indigo-500/10 blur-3xl" />
                <div className="absolute -top-32 right-1/4 h-64 w-80 rounded-full bg-fuchsia-500/10 blur-3xl" />
            </div>

            <header className="relative flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
                        <Sparkles className="h-6 w-6 text-emerald-400" />
                        Stock Photography AI Prompts
                    </h1>
                    <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-400">
                        Ready-to-use, commercially focused briefs for stock agencies. Copy a prompt
                        or send it straight into the Generator as context for your metadata.
                    </p>
                </div>
                <div className="flex gap-2">
                    <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-center backdrop-blur-sm">
                        <p className="text-lg font-bold text-white">{STOCK_PROMPTS.length}</p>
                        <p className="text-[10px] uppercase tracking-wide text-slate-400">Prompts</p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-center backdrop-blur-sm">
                        <p className="text-lg font-bold text-white">{PROMPT_CATEGORIES.length}</p>
                        <p className="text-[10px] uppercase tracking-wide text-slate-400">Categories</p>
                    </div>
                </div>
            </header>

            {/* Category tabs */}
            <div className="panel-scrollbar relative flex gap-2 overflow-x-auto pb-1">
                {PROMPT_CATEGORIES.map((item) => {
                    const Icon = CATEGORY_ICONS[item.id];
                    const count = STOCK_PROMPTS.filter((prompt) => prompt.category === item.id).length;
                    const isActive = activeCategory === item.id;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => handleCategoryChange(item.id)}
                            className={`flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                                isActive
                                    ? "border-indigo-400/40 bg-indigo-500/15 text-white shadow-lg shadow-indigo-950/30"
                                    : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.07]"
                            }`}
                        >
                            <Icon size={15} className={isActive ? "text-indigo-300" : "text-slate-400"} />
                            <span className="text-xs font-semibold">{item.label}</span>
                            <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                    isActive ? "bg-indigo-400/20 text-indigo-200" : "bg-white/5 text-slate-400"
                                }`}
                            >
                                {count}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Active category summary + search */}
            <div className="relative flex flex-wrap items-center gap-3">
                <div className={`flex min-w-0 items-center gap-2 rounded-xl border bg-gradient-to-r px-3 py-2 ${CATEGORY_ACCENTS[activeCategory]}`}>
                    <CategoryIcon size={16} />
                    <div className="min-w-0">
                        <p className="text-xs font-semibold">{category.label}</p>
                        <p className="truncate text-[10px] opacity-70">{category.description}</p>
                    </div>
                </div>

                <div className="relative min-w-[200px] flex-1">
                    <Search
                        size={15}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                    />
                    <input
                        type="search"
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.target.value)}
                        placeholder="Search prompts, topics, or keywords…"
                        className="h-10 w-full rounded-xl border border-white/10 bg-gray-900/60 pl-9 pr-9 text-sm text-slate-100 outline-none backdrop-blur-sm transition-colors placeholder:text-slate-500 focus:border-indigo-400/50 focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery("")}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                            title="Clear search"
                        >
                            <X size={13} />
                        </button>
                    )}
                </div>
            </div>

            {/* Topic filter pills */}
            <div className="panel-scrollbar relative flex items-center gap-2 overflow-x-auto pb-1">
                {topics.map((topic) => {
                    const isActive = activeTopic === topic;
                    return (
                        <button
                            key={topic}
                            type="button"
                            onClick={() => setActiveTopic(topic)}
                            className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-medium transition-all ${
                                isActive
                                    ? "border-indigo-400/40 bg-indigo-500/20 text-indigo-200"
                                    : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-200"
                            }`}
                        >
                            {topic}
                        </button>
                    );
                })}
                <span className="ml-auto shrink-0 text-[11px] text-slate-500">
                    {visiblePrompts.length} {visiblePrompts.length === 1 ? "result" : "results"}
                </span>
            </div>

            {/* Prompt grid */}
            {visiblePrompts.length === 0 ? (
                <div className="relative flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-10 text-center">
                    <Search size={28} className="mb-3 text-slate-600" />
                    <h2 className="text-sm font-semibold text-slate-200">No prompts match your filters</h2>
                    <p className="mt-1 text-xs text-slate-500">Try another search term or topic.</p>
                    <button
                        type="button"
                        onClick={clearFilters}
                        className="mt-4 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                    >
                        Clear filters
                    </button>
                </div>
            ) : (
                <div className="relative grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {visiblePrompts.map((prompt) => {
                        const isCopied = copiedId === prompt.id;
                        return (
                            <article
                                key={prompt.id}
                                className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-gray-900/60 shadow-lg backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:border-indigo-400/30 hover:shadow-xl"
                            >
                                <div className="flex flex-1 flex-col p-4">
                                    <div className="mb-3 flex items-start justify-between gap-2">
                                        <div className="flex flex-wrap gap-1.5">
                                            {prompt.topics.map((topic) => (
                                                <span
                                                    key={topic}
                                                    className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-slate-300"
                                                >
                                                    {topic}
                                                </span>
                                            ))}
                                        </div>
                                        <Sparkles size={14} className="shrink-0 text-indigo-400/70" />
                                    </div>

                                    <h2 className="text-sm font-bold leading-snug text-white">{prompt.title}</h2>
                                    <p className="mt-1 text-xs leading-relaxed text-slate-400">{prompt.summary}</p>

                                    <div className="mt-3 flex-1 rounded-xl border border-white/10 bg-black/20 p-3">
                                        <p className="line-clamp-4 text-[11px] leading-relaxed text-slate-300">
                                            {prompt.prompt}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 border-t border-white/10 bg-white/[0.02] p-2.5">
                                    <button
                                        type="button"
                                        onClick={() => void handleCopy(prompt)}
                                        className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                                            isCopied
                                                ? "bg-emerald-500/20 text-emerald-300"
                                                : "bg-indigo-600 text-white hover:bg-indigo-500"
                                        }`}
                                    >
                                        {isCopied ? <Check size={14} /> : <Copy size={14} />}
                                        {isCopied ? "Copied!" : "Copy Prompt"}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleOpenInGenerator(prompt)}
                                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-200 transition-all hover:border-indigo-400/40 hover:bg-indigo-500/10 hover:text-white"
                                    >
                                        Open in Generator <ArrowRight size={14} />
                                    </button>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
