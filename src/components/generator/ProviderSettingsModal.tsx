import { useCallback, useEffect, useState } from "react";
import {
    Key,
    Plus,
    Trash2,
    Eye,
    EyeOff,
    Check,
    AlertCircle,
    Sparkles,
    X,
    Loader2,
    ExternalLink,
} from "lucide-react";
import { Toggle } from "@/components/ui/Toggle";
import { Input } from "@/components/ui/Input";
import { settingsRepository } from "@/lib/storage";
import { PROVIDERS, PROVIDER_MODELS, DEFAULT_MODELS, resolveDefaultModel, PROVIDER_KEY_URLS } from "@/lib/constants";
import type { ProviderSettings, ApiKey } from "@/lib/types";
import { testApiKey } from "@/lib/generator/keyRotation";

interface ProviderSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const MAX_KEYS_PER_PROVIDER = 10;

type TestStatus = "idle" | "testing" | "success" | "error";

function newKey(): ApiKey {
    return { id: crypto.randomUUID(), key: "", gmail: "" };
}

export function ProviderSettingsModal({ isOpen, onClose }: ProviderSettingsModalProps) {
    const [providers, setProviders] = useState<ProviderSettings[]>([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [activeProvider, setActiveProvider] = useState<string>(PROVIDERS[0].name);
    const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
    const [testStatus, setTestStatus] = useState<Record<string, TestStatus>>({});

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const saved = await settingsRepository.getAllProviders();
            const byName = new Map(saved.map((p) => [p.name, p]));
            const merged: ProviderSettings[] = PROVIDERS.map((p) => {
                const existing = byName.get(p.name);
                if (existing) {
                    return {
                        ...existing,
                        defaultModel: resolveDefaultModel(p.name, existing.defaultModel),
                    };
                }
                return {
                    name: p.name,
                    enabled: false,
                    keys: [],
                    defaultModel: DEFAULT_MODELS[p.name],
                };
            });
            setProviders(merged);
            setActiveProvider(merged[0]?.name ?? PROVIDERS[0].name);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Failed to load provider settings");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (isOpen) {
            void load();
        }
    }, [isOpen, load]);

    const updateProvider = useCallback(
        (name: string, updater: (p: ProviderSettings) => ProviderSettings) => {
            setProviders((prev) => prev.map((p) => (p.name === name ? updater(p) : p)));
        },
        []
    );

    const handleToggleVisible = (keyId: string) => {
        setVisibleKeys((prev) => ({ ...prev, [keyId]: !prev[keyId] }));
    };

    const handleAddKeys = (providerName: string, count: number) => {
        updateProvider(providerName, (p) => {
            const remaining = MAX_KEYS_PER_PROVIDER - p.keys.length;
            const toAdd = Math.max(0, Math.min(count, remaining));
            const newKeys = Array.from({ length: toAdd }, () => newKey());
            return { ...p, keys: [...p.keys, ...newKeys] };
        });
    };

    const handleRemoveKey = (providerName: string, keyId: string) => {
        updateProvider(providerName, (p) => ({
            ...p,
            keys: p.keys.filter((k) => k.id !== keyId),
        }));
        setTestStatus((prev) => {
            const next = { ...prev };
            delete next[keyId];
            return next;
        });
    };

    const handleKeyChange = (providerName: string, keyId: string, patch: Partial<ApiKey>) => {
        updateProvider(providerName, (p) => ({
            ...p,
            keys: p.keys.map((k) => (k.id === keyId ? { ...k, ...patch } : k)),
        }));
    };

    const handleToggleProvider = (providerName: string, enabled: boolean) => {
        updateProvider(providerName, (p) => ({ ...p, enabled }));
    };

    const handleModelChange = (providerName: string, model: string) => {
        updateProvider(providerName, (p) => ({ ...p, defaultModel: model }));
    };

    const handleTestKey = async (providerName: string, keyId: string) => {
        const provider = providers.find((p) => p.name === providerName);
        const keyObj = provider?.keys.find((k) => k.id === keyId);
        if (!keyObj || !keyObj.key.trim()) {
            setTestStatus((prev) => ({ ...prev, [keyId]: "error" }));
            return;
        }
        setTestStatus((prev) => ({ ...prev, [keyId]: "testing" }));
        try {
            const res = await testApiKey(providerName, keyObj.key, provider?.defaultModel);
            setTestStatus((prev) => ({ ...prev, [keyId]: res.ok ? "success" : "error" }));
        } catch {
            setTestStatus((prev) => ({ ...prev, [keyId]: "error" }));
        }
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
            onClose();
        } catch (e) {
            setError(e instanceof Error ? e.message : "Failed to save provider settings");
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    const active = providers.find((p) => p.name === activeProvider) ?? providers[0];

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={onClose}
        >
            <div
                className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-gray-900/90 backdrop-blur-xl dark:bg-gray-900 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                    <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 via-teal-400 to-emerald-500 shadow-sm text-slate-950 font-bold">
                            <Sparkles className="h-4 w-4 text-slate-950" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-white">AI Provider Keys &amp; Rotation</h2>
                            <p className="text-xs text-gray-400">Manage keys, models and rotation per provider</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
                        aria-label="Close"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {loading ? (
                    <div className="flex flex-1 items-center justify-center py-16">
                        <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                    </div>
                ) : (
                    <>
                        {/* Provider tabs */}
                        <div className="flex gap-1 overflow-x-auto border-b border-white/10 px-3 py-2">
                            {providers.map((p) => (
                                <button
                                    key={p.name}
                                    type="button"
                                    onClick={() => setActiveProvider(p.name)}
                                    className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                                        activeProvider === p.name
                                            ? "bg-white/10 text-white"
                                            : "text-gray-400 hover:bg-white/5 hover:text-gray-200"
                                    }`}
                                >
                                    <Key className="h-3.5 w-3.5" />
                                    {p.name}
                                    {p.enabled && (
                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                    )}
                                </button>
                            ))}
                        </div>

                        {/* Body */}
                        <div className="flex-1 overflow-y-auto px-5 py-4">
                            {error && (
                                <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                                    <AlertCircle className="h-4 w-4 shrink-0" />
                                    {error}
                                </div>
                            )}

                            {active && (
                                <div className="space-y-4">
                                    {/* Provider header */}
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <h3 className="text-sm font-bold text-white">
                                                    {PROVIDERS.find((p) => p.name === active.name)?.label ?? active.name}
                                                </h3>
                                                {PROVIDER_KEY_URLS[active.name] && (
                                                    <a
                                                        href={PROVIDER_KEY_URLS[active.name]}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200 hover:border-emerald-400/50 transition-all shadow-xs"
                                                        title={`Get your ${active.name} API key (opens in new tab)`}
                                                    >
                                                        <span>Get Key</span>
                                                        <ExternalLink className="h-3 w-3" />
                                                    </a>
                                                )}
                                            </div>
                                            <p className="text-xs text-gray-400 mt-0.5">
                                                {active.keys.length} key{active.keys.length === 1 ? "" : "s"} configured
                                            </p>
                                        </div>
                                        <Toggle
                                            checked={active.enabled}
                                            onChange={(checked) => handleToggleProvider(active.name, checked)}
                                            label="Enabled in rotation"
                                            labelClassName="text-xs font-semibold text-gray-200 cursor-pointer"
                                        />
                                    </div>

                                    {/* Model selector */}
                                    <div>
                                        <label className="mb-1 block text-xs font-semibold text-gray-300">
                                            Model
                                        </label>
                                        <select
                                            value={active.defaultModel ?? ""}
                                            onChange={(e) => handleModelChange(active.name, e.target.value)}
                                            className="w-full rounded-lg border border-white/10 bg-gray-800 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                        >
                                            {(PROVIDER_MODELS[active.name] ?? []).map((m) => (
                                                <option key={m.value} value={m.value}>
                                                    {m.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Keys */}
                                    <div>
                                        <div className="mb-2 flex items-center justify-between">
                                            <label className="text-xs font-semibold text-gray-300">
                                                API Keys ({active.keys.length}/{MAX_KEYS_PER_PROVIDER})
                                            </label>
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleAddKeys(active.name, 1)}
                                                    disabled={active.keys.length >= MAX_KEYS_PER_PROVIDER}
                                                    className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 px-2.5 py-1 text-xs font-bold text-slate-950 shadow-sm shadow-emerald-500/25 border border-emerald-300/40 disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    Add Key
                                                </button>
                                                {[2, 5, 10].map((n) => (
                                                    <button
                                                        key={n}
                                                        type="button"
                                                        onClick={() => handleAddKeys(active.name, n)}
                                                        disabled={active.keys.length >= MAX_KEYS_PER_PROVIDER}
                                                        className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-xs font-semibold text-gray-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                                                    >
                                                        +{n}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        {active.keys.length === 0 && (
                                            <div className="rounded-lg border border-dashed border-white/10 bg-white/5 px-3 py-6 text-center text-xs text-gray-400">
                                                No keys yet. Add one to start rotating.
                                            </div>
                                        )}

                                        <div className="space-y-2">
                                            {active.keys.map((key, index) => {
                                                const visible = !!visibleKeys[key.id];
                                                const status = testStatus[key.id] ?? "idle";
                                                return (
                                                    <div
                                                        key={key.id}
                                                        className="rounded-xl border border-white/10 bg-white/5 p-3"
                                                    >
                                                        <div className="mb-2 flex items-center justify-between">
                                                            <span className="text-xs font-semibold text-gray-300">
                                                                Key {index + 1}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemoveKey(active.name, key.id)}
                                                                className="rounded-md p-1 text-gray-400 hover:bg-rose-500/20 hover:text-rose-300"
                                                                aria-label="Remove key"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>

                                                        <div className="space-y-2">
                                                            <div className="relative">
                                                                <Input
                                                                    type={visible ? "text" : "password"}
                                                                    value={key.key}
                                                                    onChange={(e) =>
                                                                        handleKeyChange(active.name, key.id, { key: e.target.value })
                                                                    }
                                                                    placeholder="Paste API key"
                                                                    className="pr-10 focus:border-emerald-500 focus:ring-emerald-500"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleToggleVisible(key.id)}
                                                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                                                                    aria-label={visible ? "Hide key" : "Show key"}
                                                                >
                                                                    {visible ? (
                                                                        <EyeOff className="h-4 w-4" />
                                                                    ) : (
                                                                        <Eye className="h-4 w-4" />
                                                                    )}
                                                                </button>
                                                            </div>

                                                            <Input
                                                                type="text"
                                                                value={key.gmail ?? ""}
                                                                onChange={(e) =>
                                                                    handleKeyChange(active.name, key.id, { gmail: e.target.value })
                                                                }
                                                                placeholder='Account tag (e.g. "Account 1 - Main")'
                                                                className="focus:border-emerald-500 focus:ring-emerald-500"
                                                            />

                                                            <div className="flex items-center gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleTestKey(active.name, key.id)}
                                                                    disabled={status === "testing"}
                                                                    className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-gray-200 hover:bg-white/10 disabled:opacity-60"
                                                                    data-testid="test-key-button"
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
                                                                {status === "success" && (
                                                                    <span className="text-xs text-emerald-400">Key looks valid</span>
                                                                )}
                                                                {status === "error" && (
                                                                    <span className="text-xs text-rose-400">Key failed validation</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="flex items-center justify-end gap-2 border-t border-white/10 px-5 py-3">
                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-gray-200 hover:bg-white/10"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => void handleSave()}
                                disabled={saving}
                                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 px-4 py-2 text-sm font-extrabold text-slate-950 shadow-md shadow-emerald-500/25 border border-emerald-300/40 disabled:opacity-60 transition-all hover:scale-[1.01] active:scale-[0.99]"
                            >
                                {saving && <Loader2 className="h-4 w-4 animate-spin text-slate-950" />}
                                Save Changes
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

export default ProviderSettingsModal;
