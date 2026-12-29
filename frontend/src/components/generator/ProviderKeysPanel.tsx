import { useCallback, useEffect, useMemo, useState } from "react";
import { Key, Plus, Trash2, Eye, EyeOff, Check, AlertCircle, Loader2, ExternalLink, RefreshCw } from "lucide-react";
import { Toggle } from "@/components/ui/Toggle";
import { Input } from "@/components/ui/Input";
import { PROVIDER_MODELS, PROVIDER_KEY_URLS } from "@/lib/constants";
import type { ProviderSettings, ApiKey } from "@/lib/types";
import { fetchGeminiModels, testApiKey, type DiscoveredGeminiModel } from "@/lib/generator/keyRotation";

export const MAX_KEYS_PER_PROVIDER = 10;

type TestStatus = "idle" | "testing" | "success" | "error";

function newKey(): ApiKey {
    return { id: crypto.randomUUID(), key: "", gmail: "" };
}

interface ProviderKeysPanelProps {
    provider: ProviderSettings;
    onChange: (patch: Partial<ProviderSettings>) => void;
}

export function ProviderKeysPanel({ provider, onChange }: ProviderKeysPanelProps) {
    const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
    const [testStatus, setTestStatus] = useState<Record<string, TestStatus>>({});
    const [testMessage, setTestMessage] = useState<Record<string, string>>({});
    const [liveGeminiModels, setLiveGeminiModels] = useState<DiscoveredGeminiModel[] | null>(null);
    const [loadingModels, setLoadingModels] = useState(false);
    const [modelsFetchError, setModelsFetchError] = useState<string | null>(null);
    const [loadedModelsKey, setLoadedModelsKey] = useState<string>("");

    const firstGeminiKey = useMemo(
        () =>
            provider.name === "Gemini"
                ? provider.keys.find((k) => k.key.trim().length > 10)?.key.trim() ?? ""
                : "",
        [provider.name, provider.keys]
    );

    const loadLiveGeminiModels = useCallback(async (apiKey: string, force = false) => {
        const trimmed = apiKey.trim();
        if (!trimmed) return;
        setLoadingModels(true);
        setModelsFetchError(null);
        setLoadedModelsKey(trimmed);
        try {
            const models = await fetchGeminiModels(trimmed, force);
            if (models.length > 0) {
                setLiveGeminiModels(models);
            } else {
                setLiveGeminiModels(null);
                setModelsFetchError("No vision-capable Gemini models were returned for this key.");
            }
        } catch (err) {
            setLiveGeminiModels(null);
            setModelsFetchError(
                err instanceof Error ? err.message : "Could not fetch live Gemini models"
            );
        } finally {
            setLoadingModels(false);
        }
    }, []);

    useEffect(() => {
        if (provider.name !== "Gemini") {
            setLiveGeminiModels(null);
            setModelsFetchError(null);
            setLoadedModelsKey("");
            return;
        }
        if (!firstGeminiKey) {
            setLiveGeminiModels(null);
            setModelsFetchError(null);
            setLoadedModelsKey("");
            return;
        }
        if (firstGeminiKey !== loadedModelsKey) {
            void loadLiveGeminiModels(firstGeminiKey);
        }
    }, [provider.name, firstGeminiKey, loadedModelsKey, loadLiveGeminiModels]);

    const modelOptions = useMemo(() => {
        if (provider.name === "Gemini" && liveGeminiModels && liveGeminiModels.length > 0) {
            const autoOption = {
                value: "auto",
                label: "Auto (Rotate Live Models Automatically ⚡)",
                isFree: true,
                isRecommended: true,
            };
            const list = [
                autoOption,
                ...liveGeminiModels.map((m, idx) => ({
                    value: m.value,
                    label: `${idx + 1}. ${m.label}${m.isFree === false ? " ($ Paid 💵)" : ""}`,
                    isFree: m.isFree,
                })),
            ];
            // Keep currently selected model visible if it isn't in the live response
            if (
                provider.defaultModel &&
                provider.defaultModel !== "auto" &&
                !list.some((o) => o.value === provider.defaultModel)
            ) {
                list.push({
                    value: provider.defaultModel,
                    label: `${provider.defaultModel} (saved)`,
                    isFree: true,
                });
            }
            return list;
        }
        return PROVIDER_MODELS[provider.name] ?? [];
    }, [provider.name, provider.defaultModel, liveGeminiModels]);

    const handleToggleVisible = (keyId: string) => {
        setVisibleKeys((prev) => ({ ...prev, [keyId]: !prev[keyId] }));
    };

    const handleAddKeys = (count: number) => {
        const remaining = MAX_KEYS_PER_PROVIDER - provider.keys.length;
        const toAdd = Math.max(0, Math.min(count, remaining));
        const added = Array.from({ length: toAdd }, () => newKey());
        onChange({ keys: [...provider.keys, ...added] });
    };

    const handleRemoveKey = (keyId: string) => {
        onChange({ keys: provider.keys.filter((k) => k.id !== keyId) });
        setTestStatus((prev) => {
            const next = { ...prev };
            delete next[keyId];
            return next;
        });
        setTestMessage((prev) => {
            const next = { ...prev };
            delete next[keyId];
            return next;
        });
    };

    const handleKeyChange = (keyId: string, patch: Partial<ApiKey>) => {
        const existing = provider.keys.find((k) => k.id === keyId);
        const addedNewKeyValue =
            patch.key !== undefined &&
            patch.key.trim().length > 0 &&
            !(existing?.key.trim());

        onChange({
            keys: provider.keys.map((k) => (k.id === keyId ? { ...k, ...patch } : k)),
            ...(addedNewKeyValue && !provider.enabled ? { enabled: true } : {}),
        });
    };

    const handleTestKey = async (keyId: string) => {
        const keyObj = provider.keys.find((k) => k.id === keyId);
        if (!keyObj || !keyObj.key.trim()) {
            setTestStatus((prev) => ({ ...prev, [keyId]: "error" }));
            setTestMessage((prev) => ({ ...prev, [keyId]: "API key cannot be empty" }));
            return;
        }
        setTestStatus((prev) => ({ ...prev, [keyId]: "testing" }));
        setTestMessage((prev) => {
            const next = { ...prev };
            delete next[keyId];
            return next;
        });
        try {
            const res = await testApiKey(provider.name, keyObj.key, provider.defaultModel);
            setTestStatus((prev) => ({ ...prev, [keyId]: res.ok ? "success" : "error" }));
            setTestMessage((prev) => ({ ...prev, [keyId]: res.message }));
            if (res.ok && provider.name === "Gemini") {
                void loadLiveGeminiModels(keyObj.key, true);
            }
        } catch (err) {
            setTestStatus((prev) => ({ ...prev, [keyId]: "error" }));
            setTestMessage((prev) => ({
                ...prev,
                [keyId]: err instanceof Error ? err.message : "Key failed validation",
            }));
        }
    };

    const keyUrl = PROVIDER_KEY_URLS[provider.name];

    return (
        <div className="space-y-4">
            {/* Provider header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <div className="flex items-center gap-2.5">
                    <div>
                        <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-white">{provider.name}</h3>
                            {keyUrl && (
                                <a
                                    href={keyUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200 hover:border-emerald-400/50 transition-all shadow-xs"
                                    title={`Get your ${provider.name} API key (opens in new tab)`}
                                >
                                    <span>Get Key</span>
                                    <ExternalLink className="h-3 w-3" />
                                </a>
                            )}
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                            {provider.keys.length} key{provider.keys.length === 1 ? "" : "s"} configured
                        </p>
                    </div>
                </div>
                <Toggle
                    checked={provider.enabled}
                    onChange={(checked) => onChange({ enabled: checked })}
                    label={provider.enabled ? "Provider Enabled" : "Provider Disabled"}
                    labelClassName="text-xs font-semibold text-slate-200 cursor-pointer"
                />
            </div>

            {/* Model selector */}
            <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-slate-300">
                        Model
                        {provider.name === "Gemini" && liveGeminiModels && liveGeminiModels.length > 0 && (
                            <span className="ml-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                                {liveGeminiModels.length} live
                            </span>
                        )}
                    </label>
                    {provider.name === "Gemini" && firstGeminiKey && (
                        <button
                            type="button"
                            onClick={() => void loadLiveGeminiModels(firstGeminiKey, true)}
                            disabled={loadingModels}
                            className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] font-semibold text-slate-300 hover:bg-white/[0.08] hover:text-white disabled:opacity-50"
                            title="Fetch latest available models from your Gemini API key"
                        >
                            <RefreshCw className={`h-3 w-3 ${loadingModels ? "animate-spin text-emerald-400" : ""}`} />
                            {loadingModels ? "Loading…" : "Refresh models"}
                        </button>
                    )}
                </div>
                <select
                    value={provider.defaultModel ?? (provider.name === "Gemini" ? "auto" : "")}
                    onChange={(e) => onChange({ defaultModel: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-gray-800 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                    {modelOptions.map((m) => (
                        <option key={m.value} value={m.value}>
                            {m.label}
                        </option>
                    ))}
                </select>
                {provider.name === "Gemini" && modelsFetchError && (
                    <p className="mt-1 text-[11px] text-amber-400">
                        Live model fetch failed ({modelsFetchError}) — showing fallback list.
                    </p>
                )}
            </div>

            {/* Keys */}
            <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-300">
                        API Keys ({provider.keys.length}/{MAX_KEYS_PER_PROVIDER})
                    </label>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => handleAddKeys(1)}
                            disabled={provider.keys.length >= MAX_KEYS_PER_PROVIDER}
                            className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 px-2.5 py-1 text-xs font-bold text-slate-950 shadow-sm shadow-emerald-500/25 border border-emerald-300/40 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Add Key
                        </button>
                        {[2, 5, 10].map((n) => (
                            <button
                                key={n}
                                type="button"
                                onClick={() => handleAddKeys(n)}
                                disabled={provider.keys.length >= MAX_KEYS_PER_PROVIDER}
                                className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-xs font-semibold text-slate-200 hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                +{n}
                            </button>
                        ))}
                    </div>
                </div>

                {provider.keys.length === 0 && (
                    <div className="rounded-lg border border-dashed border-white/[0.08] bg-white/[0.02] px-3 py-7 text-center text-xs text-slate-400 flex flex-col items-center justify-center gap-2.5">
                        <p>No keys yet. Add one to start rotating.</p>
                        {keyUrl && (
                            <a
                                href={keyUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:text-emerald-200 hover:border-emerald-400/50 transition-all shadow-xs"
                            >
                                <span>Get {provider.name} API Key</span>
                                <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                        )}
                    </div>
                )}

                <div className="space-y-2">
                    {provider.keys.map((key, index) => {
                        const visible = !!visibleKeys[key.id];
                        const status = testStatus[key.id] ?? "idle";
                        return (
                            <div key={key.id} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                                <div className="mb-2">
                                    <span className="text-xs font-semibold text-slate-300">Key {index + 1}</span>
                                </div>

                                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                    <div className="relative flex-1 min-w-0">
                                        <Input
                                            type={visible ? "text" : "password"}
                                            value={key.key}
                                            onChange={(e) => handleKeyChange(key.id, { key: e.target.value })}
                                            placeholder="Paste API key"
                                            className="pr-10 focus:border-emerald-500 focus:ring-emerald-500"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => handleToggleVisible(key.id)}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                                            aria-label={visible ? "Hide key" : "Show key"}
                                        >
                                            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                        </button>
                                    </div>

                                    <div className="sm:w-52 shrink-0">
                                        <Input
                                            type="text"
                                            value={key.gmail ?? ""}
                                            onChange={(e) => handleKeyChange(key.id, { gmail: e.target.value })}
                                            placeholder='Account tag (e.g. "Main")'
                                            className="focus:border-emerald-500 focus:ring-emerald-500"
                                        />
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveKey(key.id)}
                                            className="rounded-lg border border-white/[0.08] bg-white/[0.04] p-2 text-slate-400 hover:bg-rose-500/20 hover:border-rose-500/30 hover:text-rose-300 transition-colors cursor-pointer"
                                            aria-label="Remove key"
                                            title="Remove key"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleTestKey(key.id)}
                                            disabled={status === "testing"}
                                            className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.08] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                                        >
                                            {status === "testing" ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                                            ) : status === "success" ? (
                                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                                            ) : status === "error" ? (
                                                <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
                                            ) : (
                                                <Key className="h-3.5 w-3.5" />
                                            )}
                                            {status === "testing"
                                                ? "Testing…"
                                                : status === "success"
                                                  ? "Valid"
                                                  : status === "error"
                                                    ? "Invalid"
                                                    : "Test Key"}
                                        </button>
                                    </div>
                                </div>

                                {(status === "success" || status === "error") && (
                                    <p className={`mt-1.5 text-xs break-words ${status === "success" ? "text-emerald-400" : "text-rose-400"}`}>
                                        {testMessage[key.id] || (status === "success" ? "Key looks valid" : "Key failed validation")}
                                    </p>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
