import type { ActiveKey, ProviderSettings } from "@/lib/types";
import { RETIRED_GEMINI_MODEL_PATTERN } from "@/lib/constants";

export interface DiscoveredGeminiModel {
    value: string;
    label: string;
    isFree?: boolean;
}

const GEMINI_MODELS_CACHE_TTL_MS = 10 * 60 * 1000;
const geminiModelsCache = new Map<string, { models: DiscoveredGeminiModel[]; fetchedAt: number }>();

const NON_VISION_GEMINI_MODEL_PATTERN =
    /(embedding|imagen|veo|tts|audio|live|aqa|robotics|learnlm|computer-use|thinking-exp|bisect|gemma|nano-banana|whisper|deep-research)/i;

function parseGeminiModelScore(id: string): number {
    const versionMatch = id.match(/^gemini-(\d+(?:\.\d+)?)/i);
    const version = versionMatch ? parseFloat(versionMatch[1]) : id === "gemini-flash-latest" ? 90 : 0;
    const isFlash = id.includes("flash");
    const isLite = id.includes("lite");
    const isPreview = id.includes("preview") || id.includes("exp");
    const isAlias = id.endsWith("-latest");

    let score = version * 100;
    if (isFlash) score += 20;
    if (isLite) score -= 5;
    if (!isPreview) score += 10;
    if (isAlias) score -= 2;
    return score;
}

/**
 * Fetches live Gemini models that support multimodal `generateContent` from the API key.
 * Filters out retired (1.x / 2.0) and non-vision utility models.
 */
