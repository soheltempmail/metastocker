import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Key, Loader2, RefreshCw, Sparkles, ExternalLink } from "lucide-react";
import { ProviderKeysPanel } from "@/components/generator/ProviderKeysPanel";
import { ToastContainer } from "@/components/Toast";
import { ApiKeysSkeleton } from "@/components/ui/PageSkeletons";
import { getAuthToken, useSession } from "@/lib/auth/session";
import { useToast } from "@/lib/hooks/useToast";
import { settingsRepository } from "@/lib/storage";
import { PROVIDERS, resolveDefaultModel, DEFAULT_MODELS, PROVIDER_KEY_URLS } from "@/lib/constants";
import type { ApiKey, ProviderSettings } from "@/lib/types";

interface RemoteApiKey {
    id: string;
    provider: string;
    key: string;
    gmail?: string;
    created_at?: string;
    updated_at?: string;
}

interface SyncResponse {
    keys: RemoteApiKey[];
    uploaded: number;
    deleted?: number;
    pulled: number;
    updated: number;
    syncedAt: number;
}

function mergeRemoteKeys(
    current: ProviderSettings[],
    remoteKeys: RemoteApiKey[],
    authoritative = false
): ProviderSettings[] {
    const byProvider = new Map<string, RemoteApiKey[]>();
    for (const rk of remoteKeys) {
        const providerName = rk.provider?.trim();
        const keyValue = rk.key?.trim();
        if (!providerName || !keyValue) continue;
        const match = PROVIDERS.find((p) => p.name.toLowerCase() === providerName.toLowerCase())?.name ?? providerName;
        const list = byProvider.get(match) ?? [];
        if (!list.some((existing) => existing.key.trim() === keyValue)) {
            list.push({ ...rk, provider: match, key: keyValue });
        }
        byProvider.set(match, list);
    }

    return PROVIDERS.map((p) => {
        const existing = current.find((c) => c.name === p.name) ?? emptyProvider(p.name);
        const remote = byProvider.get(p.name) ?? [];
        if (remote.length === 0) {
            return authoritative ? { ...existing, keys: [] } : existing;
        }
        const mergedKeys: ApiKey[] = remote.map((rk) => ({
            id: rk.id || crypto.randomUUID(),
            key: rk.key,
            gmail: rk.gmail ?? "",
        }));
        const hadKeys = existing.keys.some((k) => k.key.trim());
        return {
            ...existing,
            keys: mergedKeys,
            enabled: hadKeys ? existing.enabled : true,
            defaultModel: resolveDefaultModel(p.name, existing.defaultModel),
        };
    });
}

