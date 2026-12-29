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
    /(embedding|embed|imagen|image-gen|-image|veo|tts|audio|dialog|speech|transcribe|live|lyria|aqa|robotics|learnlm|computer-use|customtools|thinking|bisect|gemma|nano-banana|whisper|deep-research|text-only|bison|gecko|palm|argon|omni)/i;

const NON_VISION_DESCRIPTION_PATTERN =
    /(text-only|text to speech|text-to-speech|image generation|generate images|video generation|embedding|audio only|native audio|robotics)/i;

// Only allow canonical multimodal Gemini vision models (Flash / Flash-Lite / Pro, latest aliases,
// and Gemini 4 / element-named multimodal models) while excluding snapshots & non-vision utilities.
const VISION_GEMINI_MODEL_ALLOWLIST =
    /^gemini-(?:\d+(?:\.\d+)?-(?:flash(?:-lite)?|pro|carbon|neon|hydrogen)|(?:helium)|(?:flash(?:-lite)?|pro)-latest)(?:-preview)?$/i;

function isPaidGeminiModel(id: string): boolean {
    const lower = id.toLowerCase();
    return lower.includes("pro") || lower.includes("carbon") || lower.includes("neon");
}

function parseGeminiModelScore(id: string): number {
    const lower = id.toLowerCase();
    if (lower === "gemini-helium") return 410;
    if (lower === "gemini-4-neon") return 405;
    if (lower === "gemini-4-carbon") return 400;

    const versionMatch = lower.match(/^gemini-(\d+(?:\.\d+)?)/);
    const version = versionMatch ? parseFloat(versionMatch[1]) : lower === "gemini-flash-latest" ? 3.9 : lower === "gemini-flash-lite-latest" ? 3.85 : 0;
    const isFlash = lower.includes("flash");
    const isLite = lower.includes("lite");
    const isPreview = lower.includes("preview") || lower.includes("exp");
    const isAlias = lower.endsWith("-latest");

    let score = version * 100;
    if (isFlash) score += 20;
    if (isLite) score -= 5;
    if (!isPreview) score += 10;
    if (isAlias) score -= 2;
    return score;
}

/**
 * Fetches live Gemini vision-capable models that support multimodal `generateContent`.
 * Excludes retired/deprecated (1.x / 2.x / 3.6 / 3.7 / 4-argon), text-only, image-gen,
 * audio/TTS, embedding, and snapshot duplicates.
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
                description?: string;
                supportedGenerationMethods?: string[];
                inputModalities?: string[];
                supportedInputModalities?: string[];
            }>;
        };

        const rawModels = Array.isArray(data?.models) ? data.models : [];
        const filtered = rawModels
            .filter((m) => {
                const methods = m.supportedGenerationMethods || [];
                if (!methods.includes("generateContent")) return false;
                const modalities = m.inputModalities || m.supportedInputModalities;
                if (
                    Array.isArray(modalities) &&
                    modalities.length > 0 &&
                    !modalities.some((mod) => String(mod).toUpperCase().includes("IMAGE"))
                ) {
                    return false;
                }
                const id = (m.name || "").replace(/^models\//, "").trim();
                if (!id.toLowerCase().startsWith("gemini-")) return false;
                if (RETIRED_GEMINI_MODEL_PATTERN.test(id)) return false;
                if (NON_VISION_GEMINI_MODEL_PATTERN.test(id)) return false;
                if (!VISION_GEMINI_MODEL_ALLOWLIST.test(id)) return false;
                if (m.description && NON_VISION_DESCRIPTION_PATTERN.test(m.description)) return false;
                return true;
            })
            .map((m) => {
                const id = (m.name || "").replace(/^models\//, "").trim();
                const display = (m.displayName || id).trim();
                return {
                    value: id,
                    label: `${display} (${id})`,
                    isFree: !isPaidGeminiModel(id),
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

// Tracking for rate-limited and invalid keys (persisted across reloads via non-reversible hash)
const RATE_LIMITED_KEYS_STORAGE_KEY = "taggen_key_cooldowns";
const INVALID_KEYS_STORAGE_KEY = "taggen_invalid_keys";
const INVALID_KEY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

let rateLimitedKeysCache: Map<string, number> | null = null;
let invalidKeysCache: Map<string, number> | null = null;

function keyHash(provider: string, key: string): string {
    const input = `${provider}:${key.trim()}`;
    // Dual 32-bit FNV-1a fingerprint so raw API keys are never persisted in localStorage
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < input.length; i++) {
        const c = input.charCodeAt(i);
        h1 ^= c;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= c ^ (i & 0xff);
        h2 = Math.imul(h2, 0x85ebca6b);
    }
    return `${provider}:${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
}

function loadMap(storageKey: string): Map<string, number> {
    const map = new Map<string, number>();
    try {
        if (typeof localStorage === "undefined") return map;
        const raw = localStorage.getItem(storageKey);
        if (!raw) return map;
        const parsed = JSON.parse(raw) as Record<string, number>;
        if (!parsed || typeof parsed !== "object") return map;
        const now = Date.now();
        for (const [k, until] of Object.entries(parsed)) {
            if (typeof until === "number" && until > now) {
                map.set(k, until);
            }
        }
    } catch {
        // ignore storage errors
    }
    return map;
}

function saveMap(storageKey: string, map: Map<string, number>): void {
    try {
        if (typeof localStorage === "undefined") return;
        const obj: Record<string, number> = {};
        const now = Date.now();
        map.forEach((until, k) => {
            if (until > now) obj[k] = until;
        });
        if (Object.keys(obj).length === 0) {
            localStorage.removeItem(storageKey);
        } else {
            localStorage.setItem(storageKey, JSON.stringify(obj));
        }
    } catch {
        // ignore storage errors
    }
}

function getRateLimitedKeys(): Map<string, number> {
    if (!rateLimitedKeysCache) {
        rateLimitedKeysCache = loadMap(RATE_LIMITED_KEYS_STORAGE_KEY);
    }
    return rateLimitedKeysCache;
}

function getInvalidKeys(): Map<string, number> {
    if (!invalidKeysCache) {
        invalidKeysCache = loadMap(INVALID_KEYS_STORAGE_KEY);
    }
    return invalidKeysCache;
}

export function isKeyRateLimited(provider: string, key: string): boolean {
    const map = getRateLimitedKeys();
    const hash = keyHash(provider, key);
    const until = map.get(hash);
    if (!until) return false;
    if (Date.now() >= until) {
        map.delete(hash);
        saveMap(RATE_LIMITED_KEYS_STORAGE_KEY, map);
        return false;
    }
    return true;
}

export function markKeyRateLimited(provider: string, key: string, cooldownSeconds = 60): void {
    const map = getRateLimitedKeys();
    map.set(keyHash(provider, key), Date.now() + cooldownSeconds * 1000);
    saveMap(RATE_LIMITED_KEYS_STORAGE_KEY, map);
}

export function isKeyInvalid(provider: string, key: string): boolean {
    const map = getInvalidKeys();
    const hash = keyHash(provider, key);
    const until = map.get(hash);
    if (!until) return false;
    if (Date.now() >= until) {
        map.delete(hash);
        saveMap(INVALID_KEYS_STORAGE_KEY, map);
        return false;
    }
    return true;
}

export function markKeyInvalid(provider: string, key: string): void {
    const map = getInvalidKeys();
    map.set(keyHash(provider, key), Date.now() + INVALID_KEY_TTL_MS);
    saveMap(INVALID_KEYS_STORAGE_KEY, map);
}

export function markKeyHealthy(provider: string, key: string): void {
    const hash = keyHash(provider, key);
    const rl = getRateLimitedKeys();
    if (rl.delete(hash)) saveMap(RATE_LIMITED_KEYS_STORAGE_KEY, rl);
    const inv = getInvalidKeys();
    if (inv.delete(hash)) saveMap(INVALID_KEYS_STORAGE_KEY, inv);
}

export function clearKeyCooldowns(): void {
    getRateLimitedKeys().clear();
    getInvalidKeys().clear();
    saveMap(RATE_LIMITED_KEYS_STORAGE_KEY, getRateLimitedKeys());
    saveMap(INVALID_KEYS_STORAGE_KEY, getInvalidKeys());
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
 * Strictly skips invalid keys; if all non-invalid keys are currently rate-limited,
 * returns the one whose cooldown expires soonest. Returns null if every key is invalid.
 */
