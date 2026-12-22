// Provider constants
export const PROVIDERS = [
    { name: "Gemini", label: "Google Gemini" },
    { name: "OpenAI", label: "OpenAI ChatGPT" },
    { name: "OpenRouter", label: "OpenRouter" },
    { name: "Mistral AI", label: "Mistral AI" },
    { name: "Groq Cloud", label: "Groq Cloud" },
] as const;

export const DEFAULT_MODELS: Record<string, string> = {
    Gemini: "auto",
    OpenRouter: "openrouter/free",
    OpenAI: "gpt-4o-mini",
    "Mistral AI": "pixtral-12b-2409",
    "Groq Cloud": "llama-3.2-11b-vision-preview",
};

export const PROVIDER_KEY_URLS: Record<string, string> = {
    Gemini: "https://aistudio.google.com/app/apikey",
    OpenAI: "https://platform.openai.com/api-keys",
    OpenRouter: "https://openrouter.ai/keys",
    "Mistral AI": "https://console.mistral.ai/api-keys/",
    "Groq Cloud": "https://console.groq.com/keys",
};

export const RETIRED_GEMINI_MODEL_PATTERN = /^gemini-(1\.0|1\.5|2\.0)(-|$)/i;

export const DEFAULT_GEMINI_AUTO_MODELS = [
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-preview",
    "gemini-flash-latest",
] as const;

export const PROVIDER_MODELS: Record<string, Array<{ value: string; label: string; isFree?: boolean; isRecommended?: boolean }>> = {
    Gemini: [
        { value: "auto", label: "Auto (Rotate Live Models Automatically ⚡)", isFree: true, isRecommended: true },
        { value: "gemini-3.8-flash", label: "1. Gemini 3.8 Flash (Top Rated & Fast ⚡)", isFree: true },
        { value: "gemini-3.6-flash", label: "2. Gemini 3.6 Flash (Fast & Efficient ⚡)", isFree: true },
        { value: "gemini-3.5-flash", label: "3. Gemini 3.5 Flash (Balanced ⚡)", isFree: true },
        { value: "gemini-3.5-flash-lite", label: "4. Gemini 3.5 Flash Lite (Lightweight & Fast ⚡)", isFree: true },
        { value: "gemini-3.1-flash-preview", label: "5. Gemini 3.1 Flash Preview", isFree: true },
        { value: "gemini-3.1-pro-preview", label: "6. Gemini 3.1 Pro Preview ($ Paid 💵)", isFree: false },
        { value: "gemini-flash-latest", label: "7. Gemini Flash Latest (Always Current Alias ⚡)", isFree: true },
    ],
    OpenRouter: [
        { value: "openrouter/free", label: "Auto (OpenRouter Free Auto Vision ⚡)", isFree: true, isRecommended: true },
        { value: "google/gemini-3.8-flash", label: "1. Gemini 3.8 Flash (Top Rated & Free ⚡)", isFree: true },
        { value: "google/gemini-3.6-flash", label: "2. Gemini 3.6 Flash (Free ⚡)", isFree: true },
        { value: "google/gemini-3.1-flash-preview", label: "3. Gemini 3.1 Flash (Free ⚡)", isFree: true },
        { value: "qwen/qwen-2.5-vl-72b-instruct:free", label: "4. Qwen 2.5 VL 72B (High Performance & Free ⚡)", isFree: true },
        { value: "meta-llama/llama-3.2-90b-vision-instruct:free", label: "5. Llama 3.2 90B Vision (Free ⚡)", isFree: true },
        { value: "meta-llama/llama-3.2-11b-vision-instruct:free", label: "6. Llama 3.2 11B Vision (Fast & Free ⚡)", isFree: true },
        { value: "qwen/qwen-2-vl-7b-instruct:free", label: "7. Qwen 2 VL 7B (Free ⚡)", isFree: true },
    ],
    OpenAI: [
        { value: "gpt-4o-mini", label: "1. GPT-4o Mini Vision ($ Low Cost Paid 💵)", isFree: false, isRecommended: true },
    ],
    "Mistral AI": [
        { value: "pixtral-12b-2409", label: "1. Pixtral 12B Vision (Recommended & Free ⚡)", isFree: true, isRecommended: true },
    ],
    "Groq Cloud": [
        { value: "llama-3.2-90b-vision-preview", label: "1. Llama 3.2 90B Vision (Top Rated & Free ⚡)", isFree: true },
        { value: "llama-3.2-11b-vision-preview", label: "2. Llama 3.2 11B Vision (Fast & Free ⚡)", isFree: true, isRecommended: true },
    ],
};

/**
 * Resolves the model a provider should default to. A retired/unknown Gemini model
 * (or an empty selection) falls back to "auto" so model rotation is the default and
 * old saved picks don't leave the dropdown stuck on a model that no longer exists.
 * Other providers keep their explicit choice or fall back to their configured default.
 */
export const resolveDefaultModel = (providerName: string, model?: string): string => {
    const offered = PROVIDER_MODELS[providerName] || [];
    if (providerName === "Gemini") {
        if (!model || model === "auto") return "auto";
        const cleaned = model.replace(/^models\//, "").replace(/^google\//, "").trim();
        if (RETIRED_GEMINI_MODEL_PATTERN.test(cleaned)) return "auto";
        if (offered.some((m) => m.value === cleaned) || cleaned.startsWith("gemini-")) return cleaned;
        return "auto";
    }
    if (model && offered.some((m) => m.value === model)) return model;
    return model || DEFAULT_MODELS[providerName] || "";
};

export const API_CONSTANTS = {
    MAX_ATTEMPTS_PER_KEY: 3,
    RETRY_DELAY_MS: 10000,
    GEMINI_RATE_LIMIT_MS: 6000,
} as const;

export interface ProPack {
    name: string;
    duration: string;
    durationDays: number;
    bdt: number;
    usd: number;
    best?: boolean;
}

export const PRO_PACKS: ProPack[] = [
    { name: "Monthly", duration: "1 month", durationDays: 30, bdt: 50, usd: 0.5 },
    { name: "Quarterly", duration: "3 months", durationDays: 90, bdt: 120, usd: 1 },
    { name: "Half-Year", duration: "6 months", durationDays: 180, bdt: 250, usd: 2 },
    { name: "Full Year", duration: "12 months", durationDays: 365, bdt: 499, usd: 4, best: true },
];

export const FILE_CONSTANTS = {
    SUPPORTED_IMAGE_TYPES: ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/svg+xml"],
    SUPPORTED_VIDEO_TYPES: ["video/*"],
    SUPPORTED_VECTOR_EXTENSIONS: [".eps", ".ai", ".svg"],
    MAX_WIDTH: 1024,
    COMPRESSION_QUALITY: 0.7,
    VIDEO_SEEK_RATIO: 0.1,
    VIDEO_FRAME_COUNT: 3,
} as const;