export async function fetchGeminiModels(
    apiKey: string,
    forceRefresh = false
): Promise<DiscoveredGeminiModel[]> {
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) return [];

    const cached = geminiModelsCache.get(trimmedKey);
    if (!forceRefresh && cached && Date.now() - cached.fetchedAt < GEMINI_MODELS_CACHE_TTL_MS) {
        return cached.models;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
        const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(trimmedKey)}&pageSize=100`,
            { signal: controller.signal }
        );
        if (!res.ok) {
            throw new Error(`Failed to fetch Gemini models (${res.status})`);
        }

        const data = (await res.json()) as {
            models?: Array<{
                name?: string;
                displayName?: string;
                supportedGenerationMethods?: string[];
            }>;
        };

        const rawModels = Array.isArray(data?.models) ? data.models : [];
        const filtered = rawModels
            .filter((m) => {
                const methods = m.supportedGenerationMethods || [];
                if (!methods.includes("generateContent")) return false;
                const id = (m.name || "").replace(/^models\//, "").trim();
                if (!id.toLowerCase().startsWith("gemini-")) return false;
                if (RETIRED_GEMINI_MODEL_PATTERN.test(id)) return false;
                if (NON_VISION_GEMINI_MODEL_PATTERN.test(id)) return false;
                return true;
            })
            .map((m) => {
                const id = (m.name || "").replace(/^models\//, "").trim();
                const display = (m.displayName || id).trim();
                const isPro = id.includes("pro");
                return {
                    value: id,
                    label: `${display} (${id})`,
                    isFree: !isPro,
                };
            });

        // Deduplicate and sort newest/best Flash models first
        const seen = new Set<string>();
        const unique = filtered
            .filter((m) => {
                if (seen.has(m.value)) return false;
                seen.add(m.value);
                return true;
            })
            .sort((a, b) => parseGeminiModelScore(b.value) - parseGeminiModelScore(a.value));

        geminiModelsCache.set(trimmedKey, { models: unique, fetchedAt: Date.now() });
        return unique;
    } finally {
        clearTimeout(timeout);
    }
}

// Tracking for rate-limited and invalid keys during a session
const rateLimitedKeys = new Map<string, number>(); // key -> cooldown until epoch ms
const invalidKeys = new Set<string>(); // key -> permanently invalid in session

function keyHash(provider: string, key: string): string {
    return `${provider}:${key.trim()}`;
}

export function isKeyRateLimited(provider: string, key: string): boolean {
    const hash = keyHash(provider, key);
    const until = rateLimitedKeys.get(hash);
    if (!until) return false;
    if (Date.now() >= until) {
        rateLimitedKeys.delete(hash);
        return false;
    }
    return true;
}

export function markKeyRateLimited(provider: string, key: string, cooldownSeconds = 60): void {
    const hash = keyHash(provider, key);
    rateLimitedKeys.set(hash, Date.now() + cooldownSeconds * 1000);
}

export function isKeyInvalid(provider: string, key: string): boolean {
    return invalidKeys.has(keyHash(provider, key));
}

export function markKeyInvalid(provider: string, key: string): void {
    invalidKeys.add(keyHash(provider, key));
}

export function clearKeyCooldowns(): void {
    rateLimitedKeys.clear();
    invalidKeys.clear();
}

/**
 * Builds an interleaved queue across all enabled providers and their configured keys.
 * For example:
 * Provider A Key 1, Provider B Key 1, Provider A Key 2, Provider B Key 2, etc.
 */
export function buildKeyQueue(providers: ProviderSettings[]): ActiveKey[] {
    const queue: ActiveKey[] = [];
    // Only include providers that are enabled (enabled !== false) and have valid keys
    const activeProviders = providers.filter(
        (p) => p.enabled !== false && Array.isArray(p.keys) && p.keys.some((k) => k?.key?.trim())
    );

    if (activeProviders.length === 0) return queue;

    const maxKeys = Math.max(...activeProviders.map((p) => p.keys.length));

    for (let round = 0; round < maxKeys; round++) {
        for (const provider of activeProviders) {
            const keyObj = provider.keys[round];
            if (keyObj && keyObj.key && keyObj.key.trim().length > 0) {
                queue.push({
                    provider: provider.name,
                    key: keyObj.key.trim(),
                    keyIndex: round + 1,
                    model: provider.defaultModel || "",
                });
            }
        }
    }

    return queue;
}

/**
 * Gets the next available healthy key in the queue starting at startIndex.
 * Cycles around the queue if needed, skipping rate-limited or invalid keys.
 */
export function getNextHealthyKey(
    queue: ActiveKey[],
    startIndex = 0
): { activeKey: ActiveKey; index: number } | null {
    if (queue.length === 0) return null;

    const total = queue.length;
    for (let i = 0; i < total; i++) {
        const idx = (startIndex + i) % total;
        const candidate = queue[idx];
        if (!isKeyInvalid(candidate.provider, candidate.key) && !isKeyRateLimited(candidate.provider, candidate.key)) {
            return { activeKey: candidate, index: (idx + 1) % total };
        }
    }

    // If all healthy keys are currently in cooldown, return the least-expired one as a fallback
    const idx = startIndex % total;
    return { activeKey: queue[idx], index: (idx + 1) % total };
}

/**
 * Tests an API key with a live network request to verify validity and quota.
 */
export async function testApiKey(
    provider: string,
    key: string,
    model?: string
): Promise<{ ok: boolean; status: number; message: string }> {
    const trimmedKey = key.trim();
    if (!trimmedKey) {
        return { ok: false, status: 0, message: "API key cannot be empty" };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
        switch (provider) {
            case "Gemini": {
                // List models endpoint is free, fast, and tests key validity without burning quota
                const res = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(trimmedKey)}`,
                    { signal: controller.signal }
                );
                clearTimeout(timeout);
                if (res.ok) {
                    return { ok: true, status: res.status, message: "Valid Gemini API Key" };
                }
                const errText = await res.text().catch(() => "");
                return {
                    ok: false,
                    status: res.status,
                    message: res.status === 400 || res.status === 401 || res.status === 403
                        ? "Invalid Gemini API key"
                        : res.status === 429
                        ? "Gemini rate limit exceeded (429)"
                        : `Gemini error (${res.status}): ${errText.slice(0, 100)}`,
                };
            }

            case "OpenAI": {
                const testModel = (model || "gpt-4o-mini").replace(/^openai\//, "");
                const res = await fetch("https://api.openai.com/v1/chat/completions", {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${trimmedKey}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        model: testModel,
                        messages: [{ role: "user", content: "ping" }],
                        max_tokens: 5,
                    }),
                    signal: controller.signal,
                });
                clearTimeout(timeout);
                if (res.ok) {
                    return { ok: true, status: res.status, message: `Valid OpenAI Key (${testModel})` };
                }
                const errJson = (await res.json().catch(() => null)) as any;
                const msg = errJson?.error?.message || res.statusText || "Request failed";
                return {
                    ok: false,
                    status: res.status,
                    message: res.status === 401 ? "Invalid OpenAI API key" : `OpenAI (${res.status}): ${msg}`,
                };
            }

            case "OpenRouter": {
                const testModel = model || "openrouter/free";
                const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${trimmedKey}`,
                        "Content-Type": "application/json",
                        "HTTP-Referer": "https://www.metastocker.online",
                        "X-Title": "Meta Stocker",
                    },
                    body: JSON.stringify({
                        model: testModel,
                        messages: [{ role: "user", content: "ping" }],
                        max_tokens: 5,
                    }),
                    signal: controller.signal,
                });
                clearTimeout(timeout);
                if (res.ok) {
                    return { ok: true, status: res.status, message: "Valid OpenRouter Key" };
                }
                const errJson = (await res.json().catch(() => null)) as any;
                const msg = errJson?.error?.message || res.statusText || "Request failed";
                return {
                    ok: false,
                    status: res.status,
                    message: res.status === 401 ? "Invalid OpenRouter API key" : `OpenRouter (${res.status}): ${msg}`,
                };
            }

            case "Mistral AI": {
                const testModel = (model || "pixtral-12b-2409").replace(/^mistral\//, "");
                const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${trimmedKey}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        model: testModel,
                        messages: [{ role: "user", content: "ping" }],
                        max_tokens: 5,
                    }),
                    signal: controller.signal,
                });
                clearTimeout(timeout);
                if (res.ok) {
                    return { ok: true, status: res.status, message: `Valid Mistral Key (${testModel})` };
                }
                const errJson = (await res.json().catch(() => null)) as any;
                const msg = errJson?.error?.message || res.statusText || "Request failed";
                return {
                    ok: false,
                    status: res.status,
                    message: res.status === 401 ? "Invalid Mistral API key" : `Mistral (${res.status}): ${msg}`,
                };
            }

            case "Groq Cloud": {
                const testModel = (model || "llama-3.2-11b-vision-preview").replace(/^groq\//, "");
                const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${trimmedKey}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        model: testModel,
                        messages: [{ role: "user", content: "ping" }],
                        max_tokens: 5,
                    }),
                    signal: controller.signal,
                });
                clearTimeout(timeout);
                if (res.ok) {
                    return { ok: true, status: res.status, message: `Valid Groq Key (${testModel})` };
                }
                const errJson = (await res.json().catch(() => null)) as any;
                const msg = errJson?.error?.message || res.statusText || "Request failed";
                return {
                    ok: false,
                    status: res.status,
                    message: res.status === 401 ? "Invalid Groq API key" : `Groq (${res.status}): ${msg}`,
                };
            }

            default:
                clearTimeout(timeout);
                return { ok: false, status: 0, message: `Unsupported provider: ${provider}` };
        }
    } catch (err: any) {
        clearTimeout(timeout);
        if (err?.name === "AbortError" || String(err).includes("aborted")) {
            return { ok: false, status: 0, message: "Connection timed out" };
        }
        return { ok: false, status: 0, message: err?.message || String(err) };
    }
}
