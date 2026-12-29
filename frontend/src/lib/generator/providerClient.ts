import type {
    FileWithMetadata,
    GeneratorSettings,
    ProcessingResult,
    ProviderSettings,
    ActiveKey,
} from "@/lib/types";

import { opfs } from "@/lib/storage";
import {
    blobToBase64,
    compressImage,
    compressPng,
    flattenPngOntoWhite,
    extractVideoFrame,
    extractMultipleVideoFrames,
    extract4FramesFromGrid,
    createGridFromBlobs,
    isVectorFile,
} from "@/lib/media";
import {
    buildMetadataPrompt,
    buildRefinementPrompt,
    computeLengthTargets,
} from "./promptBuilder";
import {
    buildKeyQueue,
    fetchGeminiModels,
    getNextHealthyKey,
    markKeyHealthy,
    markKeyRateLimited,
    markKeyInvalid,
} from "./keyRotation";
import { DEFAULT_GEMINI_AUTO_MODELS, RETIRED_GEMINI_MODEL_PATTERN } from "@/lib/constants";
import { resampleImageBlobForAI } from "@/lib/wasm/stockEngine";

/**
 * Truncates text at the last word boundary before the specified character limit
 * and strips dangling punctuation/quotes left by clipping.
 */
function truncateAtWord(text: string, limit: number): string {
    const normalized = text.replace(/\s+/g, " ").replace(/^["']+|["']+$/g, "").trim();
    if (!normalized) return "";
    if (normalized.length <= limit) {
        return normalized.replace(/[,;:\s-]+$/, "").trim();
    }
    const clipped = normalized.slice(0, limit);
    const lastSpace = clipped.lastIndexOf(" ");
    const cut = (lastSpace > 0 ? clipped.slice(0, lastSpace) : clipped).trimEnd();
    return cut.replace(/[,;:\s-]+$/, "").trim();
}

function splitKeywords(keywords: string): string[] {
    return keywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
}

function getMetadataRequirementIssues(
    result: ProcessingResult,
    settings: GeneratorSettings
): string[] {
    const issues: string[] = [];
    const titleLimit = settings.titleLimit || 120;
    const descLimit = settings.descriptionLimit || 120;
    const keywordsLimit = Math.min(Math.max(settings.keywordsLimit || 50, 3), 50);

    const titleTarget = computeLengthTargets(titleLimit, 120, settings.titleMin);
    const descTarget = computeLengthTargets(descLimit, 120, settings.descriptionMin);
    const minKeywords = Math.min(
        keywordsLimit,
        Math.max(3, Math.round(settings.keywordsMin ?? keywordsLimit * 0.8))
    );

    const titleLen = result.title.trim().length;
    const descLen = result.description.trim().length;
    const kwCount = splitKeywords(result.keywords).length;

    if (titleLen < titleTarget.min) {
        issues.push(
            `Title is only ${titleLen} characters; rewrite it strictly from the image to be ${titleTarget.min}–${titleTarget.max} characters (~${titleTarget.minWords}–${titleTarget.maxWords} words).`
        );
    }
    if (descLen < descTarget.min) {
        issues.push(
            `Description is only ${descLen} characters; expand it accurately to ${descTarget.min}–${descTarget.max} characters (~${descTarget.minWords}–${descTarget.maxWords} words).`
        );
    }
    if (kwCount < minKeywords) {
        issues.push(
            `Only ${kwCount} keywords were returned; provide ${minKeywords}–${keywordsLimit} unique relevant ${settings.singleWordKeywords ? "single-word " : ""}keywords.`
        );
    }
    return issues;
}

function scoreMetadataFit(result: ProcessingResult, settings: GeneratorSettings): number {
    const titleLimit = settings.titleLimit || 120;
    const descLimit = settings.descriptionLimit || 120;
    const keywordsLimit = Math.min(Math.max(settings.keywordsLimit || 50, 3), 50);

    const titleTarget = computeLengthTargets(titleLimit, 120, settings.titleMin);
    const descTarget = computeLengthTargets(descLimit, 120, settings.descriptionMin);
    const minKeywords = Math.min(
        keywordsLimit,
        Math.max(3, Math.round(settings.keywordsMin ?? keywordsLimit * 0.8))
    );

    const scoreRange = (val: number, min: number, max: number) => {
        if (val >= min && val <= max) return 1;
        if (val < min) return Math.max(0, val / Math.max(1, min));
        return Math.max(0, 1 - (val - max) / Math.max(1, max));
    };

    const titleScore = scoreRange(result.title.trim().length, titleTarget.min, titleTarget.max);
    const descScore = scoreRange(result.description.trim().length, descTarget.min, descTarget.max);
    const kwScore = scoreRange(splitKeywords(result.keywords).length, minKeywords, keywordsLimit);
    return titleScore * 0.45 + descScore * 0.3 + kwScore * 0.25;
}

/**
 * Robust JSON extraction and metadata sanitization.
 * Handles markdown code fences, multiline JSON, string or array keywords,
 * title/description length limits, and single-word keyword constraints.
 */
export function cleanAndParseMetadataResponse(
    rawText: string,
    settings: GeneratorSettings
): ProcessingResult {
    let clean = rawText.trim();

    // Strip markdown code fences if present
    if (clean.includes("```")) {
        clean = clean.replace(/```(?:json)?([\s\S]*?)```/g, "$1").trim();
    }

    // Find the outermost JSON object
    const startIdx = clean.indexOf("{");
    const endIdx = clean.lastIndexOf("}");
    if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
        throw new Error("No JSON object found in AI response");
    }

    const jsonString = clean.substring(startIdx, endIdx + 1);
    const parsed = JSON.parse(jsonString);

    // Title processing
    const rawTitle = String(parsed.title || "").trim().replace(/\.+$/, "");
    const titleLimit = settings.titleLimit || 120;
    const title = truncateAtWord(rawTitle, titleLimit);

    // Description processing
    const rawDesc = String(parsed.description || "").trim();
    const descLimit = settings.descriptionLimit || 120;
    const description = truncateAtWord(rawDesc, descLimit);

    // Keywords processing: handle string or array
    let rawTags: string[] = [];
    if (Array.isArray(parsed.keywords)) {
        rawTags = parsed.keywords.map((k: unknown) => String(k).trim());
    } else if (typeof parsed.keywords === "string") {
        rawTags = parsed.keywords.split(",").map((k: string) => k.trim());
    }

    const keywordLimit = settings.keywordsLimit || 50;
    const seen = new Set<string>();
    const cleanedKeywords: string[] = [];

    for (const tag of rawTags) {
        if (cleanedKeywords.length >= keywordLimit) break;
        // Clean tag: remove quotes, special characters
        const cleanTag = tag.replace(/["'#]/g, "").trim().toLowerCase();
        if (!cleanTag) continue;

        if (settings.singleWordKeywords && /\s/.test(cleanTag)) {
            // Split multi-word tags into single words
            const words = cleanTag.split(/\s+/).map((w) => w.replace(/[^a-z0-9-]/g, "")).filter(Boolean);
            for (const word of words) {
                if (cleanedKeywords.length >= keywordLimit) break;
                if (!seen.has(word) && word.length > 1) {
                    seen.add(word);
                    cleanedKeywords.push(word);
                }
            }
            continue;
        }

        if (!seen.has(cleanTag)) {
            seen.add(cleanTag);
            cleanedKeywords.push(cleanTag);
        }
    }

    return {
        title,
        description,
        keywords: cleanedKeywords.join(", "),
    };
}

/**
 * Extracts and prepares optimized image blobs and base64 strings for multimodal AI.
 */
async function prepareAssetPayload(
    file: FileWithMetadata,
    albumName: string,
    settings: GeneratorSettings
): Promise<{
    base64Images: string[];
    mimeTypes: string[];
    isTransparentPng: boolean;
}> {
    let sourceBlob: Blob | undefined;

    // Check if thumbnail is available
    if (file.thumbnail && file.thumbnail.size > 0) {
        sourceBlob = file.thumbnail;
    } else if (file.file && file.file.size > 0) {
        sourceBlob = file.file;
    } else {
        // Try reading from OPFS
        try {
            const opfsBlob = await opfs.getOriginalByFileId(albumName, file.id);
            if (opfsBlob) sourceBlob = opfsBlob as unknown as Blob;
        } catch {
            // OPFS not available
        }
    }

    if (!sourceBlob || sourceBlob.size === 0) {
        throw new Error("Could not access image or media file data");
    }

    const isVideo = file.file?.type.startsWith("video/") || sourceBlob.type.startsWith("video/");
    const isPng = file.file?.type === "image/png" || file.fileName.toLowerCase().endsWith(".png");
    const isVector = isVectorFile(file.fileName);

    let preparedBlobs: Blob[] = [];

    if (isVideo) {
        if (settings.use4FrameGrid) {
            try {
                const frames = await extractMultipleVideoFrames(sourceBlob, 4);
                preparedBlobs = [await createGridFromBlobs(frames)];
            } catch {
                preparedBlobs = [await extractVideoFrame(sourceBlob)];
            }
        } else if (settings.useMultiFrames) {
            try {
                preparedBlobs = await extractMultipleVideoFrames(sourceBlob);
            } catch {
                preparedBlobs = [await extractVideoFrame(sourceBlob)];
            }
        } else {
            preparedBlobs = [await extractVideoFrame(sourceBlob)];
        }
    } else if (isVector) {
        // For vectors (.eps, .ai, .svg), thumbnail is already rasterized
        preparedBlobs = [await compressImage(sourceBlob)];
    } else if (isPng) {
        // Composite transparent PNGs onto white matte so AI does not see a black canvas
        try {
            const flattened = await flattenPngOntoWhite(sourceBlob);
            preparedBlobs = [await compressPng(flattened)];
        } catch {
            preparedBlobs = [await compressImage(sourceBlob)];
        }
    } else {
        // Standard photographic image (JPEG, WebP)
        // Uses the client-side Lanczos3 downsampler for high-fidelity microstock textures
        try {
            const wasmResampled = await resampleImageBlobForAI(sourceBlob, 1024, 0.85);
            preparedBlobs = [wasmResampled];
        } catch {
            preparedBlobs = [await compressImage(sourceBlob)];
        }
    }

    const mimeTypes = preparedBlobs.map((b) => b.type || "image/jpeg");
    const base64Images = await Promise.all(preparedBlobs.map((b) => blobToBase64(b)));

    return {
        base64Images,
        mimeTypes,
        isTransparentPng: isPng,
    };
}

/**
 * Normalizes model names for Gemini without downgrading current 3.x models.
 * Retired 1.x / 2.0 models fall back to the newest default Flash model.
 */
function normalizeGeminiModel(m?: string): string {
    if (!m || m === "auto") return DEFAULT_GEMINI_AUTO_MODELS[0];
    const cleaned = m.replace(/^models\//, "").replace(/^google\//, "").trim();
    if (!cleaned || RETIRED_GEMINI_MODEL_PATTERN.test(cleaned)) {
        return DEFAULT_GEMINI_AUTO_MODELS[0];
    }
    return cleaned;
}

const PREFERRED_GEMINI_MODEL_KEY = "taggen_gemini_preferred_model";
const GEMINI_MODEL_COOLDOWNS_KEY = "taggen_gemini_model_cooldowns";

const MODEL_NOT_FOUND_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours
const MODEL_RATE_LIMIT_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes
const MODEL_TRANSIENT_COOLDOWN_MS = 60 * 1000; // 60 seconds
const MODEL_PROBE_TIMEOUT_MS = 3000; // 3s fast failover when probing an unproven model
const MODEL_REQUEST_TIMEOUT_MS = 25000; // 25s normal timeout for remembered/explicit models

let preferredGeminiModelCache: string | null | undefined;
let geminiModelCooldownsCache: Record<string, number> | null = null;

function readPreferredGeminiModel(): string | null {
    if (preferredGeminiModelCache !== undefined) return preferredGeminiModelCache;
    try {
        const saved = typeof localStorage !== "undefined" ? localStorage.getItem(PREFERRED_GEMINI_MODEL_KEY) : null;
        const cleaned = saved?.trim() || null;
        preferredGeminiModelCache =
            cleaned && !RETIRED_GEMINI_MODEL_PATTERN.test(cleaned) ? cleaned : null;
    } catch {
        preferredGeminiModelCache = null;
    }
    return preferredGeminiModelCache;
}

function readGeminiModelCooldowns(): Record<string, number> {
    if (geminiModelCooldownsCache) return geminiModelCooldownsCache;
    try {
        const raw = typeof localStorage !== "undefined" ? localStorage.getItem(GEMINI_MODEL_COOLDOWNS_KEY) : null;
        const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
        geminiModelCooldownsCache = parsed && typeof parsed === "object" ? parsed : {};
    } catch {
        geminiModelCooldownsCache = {};
    }
    return geminiModelCooldownsCache;
}

function persistGeminiModelCooldowns(map: Record<string, number>): void {
    try {
        if (typeof localStorage !== "undefined") {
            localStorage.setItem(GEMINI_MODEL_COOLDOWNS_KEY, JSON.stringify(map));
        }
    } catch {
        // ignore storage quota / private mode errors
    }
}

function rememberWorkingGeminiModel(model: string): void {
    const cleaned = model.trim();
    if (!cleaned || RETIRED_GEMINI_MODEL_PATTERN.test(cleaned)) return;
    preferredGeminiModelCache = cleaned;
    try {
        if (typeof localStorage !== "undefined") {
            localStorage.setItem(PREFERRED_GEMINI_MODEL_KEY, cleaned);
        }
    } catch {
        // ignore storage errors
    }
    const cooldowns = readGeminiModelCooldowns();
    if (cooldowns[cleaned]) {
        delete cooldowns[cleaned];
        persistGeminiModelCooldowns(cooldowns);
    }
}

function markGeminiModelFailed(model: string, cooldownMs: number, clearPreferred = false): void {
    const cooldowns = readGeminiModelCooldowns();
    cooldowns[model] = Date.now() + cooldownMs;
    persistGeminiModelCooldowns(cooldowns);
    if (clearPreferred && preferredGeminiModelCache === model) {
        preferredGeminiModelCache = null;
        try {
            if (typeof localStorage !== "undefined") {
                localStorage.removeItem(PREFERRED_GEMINI_MODEL_KEY);
            }
        } catch {
            // ignore storage errors
        }
    }
}

function getGeminiModelPriorityAsc(id: string): number {
    const lower = id.toLowerCase();
    const isPaid = lower.includes("pro") || lower.includes("carbon") || lower.includes("neon");
    const isLite = lower.includes("lite");
    const isAlias = lower.endsWith("-latest");

    // Put free models strictly before paid models
    let score = isPaid ? 1000 : 0;
    // Within free models, start from lowest/lightest (lite -> older/standard flash -> helium/latest)
    if (isLite) score -= 50;
    if (lower === "gemini-helium") score += 450;
    else if (lower === "gemini-4-neon") score += 420;
    else if (lower === "gemini-4-carbon") score += 440;
    else {
        const versionMatch = lower.match(/^gemini-(\d+(?:\.\d+)?)/);
        const version = versionMatch ? parseFloat(versionMatch[1]) : isAlias ? 3.95 : 3.5;
        score += version * 100;
    }
    if (isAlias) score += 10;
    return score;
}

function isGeminiModelCoolingDown(model: string): boolean {
    const cooldowns = readGeminiModelCooldowns();
    const until = cooldowns[model];
    if (!until) return false;
    if (Date.now() >= until) {
        delete cooldowns[model];
        persistGeminiModelCooldowns(cooldowns);
        return false;
    }
    return true;
}

function extractShortErrorReason(status: number, errText: string): string {
    if (status === 404) return "404 unavailable";
    if (status === 429) return "429 rate limited";
    if (status === 503) return "503 overloaded";
    if (status === 500) return "500 server error";
    let detail = "";
    try {
        const parsed = JSON.parse(errText) as { error?: { message?: string } };
        detail = parsed?.error?.message?.trim() || "";
    } catch {
        detail = errText.trim();
    }
    const clean = (detail || `HTTP ${status}`).replace(/\s+/g, " ");
    return clean.length > 80 ? `${clean.slice(0, 77)}…` : clean;
}

export interface ModelSwitchInfo {
    provider: string;
    failedModel: string;
    nextModel?: string;
    reason: string;
}

/**
 * Resolves the ordered list of Gemini candidate models to try.
 * In "auto" mode:
 * - If a working model is already remembered, always try it FIRST.
 * - On first run (no remembered model yet), start from the lowest/lightest free model.
 * - Skip recently failed models until their cooldown expires, trying them last as fallback.
 */
async function getGeminiCandidateModels(apiKey: string, modelName?: string): Promise<string[]> {
    const isAuto = !modelName || modelName === "auto";
    if (!isAuto) {
        return [normalizeGeminiModel(modelName)];
    }

    const preferred = readPreferredGeminiModel();
    let discovered: string[] = [];
    try {
        const live = await fetchGeminiModels(apiKey);
        discovered = live.map((m) => m.value);
    } catch {
        // Fallback to curated active default list
    }

    const rawPool = [
        ...(preferred ? [preferred] : []),
        ...discovered,
        ...DEFAULT_GEMINI_AUTO_MODELS,
    ];
    const pool = Array.from(
        new Set(rawPool.filter((m) => !RETIRED_GEMINI_MODEL_PATTERN.test(m)))
    );

    if (pool.length === 0) {
        return [DEFAULT_GEMINI_AUTO_MODELS[0]];
    }

    // Sort lowest/lightest free models first so initial discovery avoids hitting heavy/paid models
    const sortedAsc = [...pool].sort(
        (a, b) => getGeminiModelPriorityAsc(a) - getGeminiModelPriorityAsc(b)
    );

    const healthy: string[] = [];
    const cooling: string[] = [];
    for (const model of sortedAsc) {
        if (isGeminiModelCoolingDown(model)) {
            cooling.push(model);
        } else {
            healthy.push(model);
        }
    }

    // Lock onto the remembered working model first every time (as long as it isn't cooling down)
    if (preferred && healthy.includes(preferred)) {
        const rest = healthy.filter((m) => m !== preferred);
        return [preferred, ...rest, ...cooling];
    }

    return [...healthy, ...cooling];
}

/**
 * Google Gemini Multimodal generation.
 */
async function callGemini(
    apiKey: string,
    modelName: string,
    base64Images: string[],
    mimeTypes: string[],
    prompt: string,
    settings: GeneratorSettings,
    onModelChange?: (model: string) => void,
    onModelSwitch?: (info: ModelSwitchInfo) => void,
    signal?: AbortSignal
): Promise<ProcessingResult> {
    const candidateModels = await getGeminiCandidateModels(apiKey, modelName);
    const isAuto = !modelName || modelName === "auto";
    const preferred = readPreferredGeminiModel();

    let lastError: Error | null = null;

    for (let i = 0; i < candidateModels.length; i++) {
        if (signal?.aborted) {
            throw new DOMException("Generation stopped", "AbortError");
        }
        const model = candidateModels[i];
        const nextModel = candidateModels[i + 1];
        onModelChange?.(model);
        const shouldFastProbe = isAuto && Boolean(nextModel) && preferred !== model;
        const timeoutMs = shouldFastProbe ? MODEL_PROBE_TIMEOUT_MS : MODEL_REQUEST_TIMEOUT_MS;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const onOuterAbort = () => controller.abort();
        signal?.addEventListener("abort", onOuterAbort, { once: true });
        try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
            const imageParts = base64Images.map((base64, idx) => ({
                inlineData: {
                    mimeType: mimeTypes[idx] || "image/jpeg",
                    data: base64,
                },
            }));

            let response: Response;
            try {
                response = await fetch(url, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        contents: [
                            {
                                role: "user",
                                parts: [{ text: prompt }, ...imageParts],
                            },
                        ],
                        generationConfig: {
                            temperature: 0.3,
                            maxOutputTokens: 2048,
                            responseMimeType: "application/json",
                        },
                    }),
                    signal: controller.signal,
                });
            } finally {
                clearTimeout(timer);
                signal?.removeEventListener("abort", onOuterAbort);
            }

            if (!response.ok) {
                const errText = await response.text().catch(() => "");
                const status = response.status;
                if (
                    status === 401 ||
                    status === 403 ||
                    errText.includes("API_KEY_INVALID") ||
                    errText.includes("API key not valid")
                ) {
                    throw new Error("Invalid Gemini API key");
                }
                if (status === 404 || status === 429 || status === 503 || status === 500) {
                    const reason = extractShortErrorReason(status, errText);
                    const cooldownMs =
                        status === 404
                            ? MODEL_NOT_FOUND_COOLDOWN_MS
                            : status === 429
                              ? MODEL_RATE_LIMIT_COOLDOWN_MS
                              : MODEL_TRANSIENT_COOLDOWN_MS;
                    markGeminiModelFailed(model, cooldownMs, status === 404);
                    if (nextModel) {
                        onModelSwitch?.({
                            provider: "Gemini",
                            failedModel: model,
                            nextModel,
                            reason,
                        });
                    }
                    lastError = new Error(`Gemini (${model}) ${reason}`);
                    continue;
                }
                throw new Error(`Gemini API error (${status}): ${extractShortErrorReason(status, errText)}`);
            }

            const data = await response.json();
            const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!text) {
                markGeminiModelFailed(model, MODEL_TRANSIENT_COOLDOWN_MS);
                if (nextModel) {
                    onModelSwitch?.({
                        provider: "Gemini",
                        failedModel: model,
                        nextModel,
                        reason: "empty response",
                    });
                }
                lastError = new Error(`Empty response from Gemini (${model})`);
                continue;
            }

            const result = cleanAndParseMetadataResponse(text, settings);
            result.modelUsed = model;
            rememberWorkingGeminiModel(model);
            return result;
        } catch (err: any) {
            clearTimeout(timer);
            signal?.removeEventListener("abort", onOuterAbort);
            if (signal?.aborted) {
                throw new DOMException("Generation stopped", "AbortError");
            }
            if (err?.message?.includes("Invalid Gemini API key")) {
                throw err;
            }
            const isTimeout = err?.name === "AbortError" || String(err).toLowerCase().includes("aborted");
            const reason = isTimeout
                ? `no response after ${Math.round(timeoutMs / 1000)}s`
                : String(err?.message || err).slice(0, 80);
            markGeminiModelFailed(model, MODEL_TRANSIENT_COOLDOWN_MS);
            if (nextModel) {
                onModelSwitch?.({
                    provider: "Gemini",
                    failedModel: model,
                    nextModel,
                    reason,
                });
            }
            lastError = new Error(isTimeout ? `Gemini (${model}) ${reason}` : reason);
        }
    }

    throw lastError || new Error("All Gemini models failed");
}

