import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Key, Loader2, Sparkles, ExternalLink } from "lucide-react";
import { ProviderKeysPanel } from "@/components/generator/ProviderKeysPanel";
import { ToastContainer } from "@/components/Toast";
import { useToast } from "@/lib/hooks/useToast";
import { settingsRepository } from "@/lib/storage";
import { PROVIDERS, resolveDefaultModel, DEFAULT_MODELS, PROVIDER_KEY_URLS } from "@/lib/constants";
import type { ProviderSettings } from "@/lib/types";

export function providerSlug(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function providerFromSlug(slug: string | undefined): string | undefined {
    if (!slug) return undefined;
    return PROVIDERS.find((p) => providerSlug(p.name) === slug)?.name;
}

function emptyProvider(name: string): ProviderSettings {
    return {
        name,
        enabled: false,
        keys: [],
        defaultModel: DEFAULT_MODELS[name],
    };
}

export default function ApiKeysPage() {
    const { providerId } = useParams();
    const navigate = useNavigate();
    const { toasts, addToast, removeToast } = useToast();

    const [providers, setProviders] = useState<ProviderSettings[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Active tab state
    const resolvedName = providerFromSlug(providerId);
    const [activeTab, setActiveTab] = useState<string>(resolvedName ?? PROVIDERS[0].name);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const saved = await settingsRepository.getAllProviders();
            const byName = new Map(saved.map((p) => [p.name, p]));
            const merged: ProviderSettings[] = PROVIDERS.map((p) => {
                const existing = byName.get(p.name);
                if (existing) {
                    return { ...existing, defaultModel: resolveDefaultModel(p.name, existing.defaultModel) };
                }
                return emptyProvider(p.name);
            });
            setProviders(merged);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Failed to load provider settings");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    // Keep activeTab in sync with URL if param changes
    useEffect(() => {
        if (resolvedName) {
            setActiveTab(resolvedName);
        }
    }, [resolvedName]);

    const totalKeys = useMemo(
        () => providers.reduce((sum, p) => sum + p.keys.filter((k) => k.key.trim()).length, 0),
        [providers]
    );

    const activeProvider = useMemo(() => {
        return providers.find((p) => p.name === activeTab) ?? providers[0];
    }, [providers, activeTab]);

    const updateActive = (patch: Partial<ProviderSettings>) => {
        setProviders((prev) => prev.map((p) => (p.name === activeProvider?.name ? { ...p, ...patch } : p)));
    };

    const handleSelectTab = (providerName: string) => {
        setActiveTab(providerName);
        navigate(`/generator/api/${providerSlug(providerName)}`, { replace: true });
    };

    const handleSave = async () => {
        setSaving(true);
        setError(null);
        try {
            await Promise.all(providers.map((p) => settingsRepository.saveProvider(p)));
            try {
                await settingsRepository.markApiKeysSynced();
            } catch {
                // best effort
            }
            addToast(`API keys saved successfully`, "success");
        } catch (e) {
            const message = e instanceof Error ? e.message : "Failed to save provider settings";
            setError(message);
            addToast(message, "error");
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex h-full items-center justify-center p-6">
                <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
            </div>
        );
    }

    return (
        <div className="mx-auto w-full max-w-4xl p-3 sm:p-5">
            <ToastContainer toasts={toasts} onRemove={removeToast} />

            {/* Navigation back and stats */}
            <div className="mb-3 flex items-center justify-between gap-3">
                <Link
                    to="/generator"
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-400 transition-colors hover:bg-white/[0.05] hover:text-white"
                >
                    <ArrowLeft className="h-3.5 w-3.5 text-emerald-400" />
                    Back to Generator
                </Link>
                <span className="text-[11px] font-semibold text-slate-400">
                    <span className="text-emerald-400 font-bold">{totalKeys}</span> key{totalKeys === 1 ? "" : "s"} configured across all providers
                </span>
            </div>

            {/* Header */}
            <header className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#0c0c0e]/95 p-4 shadow-2xl shadow-black/40 backdrop-blur-xl">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-400 via-teal-400 to-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/25">
                        <Key className="h-5 w-5 text-slate-950" />
                    </div>
                    <div>
                        <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                            AI Provider Keys &amp; Rotation
                        </h1>
                        <p className="text-xs text-slate-400">
                            Configure API keys and model options for each provider
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {activeProvider && PROVIDER_KEY_URLS[activeProvider.name] && (
                        <a
                            href={PROVIDER_KEY_URLS[activeProvider.name]}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:text-emerald-200 transition-all shadow-sm"
                            title={`Get ${activeProvider.name} API Key (opens in new tab)`}
                        >
                            <span>Get {activeProvider.name} Key</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                    )}
                </div>
            </header>

            {error && (
                <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                </div>
            )}

            {/* Card Container with Tabs on Top */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0e]/90 shadow-2xl shadow-black/40 backdrop-blur-xl overflow-hidden">
                {/* Horizontal Provider Tabs */}
                <div className="flex items-center gap-1 overflow-x-auto border-b border-white/[0.08] bg-white/[0.02] p-1.5 sm:p-2 scrollbar-none">
                    {providers.map((p) => {
                        const isActive = activeProvider?.name === p.name;
                        const keyCount = p.keys.filter((k) => k.key.trim()).length;
                        return (
                            <button
                                key={p.name}
                                type="button"
                                onClick={() => handleSelectTab(p.name)}
                                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                                    isActive
                                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-sm"
                                        : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.05] border border-transparent"
                                }`}
                            >
                                <span className="flex items-center gap-1.5">
                                    <Sparkles className={`w-3.5 h-3.5 ${isActive ? "text-emerald-400" : "text-slate-500"}`} />
                                    <span>{p.name}</span>
                                </span>
                                {p.enabled && (
                                    <span
                                        title="Enabled in rotation"
                                        className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/50"
                                    />
                                )}
                                <span
                                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold leading-tight ${
                                        isActive
                                            ? "bg-emerald-500/30 text-emerald-200"
                                            : "bg-white/[0.06] text-slate-400"
                                    }`}
                                >
                                    {keyCount}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {/* Tab Content: Active Provider Configuration */}
                {activeProvider && (
                    <div className="p-4 sm:p-5">
                        <ProviderKeysPanel provider={activeProvider} onChange={updateActive} />

                        {/* Save & Reset Actions */}
                        <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-white/[0.08] pt-4">
                            <button
                                type="button"
                                onClick={() => void load()}
                                className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.08] hover:text-white transition-all cursor-pointer"
                            >
                                Reset
                            </button>
                            <button
                                type="button"
                                onClick={() => void handleSave()}
                                disabled={saving}
                                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 px-5 py-2 text-xs font-extrabold text-slate-950 shadow-md shadow-emerald-500/25 border border-emerald-300/40 disabled:opacity-60 transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
                            >
                                {saving && <Loader2 className="h-4 w-4 animate-spin text-slate-950" />}
                                Save Changes
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