export function getNextHealthyKey(
    queue: ActiveKey[],
    startIndex = 0,
    exclude?: Set<string>
): { activeKey: ActiveKey; index: number } | null {
    if (queue.length === 0) return null;

    const total = queue.length;
    const isExcluded = (candidate: ActiveKey) =>
        exclude ? exclude.has(`${candidate.provider}:${candidate.key.trim()}`) : false;

    for (let i = 0; i < total; i++) {
        const idx = (startIndex + i) % total;
        const candidate = queue[idx];
        if (
            !isExcluded(candidate) &&
            !isKeyInvalid(candidate.provider, candidate.key) &&
            !isKeyRateLimited(candidate.provider, candidate.key)
        ) {
            return { activeKey: candidate, index: (idx + 1) % total };
        }
    }

    // All non-invalid keys are temporarily rate-limited: pick the one expiring soonest
    const rl = getRateLimitedKeys();
    let bestIdx = -1;
    let earliestUntil = Infinity;
    for (let i = 0; i < total; i++) {
        const idx = (startIndex + i) % total;
        const candidate = queue[idx];
        if (isExcluded(candidate) || isKeyInvalid(candidate.provider, candidate.key)) continue;
        const until = rl.get(keyHash(candidate.provider, candidate.key)) ?? Infinity;
        if (until < earliestUntil) {
            earliestUntil = until;
            bestIdx = idx;
        }
    }

    if (bestIdx === -1) return null;
    return { activeKey: queue[bestIdx], index: (bestIdx + 1) % total };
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
                    markKeyHealthy(provider, trimmedKey);
                    return { ok: true, status: res.status, message: "Valid Gemini API Key" };
                }
                const errText = await res.text().catch(() => "");
                let detail = "";
                try {
                    const parsed = JSON.parse(errText) as { error?: { message?: string } };
                    detail = parsed?.error?.message?.trim() || "";
                } catch {
                    detail = errText.trim().slice(0, 160);
                }
                return {
                    ok: false,
                    status: res.status,
                    message: res.status === 429
                        ? `Gemini rate limit exceeded (429)${detail ? `: ${detail}` : ""}`
                        : `Gemini (${res.status}): ${detail || "Invalid Gemini API key"}`,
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
                    markKeyHealthy(provider, trimmedKey);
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
                    markKeyHealthy(provider, trimmedKey);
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
                    markKeyHealthy(provider, trimmedKey);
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
                    markKeyHealthy(provider, trimmedKey);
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