/**
 * OpenAI GPT-4o-mini generation.
 */
async function callOpenAI(
    apiKey: string,
    modelName: string,
    base64Images: string[],
    mimeTypes: string[],
    prompt: string,
    settings: GeneratorSettings,
    signal?: AbortSignal
): Promise<ProcessingResult> {
    const model = (modelName || "gpt-4o-mini").replace(/^openai\//, "");
    const imageContents = base64Images.map((base64, i) => ({
        type: "image_url",
        image_url: {
            url: `data:${mimeTypes[i] || "image/jpeg"};base64,${base64}`,
            detail: "auto",
        },
    }));

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            model,
            messages: [
                {
                    role: "user",
                    content: [{ type: "text", text: prompt }, ...imageContents],
                },
            ],
            response_format: { type: "json_object" },
            temperature: 0.3,
            max_tokens: 2048,
        }),
        signal,
    });

    if (!response.ok) {
        const errJson = (await response.json().catch(() => null)) as any;
        const msg = errJson?.error?.message || response.statusText;
        throw new Error(`OpenAI error (${response.status}): ${msg}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error("Empty response from OpenAI");

    const result = cleanAndParseMetadataResponse(content, settings);
    result.modelUsed = model;
    return result;
}

/**
 * OpenRouter multimodal generation.
 */
async function callOpenRouter(
    apiKey: string,
    modelName: string,
    base64Images: string[],
    mimeTypes: string[],
    prompt: string,
    settings: GeneratorSettings,
    signal?: AbortSignal
): Promise<ProcessingResult> {
    const model = modelName || "openrouter/free";
    const imageContents = base64Images.map((base64, i) => ({
        type: "image_url",
        image_url: {
            url: `data:${mimeTypes[i] || "image/jpeg"};base64,${base64}`,
        },
    }));

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://www.metastocker.online",
            "X-Title": "Meta Stocker",
        },
        body: JSON.stringify({
            model,
            messages: [
                {
                    role: "user",
                    content: [{ type: "text", text: prompt }, ...imageContents],
                },
            ],
            temperature: 0.3,
            max_tokens: 2048,
        }),
        signal,
    });

    if (!response.ok) {
        const errJson = (await response.json().catch(() => null)) as any;
        const msg = errJson?.error?.message || response.statusText;
        throw new Error(`OpenRouter error (${response.status}): ${msg}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error("Empty response from OpenRouter");

    const result = cleanAndParseMetadataResponse(content, settings);
    result.modelUsed = model;
    return result;
}

/**
 * Mistral AI generation (Pixtral vision).
 */
async function callMistral(
    apiKey: string,
    modelName: string,
    base64Images: string[],
    mimeTypes: string[],
    prompt: string,
    settings: GeneratorSettings,
    signal?: AbortSignal
): Promise<ProcessingResult> {
    const model = (modelName || "pixtral-12b-2409").replace(/^mistral\//, "");
    const imageContents = base64Images.map((base64, i) => ({
        type: "image_url",
        image_url: {
            url: `data:${mimeTypes[i] || "image/jpeg"};base64,${base64}`,
        },
    }));

    const response = await fetch("https://api.mistral.ai/v1/chat/completions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            model,
            messages: [
                {
                    role: "user",
                    content: [{ type: "text", text: prompt }, ...imageContents],
                },
            ],
            response_format: { type: "json_object" },
            temperature: 0.3,
            max_tokens: 2048,
        }),
        signal,
    });

    if (!response.ok) {
        const errJson = (await response.json().catch(() => null)) as any;
        const msg = errJson?.error?.message || response.statusText;
        throw new Error(`Mistral error (${response.status}): ${msg}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error("Empty response from Mistral");

    const result = cleanAndParseMetadataResponse(content, settings);
    result.modelUsed = model;
    return result;
}

/**
 * Groq Cloud generation (Llama 3.2 vision).
 */
async function callGroq(
    apiKey: string,
    modelName: string,
    base64Images: string[],
    mimeTypes: string[],
    prompt: string,
    settings: GeneratorSettings,
    signal?: AbortSignal
): Promise<ProcessingResult> {
    const model = (modelName || "llama-3.2-11b-vision-preview").replace(/^groq\//, "");
    const imageContents = base64Images.map((base64, i) => ({
        type: "image_url",
        image_url: {
            url: `data:${mimeTypes[i] || "image/jpeg"};base64,${base64}`,
        },
    }));

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            model,
            messages: [
                {
                    role: "user",
                    content: [{ type: "text", text: prompt }, ...imageContents],
                },
            ],
            response_format: { type: "json_object" },
            temperature: 0.3,
            max_tokens: 2048,
        }),
        signal,
    });

    if (!response.ok) {
        const errJson = (await response.json().catch(() => null)) as any;
        const msg = errJson?.error?.message || response.statusText;
        throw new Error(`Groq error (${response.status}): ${msg}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error("Empty response from Groq");

    const result = cleanAndParseMetadataResponse(content, settings);
    result.modelUsed = model;
    return result;
}

/**
 * Local synthetic stock metadata generator for fallback.
 */
export function buildLocalMetadata(
    file: FileWithMetadata,
    settings: GeneratorSettings,
    context: string | null
): ProcessingResult {
    const subject =
        (context || file.originalName || file.fileName)
            .replace(/\.[^.]+$/g, "")
            .replace(/[-_]+/g, " ")
            .trim() || "commercial stock asset";

    const stockTags = [
        "isolated", "background", "modern", "design", "professional",
        "concept", "creative", "studio", "minimal", "composition",
        "commercial", "graphic", "style", "element", "clean",
    ];

    const keywords: string[] = [];
    const seen = new Set<string>();

    for (const word of [...subject.split(/\s+/), ...stockTags]) {
        const keyword = word.toLowerCase().replace(/[^a-z0-9-]/g, "");
        if (!keyword || keyword.length < 2 || seen.has(keyword)) continue;
        if (settings.singleWordKeywords && /\s/.test(keyword)) continue;
        seen.add(keyword);
        keywords.push(keyword);
        if (keywords.length >= (settings.keywordsLimit || 50)) break;
    }

    return {
        title: truncateAtWord(
            `${subject} in a modern commercial high quality setting`,
            settings.titleLimit || 120
        ),
        description: truncateAtWord(
            `High resolution commercial stock photograph depicting ${subject}. Professional composition with clean ambient lighting and crisp details.`,
            settings.descriptionLimit || 120
        ),
        keywords: keywords.join(", "),
    };
}

export interface GenerateMetadataOptions {
    file: FileWithMetadata;
    albumName: string;
    providers: ProviderSettings[];
    settings: GeneratorSettings;
    promptContext: string | null;
    keyQueue: ActiveKey[];
    startIndex?: number;
    onKeyChange?: (activeKey: ActiveKey) => void;
    onModelSwitch?: (info: ModelSwitchInfo) => void;
    signal?: AbortSignal;
}

/**
 * Master Metadata Generator with Seamless Key Rotation and Automatic Failover.
 * Rotates across enabled providers and keys in interleaved order.
 * If a key encounters rate-limiting (429) or invalid credentials (401/403),
 * it marks the key, immediately advances to the next key in the rotation, and retries.
 * If all keys fail or no keys are configured, falls back gracefully to the local engine.
 */
async function invokeProvider(
    activeKey: ActiveKey,
    base64Images: string[],
    mimeTypes: string[],
    prompt: string,
    settings: GeneratorSettings,
    onModelChange?: (model: string) => void,
    onModelSwitch?: (info: ModelSwitchInfo) => void,
    signal?: AbortSignal
): Promise<ProcessingResult> {
    switch (activeKey.provider) {
        case "Gemini":
            return callGemini(
                activeKey.key,
                activeKey.model || "auto",
                base64Images,
                mimeTypes,
                prompt,
                settings,
                onModelChange,
                onModelSwitch,
                signal
            );

        case "OpenAI": {
            const model = (activeKey.model || "gpt-4o-mini").replace(/^openai\//, "");
            onModelChange?.(model);
            return callOpenAI(
                activeKey.key,
                model,
                base64Images,
                mimeTypes,
                prompt,
                settings,
                signal
            );
        }

        case "OpenRouter": {
            const model = activeKey.model || "openrouter/free";
            onModelChange?.(model);
            return callOpenRouter(
                activeKey.key,
                model,
                base64Images,
                mimeTypes,
                prompt,
                settings,
                signal
            );
        }

        case "Mistral AI": {
            const model = (activeKey.model || "pixtral-12b-2409").replace(/^mistral\//, "");
            onModelChange?.(model);
            return callMistral(
                activeKey.key,
                model,
                base64Images,
                mimeTypes,
                prompt,
                settings,
                signal
            );
        }

        case "Groq Cloud": {
            const model = (activeKey.model || "llama-3.2-11b-vision-preview").replace(/^groq\//, "");
            onModelChange?.(model);
            return callGroq(
                activeKey.key,
                model,
                base64Images,
                mimeTypes,
                prompt,
                settings,
                signal
            );
        }

        default:
            throw new Error(`Unsupported provider: ${activeKey.provider}`);
    }
}

export async function generateMetadataForFile(
    options: GenerateMetadataOptions
): Promise<{
    result: ProcessingResult;
    providerUsed: string;
    nextIndex: number;
    fallbackError?: string;
}> {
    const {
        file,
        albumName,
        settings,
        promptContext,
        keyQueue,
        startIndex = 0,
        onKeyChange,
        onModelSwitch,
        signal,
    } = options;

    if (!keyQueue || keyQueue.length === 0) {
        // No API keys configured: use local stock engine
        return {
            result: buildLocalMetadata(file, settings, promptContext),
            providerUsed: "Local Stock Engine",
            nextIndex: 0,
        };
    }

    // Prepare multimodal vision payload
    let base64Images: string[] = [];
    let mimeTypes: string[] = [];
    let isTransparentPng = false;

    try {
        const payload = await prepareAssetPayload(file, albumName, settings);
        base64Images = payload.base64Images;
        mimeTypes = payload.mimeTypes;
        isTransparentPng = payload.isTransparentPng;
    } catch (err: any) {
        // Fall back to local metadata if media cannot be read
        return {
            result: buildLocalMetadata(file, settings, promptContext),
            providerUsed: "Local Stock Engine",
            nextIndex: startIndex,
            fallbackError: err?.message || "Could not read media file data",
        };
    }

    const includeContext = Boolean(settings.useMetadataContext);
    const effectiveFilename = includeContext ? (file.originalName || file.fileName) : undefined;
    const effectivePromptContext = includeContext ? promptContext : null;

    const promptOptions = {
        keywordsMin: settings.keywordsMin,
        keywordsLimit: settings.keywordsLimit,
        singleWordKeywords: settings.singleWordKeywords,
        useMetadataContext: includeContext,
        titleMin: settings.titleMin,
        titleLimit: settings.titleLimit,
        descriptionMin: settings.descriptionMin,
        descriptionLimit: settings.descriptionLimit,
        filename: effectiveFilename,
        promptContext: effectivePromptContext,
        isTransparentPng,
        isMultiFrame: settings.useMultiFrames || settings.use4FrameGrid,
    };
    const prompt = buildMetadataPrompt(promptOptions);

    let attempts = 0;
    const maxAttempts = keyQueue.length;
    const triedKeys = new Set<string>();
    let currentIndex = startIndex;
    let lastErrorMessage = "";

    while (attempts < maxAttempts) {
        const healthyKeyInfo = getNextHealthyKey(keyQueue, currentIndex, triedKeys);
        if (!healthyKeyInfo) break;

        const { activeKey, index: nextCandidateIndex } = healthyKeyInfo;
        triedKeys.add(`${activeKey.provider}:${activeKey.key.trim()}`);
        currentIndex = nextCandidateIndex;
        attempts++;

        if (onKeyChange) {
            onKeyChange(activeKey);
        }

        let lastTriedModel = activeKey.model || activeKey.provider;
        try {
            const reportModel = (model: string) => {
                lastTriedModel = model;
                if (onKeyChange) {
                    onKeyChange({ ...activeKey, model });
                }
            };
            let res = await invokeProvider(
                activeKey,
                base64Images,
                mimeTypes,
                prompt,
                settings,
                reportModel,
                onModelSwitch,
                signal
            );

            // One targeted refinement pass if the model fell short of Control Panel limits
            const issues = signal?.aborted ? [] : getMetadataRequirementIssues(res, settings);
            if (issues.length > 0) {
                try {
                    const refinedPrompt = buildRefinementPrompt({
                        ...promptOptions,
                        previousTitle: res.title,
                        previousDescription: res.description,
                        previousKeywords: splitKeywords(res.keywords),
                        issues,
                    });
                    const refinedKey = res.modelUsed
                        ? { ...activeKey, model: res.modelUsed }
                        : activeKey;
                    const refined = await invokeProvider(
                        refinedKey,
                        base64Images,
                        mimeTypes,
                        refinedPrompt,
                        settings,
                        reportModel,
                        onModelSwitch,
                        signal
                    );
                    if (scoreMetadataFit(refined, settings) > scoreMetadataFit(res, settings)) {
                        res = {
                            ...refined,
                            modelUsed: refined.modelUsed || res.modelUsed,
                        };
                    }
                } catch {
                    // Keep the valid first response if refinement fails or stop was requested
                }
            }

            markKeyHealthy(activeKey.provider, activeKey.key);

            return {
                result: res,
                providerUsed: res.modelUsed
                    ? `${activeKey.provider} • ${res.modelUsed} (Key #${activeKey.keyIndex})`
                    : `${activeKey.provider} (Key #${activeKey.keyIndex})`,
                nextIndex: currentIndex,
            };
        } catch (err: any) {
            if (signal?.aborted) {
                throw new DOMException("Generation stopped", "AbortError");
            }
            const rawMsg = err?.message || String(err);
            lastErrorMessage = rawMsg;
            const errStr = rawMsg.toLowerCase();
            console.warn(
                `[Key Rotation] Key ${activeKey.provider} #${activeKey.keyIndex} failed: ${errStr}. Rotating to next key...`
            );

            if (errStr.includes("429") || errStr.includes("rate limit") || errStr.includes("quota")) {
                markKeyRateLimited(activeKey.provider, activeKey.key, 60);
            } else if (
                errStr.includes("invalid") ||
                errStr.includes("401") ||
                errStr.includes("403") ||
                errStr.includes("unauthorized")
            ) {
                markKeyInvalid(activeKey.provider, activeKey.key);
            }

            if (attempts < maxAttempts && onModelSwitch) {
                const nextKeyInfo = getNextHealthyKey(keyQueue, currentIndex, triedKeys);
                const nextLabel = nextKeyInfo
                    ? `${nextKeyInfo.activeKey.provider} (Key #${nextKeyInfo.activeKey.keyIndex})`
                    : undefined;
                const cleanReason = rawMsg.replace(/\s+/g, " ");
                onModelSwitch({
                    provider: activeKey.provider,
                    failedModel: lastTriedModel,
                    nextModel: nextLabel,
                    reason: cleanReason.length > 80 ? `${cleanReason.slice(0, 77)}…` : cleanReason,
                });
            }

            // Continue while loop to try next key in queue
        }
    }

    // All attempted keys failed: gracefully return local fallback with the last error
    return {
        result: buildLocalMetadata(file, settings, promptContext),
        providerUsed: "Local Stock Engine",
        nextIndex: currentIndex,
        fallbackError:
            lastErrorMessage ||
            "All configured API keys are marked invalid or unavailable — test or replace them in API Keys",
    };
}
