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
import { buildMetadataPrompt } from "./promptBuilder";
import {
    buildKeyQueue,
    fetchGeminiModels,
    getNextHealthyKey,
    markKeyRateLimited,
    markKeyInvalid,
} from "./keyRotation";
import { DEFAULT_GEMINI_AUTO_MODELS, RETIRED_GEMINI_MODEL_PATTERN } from "@/lib/constants";
import { resampleImageBlobForAI } from "@/lib/wasm/stockEngine";

/**
 * Truncates text at the last word boundary before the specified character limit.
 */
function truncateAtWord(text: string, limit: number): string {
    if (!text || text.length <= limit) return text;
    const clipped = text.slice(0, limit);
    const lastSpace = clipped.lastIndexOf(" ");
    return (lastSpace > 0 ? clipped.slice(0, lastSpace) : clipped).trimEnd();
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
    const rawTitle = String(parsed.title || "").trim();
    const titleLimit = settings.titleLimit || 100;
    const title = truncateAtWord(rawTitle, titleLimit);

    // Description processing
    const rawDesc = String(parsed.description || "").trim();
    const descLimit = settings.descriptionLimit || 100;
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

let geminiAutoModelCursor = 0;

/**
 * Resolves the ordered list of Gemini candidate models to try.
 * In "auto" mode, discovers live models from the key (cached) and rotates
 * the starting model so requests spread evenly across active models.
 */
async function getGeminiCandidateModels(apiKey: string, modelName?: string): Promise<string[]> {
    const isAuto = !modelName || modelName === "auto";
    let discovered: string[] = [];
    try {
        const live = await fetchGeminiModels(apiKey);
        discovered = live.map((m) => m.value);
    } catch {
        // Fallback to curated active default list
    }

    const pool = Array.from(
        new Set([...discovered, ...DEFAULT_GEMINI_AUTO_MODELS].filter((m) => !RETIRED_GEMINI_MODEL_PATTERN.test(m)))
    );

    if (isAuto && pool.length > 0) {
        const start = geminiAutoModelCursor % pool.length;
        geminiAutoModelCursor = (geminiAutoModelCursor + 1) % pool.length;
        return [...pool.slice(start), ...pool.slice(0, start)];
    }

    const primaryModel = normalizeGeminiModel(modelName);
    return Array.from(new Set([primaryModel, ...pool]));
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
    settings: GeneratorSettings
): Promise<ProcessingResult> {
    const candidateModels = await getGeminiCandidateModels(apiKey, modelName);

    let lastError: Error | null = null;

    for (const model of candidateModels) {
        try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
            const imageParts = base64Images.map((base64, i) => ({
                inlineData: {
                    mimeType: mimeTypes[i] || "image/jpeg",
                    data: base64,
                },
            }));

            const response = await fetch(url, {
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
            });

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
                    // Try next active model if available
                    lastError = new Error(`Gemini (${model}) ${status}: ${errText.slice(0, 120)}`);
                    continue;
                }
                throw new Error(`Gemini API error (${status}): ${errText.slice(0, 120)}`);
            }

            const data = await response.json();
            const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!text) {
                lastError = new Error(`Empty response from Gemini (${model})`);
                continue;
            }

            const result = cleanAndParseMetadataResponse(text, settings);
            result.modelUsed = model;
            return result;
        } catch (err: any) {
            if (err?.message?.includes("Invalid Gemini API key")) {
                throw err;
            }
            lastError = err;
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
    settings: GeneratorSettings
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
    settings: GeneratorSettings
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
    settings: GeneratorSettings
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
    settings: GeneratorSettings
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
            settings.titleLimit || 100
        ),
        description: truncateAtWord(
            `High resolution commercial stock photograph depicting ${subject}. Professional composition with clean ambient lighting and crisp details.`,
            settings.descriptionLimit || 100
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
}

/**
 * Master Metadata Generator with Seamless Key Rotation and Automatic Failover.
 * Rotates across enabled providers and keys in interleaved order.
 * If a key encounters rate-limiting (429) or invalid credentials (401/403),
 * it marks the key, immediately advances to the next key in the rotation, and retries.
 * If all keys fail or no keys are configured, falls back gracefully to the local engine.
 */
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
    } catch {
        // Fall back to local metadata if media cannot be read
        return {
            result: buildLocalMetadata(file, settings, promptContext),
            providerUsed: "Local Stock Engine",
            nextIndex: startIndex,
        };
    }

    const prompt = buildMetadataPrompt({
        keywordsLimit: settings.keywordsLimit,
        singleWordKeywords: settings.singleWordKeywords,
        useMetadataContext: settings.useMetadataContext,
        titleLimit: settings.titleLimit,
        descriptionLimit: settings.descriptionLimit,
        filename: file.originalName || file.fileName,
        promptContext,
        isTransparentPng,
        isMultiFrame: settings.useMultiFrames || settings.use4FrameGrid,
    });

    let attempts = 0;
    const maxAttempts = keyQueue.length;
    let currentIndex = startIndex;
    let lastErrorMessage = "";

    while (attempts < maxAttempts) {
        const healthyKeyInfo = getNextHealthyKey(keyQueue, currentIndex);
        if (!healthyKeyInfo) break;

        const { activeKey, index: nextCandidateIndex } = healthyKeyInfo;
        currentIndex = nextCandidateIndex;
        attempts++;

        if (onKeyChange) {
            onKeyChange(activeKey);
        }

        try {
            let res: ProcessingResult;
            switch (activeKey.provider) {
                case "Gemini":
                    res = await callGemini(
                        activeKey.key,
                        activeKey.model || "auto",
                        base64Images,
                        mimeTypes,
                        prompt,
                        settings
                    );
                    break;

                case "OpenAI":
                    res = await callOpenAI(
                        activeKey.key,
                        activeKey.model || "gpt-4o-mini",
                        base64Images,
                        mimeTypes,
                        prompt,
                        settings
                    );
                    break;

                case "OpenRouter":
                    res = await callOpenRouter(
                        activeKey.key,
                        activeKey.model || "openrouter/free",
                        base64Images,
                        mimeTypes,
                        prompt,
                        settings
                    );
                    break;

                case "Mistral AI":
                    res = await callMistral(
                        activeKey.key,
                        activeKey.model || "pixtral-12b-2409",
                        base64Images,
                        mimeTypes,
                        prompt,
                        settings
                    );
                    break;

                case "Groq Cloud":
                    res = await callGroq(
                        activeKey.key,
                        activeKey.model || "llama-3.2-11b-vision-preview",
                        base64Images,
                        mimeTypes,
                        prompt,
                        settings
                    );
                    break;

                default:
                    throw new Error(`Unsupported provider: ${activeKey.provider}`);
            }

            return {
                result: res,
                providerUsed: res.modelUsed
                    ? `${activeKey.provider} • ${res.modelUsed} (Key #${activeKey.keyIndex})`
                    : `${activeKey.provider} (Key #${activeKey.keyIndex})`,
                nextIndex: currentIndex,
            };
        } catch (err: any) {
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

            // Continue while loop to try next key in queue
        }
    }

    // All attempted keys failed: gracefully return local fallback with the last error
    return {
        result: buildLocalMetadata(file, settings, promptContext),
        providerUsed: "Local Stock Engine",
        nextIndex: currentIndex,
        fallbackError: lastErrorMessage || "All configured AI provider keys failed",
    };
}