function formatSyncTime(ts: number): string {
    const date = new Date(ts);
    return date.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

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
    const location = useLocation();
    const navigate = useNavigate();
    const returnTo =
        (location.state as { returnTo?: string } | null)?.returnTo || "/metadata";
    const session = useSession();
    const { toasts, addToast, removeToast } = useToast();

    const [providers, setProviders] = useState<ProviderSettings[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Active tab state
    const resolvedName = providerFromSlug(providerId);
    const [activeTab, setActiveTab] = useState<string>(resolvedName ?? PROVIDERS[0].name);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [saved, localState] = await Promise.all([
                settingsRepository.getAllProviders(),
                settingsRepository.getApiKeysState().catch(() => undefined),
            ]);
            const byName = new Map(saved.map((p) => [p.name, p]));
            const merged: ProviderSettings[] = PROVIDERS.map((p) => {
                const existing = byName.get(p.name);
                if (existing) {
                    return { ...existing, defaultModel: resolveDefaultModel(p.name, existing.defaultModel) };
                }
                return emptyProvider(p.name);
            });
            setProviders(merged);
            if (localState?.syncedAt) {
                setLastSyncedAt(localState.syncedAt);
            }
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
        navigate(`/metadata/api/${providerSlug(providerName)}`, {
            replace: true,
            state: { returnTo },
        });
    };

    const syncWithDatabase = useCallback(
        async (sourceProviders: ProviderSettings[], mode: "sync" | "replace" = "sync"): Promise<SyncResponse> => {
            const token = await getAuthToken();
            const headers: Record<string, string> = { "Content-Type": "application/json" };
            if (token) {
                headers.Authorization = `Bearer ${token}`;
            }

            const localKeys = sourceProviders.flatMap((p) =>
                p.keys
                    .filter((k) => k.key.trim())
                    .map((k) => ({
                        id: k.id,
                        provider: p.name,
                        key: k.key.trim(),
                        gmail: k.gmail?.trim() || undefined,
                    }))
            );

            const res = await fetch("/api/user/api-keys", {
                method: "PUT",
                headers,
                credentials: "same-origin",
                body: JSON.stringify({ mode, keys: localKeys }),
            });

            if (!res.ok) {
                let message = `Sync failed (${res.status})`;
                try {
                    const data = (await res.json()) as { error?: string };
                    if (data?.error) message = data.error;
                } catch {
                    // ignore non-JSON error body
                }
                throw new Error(message);
            }

            const data = (await res.json()) as SyncResponse;
            const merged = mergeRemoteKeys(sourceProviders, data.keys ?? [], mode === "replace");
            await Promise.all(merged.map((p) => settingsRepository.saveProvider(p)));
            await settingsRepository.markApiKeysSynced();
            setProviders(merged);
            setLastSyncedAt(data.syncedAt || Date.now());
            return data;
        },
        []
    );

    const handleSync = async () => {
        if (!session) {
            addToast("Please sign in to sync your API keys with the database", "warning");
            return;
        }
        setSyncing(true);
        setError(null);
        try {
            const result = await syncWithDatabase(providers);
            const parts: string[] = [];
            if (result.uploaded > 0) {
                parts.push(`uploaded ${result.uploaded} new`);
            }
            if (result.pulled > 0) {
                parts.push(`synced ${result.pulled} from database`);
            }
            if (result.updated > 0) {
                parts.push(`updated ${result.updated}`);
            }
            const message =
                parts.length > 0
                    ? `API keys synced (${parts.join(", ")})`
                    : `API keys already up to date (${result.keys.length} total)`;
            addToast(message, "success");
        } catch (e) {
            const message = e instanceof Error ? e.message : "Failed to sync API keys";
            setError(message);
            addToast(message, "error");
        } finally {
            setSyncing(false);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        setError(null);
        try {
            await Promise.all(providers.map((p) => settingsRepository.saveProvider(p)));
            if (session) {
                try {
                    const result = await syncWithDatabase(providers, "replace");
                    const deleted = result.deleted ?? 0;
                    const parts: string[] = [];
                    if (deleted > 0) {
                        parts.push(`removed ${deleted} old`);
                    }
                    if (result.uploaded > 0) {
                        parts.push(`uploaded ${result.uploaded} new`);
                    }
                    if (result.updated > 0) {
                        parts.push(`updated ${result.updated}`);
                    }
                    const message =
                        parts.length > 0
                            ? `Saved changes (${parts.join(", ")})`
                            : "API keys saved to database";
                    addToast(message, "success");
                    return;
                } catch (e) {
                    const message = e instanceof Error ? e.message : "Failed to save API keys to database";
                    setError(message);
                    addToast(`Saved locally, but database update failed: ${message}`, "error");
                    return;
                }
            }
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
        return <ApiKeysSkeleton />;
    }

    return (
        <div className="mx-auto w-full max-w-4xl p-3 sm:p-5">
            <ToastContainer toasts={toasts} onRemove={removeToast} />

            {/* Navigation back and stats */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <Link
                    to={returnTo}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-400 transition-colors hover:bg-white/[0.05] hover:text-white"
                >
                    <ArrowLeft className="h-3.5 w-3.5 text-emerald-400" />
                    Back to Metadata
                </Link>
                <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-400">
                    {lastSyncedAt && (
                        <span className="hidden sm:inline text-slate-500">
                            Synced {formatSyncTime(lastSyncedAt)}
                        </span>
                    )}
                    <span>
                        <span className="text-emerald-400 font-bold">{totalKeys}</span> key{totalKeys === 1 ? "" : "s"} configured across all providers
                    </span>
                </div>
            </div>

            {/* Header */}
            <header className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#0c0c0e]/95 p-4 shadow-2xl shadow-black/40 backdrop-blur-xl">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-400 via-teal-400 to-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/25">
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
                    <button
                        type="button"
                        onClick={() => void handleSync()}
                        disabled={syncing || saving}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.1] px-3 py-1.5 text-xs font-bold text-slate-200 hover:text-white transition-all shadow-sm disabled:opacity-60 cursor-pointer"
                        title="Sync old keys from database and upload any new local keys"
                    >
                        <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${syncing ? "animate-spin" : ""}`} />
                        <span>{syncing ? "Syncing..." : "Sync Keys"}</span>
                    </button>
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
                                        title="Enabled"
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
                                disabled={saving || syncing}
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
