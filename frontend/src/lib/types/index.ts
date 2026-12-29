// Core metadata types
export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface FileMetadata {
    id: string;
    title: string;
    description: string;
    keywords: string;
}

export interface FileWithMetadata {
    id: string;
    file?: Blob | File;
    thumbnail?: Blob | File;
    fileName: string;
    /** Original upload name. Set when the stored file was converted (EPS/AI -> JPG). */
    originalName?: string;
    filePath?: string;
    preview?: string;
    type: "image" | "video";
    title: string;
    description: string;
    keywords: string;
}

export interface Album {
    name: string;
    created: number;
    updated: number;
    settings: GeneratorSettings;
    fileCount: number;
    completedCount: number;
    folderPath?: string;
    /** Source folder whose contents this album is bound to (single folder per album). */
    sourceFolder?: string;
    csvData?: string;
    previews?: string[];
}

export interface ExifCacheEntry {
    /** Fingerprint of the uploaded file (name + size + lastModified). */
    key: string;
    title: string;
    description: string;
    keywords: string;
    updated: number;
}

export interface StoredFile {
    id: string;
    albumName: string;
    fileName: string;
    /** Original upload name. Set when the stored file was converted (EPS/AI -> JPG). */
    originalName?: string;
    filePath?: string;
    file?: Blob | File;
    thumbnail?: Blob | File;
    metadata: FileMetadata;
    type: "image" | "video";
    preview?: string;
}

export interface ApiKey {
    id: string;
    key: string;
    gmail?: string;
}

export interface ProviderSettings {
    name: string;
    enabled: boolean;
    keys: ApiKey[];
    defaultModel?: string;
}

export interface GeneratorDefaults {
    name: "generator_defaults";
    settings: GeneratorSettings;
}

/**
 * Browser-local bookkeeping for API keys.
 * Keeps un-saved edits around until the user presses Save Changes, and records
 * whether this browser has ever confirmed the account's stored keys.
 */
export interface ApiKeysLocalState {
    name: "api_keys_state";
    /** Work-in-progress edits, held locally until Save Changes. */
    draft?: ProviderSettings[];
    /** Set once this browser has read or written the account's saved keys. */
    syncedAt?: number;
}

/**
 * Remembers the model that last produced a successful generation per provider,
 * so the next call auto-selects it before falling back through model rotation.
 */
export interface ModelMemory {
    name: "model_memory";
    /** provider name -> last working model id */
    models: Record<string, string>;
}

// Settings types
export interface GeneratorSettings {
    useMetadataContext: boolean;
    useMultiFrames: boolean;
    use4FrameGrid: boolean;
    singleWordKeywords: boolean;
    titleMin?: number;
    titleLimit: number;
    descriptionMin?: number;
    descriptionLimit: number;
    keywordsMin?: number;
    keywordsLimit: number;
}

// Generation state
export type GenerationState = 'idle' | 'running' | 'paused' | 'completed' | 'stopped';

export interface GenerationProgress {
    state: GenerationState;
    current: number;
    total: number;
    canResume: boolean;
}

export interface ProcessingResult {
    title: string;
    description: string;
    keywords: string;
    /** Set by providers that support in-call model rotation so callers can remember the model that actually worked. */
    modelUsed?: string;
}

export interface ActiveKey {
    provider: string;
    key: string;
    keyIndex: number;
    model?: string;
}

export interface GenerationOptions {
    useMetadataContext?: boolean;
    useMultiFrames?: boolean;
    use4FrameGrid?: boolean;
    singleWordKeywords?: boolean;
    filename?: string;
    keywordsMin?: number;
    keywordsLimit?: number;
    titleMin?: number;
    titleLimit?: number;
    descriptionMin?: number;
    descriptionLimit?: number;
    imageMimeTypes?: string[];
    isTransparentPng?: boolean;
    onModelChange?: (model: string) => void;
    /** Model to try first when the caller selected auto-rotation (providers that rotate only). */
    preferredModel?: string;
}

export interface ProviderStats {
    totalProviders: number;
    totalKeys: number;
    breakdown: Array<{ provider: string; keyCount: number }>;
}

export interface StorageStats {
    totalFiles: number;
    filesWithBlobs: number;
    totalSize: number;
    formattedSize: string;
}

// User tier types
export type UserTier = 'free' | 'pro';

export interface UserProfile {
    userId: string;
    email: string;
    name: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    division?: string;
    city?: string;
    address?: string;
    image?: string;
    tier: UserTier;
    tierExpiresAt?: number;
    isAdmin: boolean;
    isBlocked?: boolean;
    blockReason?: string;
    blockDays?: number;
    blockedUntil?: number;
    hasSeenProModal?: boolean;
    hasSeenFreeModal?: boolean;
    ipAddress?: string;
    macAddress?: string;
    deviceInfo?: string;
    networkConsent?: boolean;
    limits?: {
        maxRequests: number;
        maxImagesPerAlbum: number;
        maxAlbums: number;
    };
    createdAt: number;
    updatedAt: number;
}

export interface TierLimits {
    maxImagesPerAlbum: number;
    maxAlbums: number;
    providers: string[];
    keyLimits: Record<string, number>;
}

export const TIER_LIMITS: Record<UserTier, TierLimits> = {
    free: {
        maxImagesPerAlbum: 100,
        maxAlbums: 5,
        providers: ["Gemini"],
        keyLimits: { Gemini: 3 },
    },
    pro: {
        maxImagesPerAlbum: 500,
        maxAlbums: 100,
        providers: ["Gemini", "OpenAI", "OpenRouter", "Mistral AI", "Groq Cloud"],
        keyLimits: { Gemini: 10, OpenAI: 10, OpenRouter: 10, "Mistral AI": 10, "Groq Cloud": 10 },
    },
};

// Payment types
export type PaymentMethod = 'bKash' | 'Nagad' | 'uPay' | 'Rocket' | 'Binance' | 'BSC';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';
export type PaymentCurrency = 'BDT' | 'USD';

export interface PaymentRecord {
    id: string;
    userId: string;
    userEmail: string;
    userName: string;
    pack: string;
    amount: number;
    currency: PaymentCurrency;
    method: PaymentMethod;
    senderPhone?: string;
    senderEmail: string;
    transactionId?: string;
    screenshotUrl?: string;
    status: PaymentStatus;
    createdAt: number;
    approvedAt?: number;
}

// Rate limit types
export interface RateLimitConfig {
    /** Max requests allowed in the window */
    maxRequests: number;
    /** Window duration in milliseconds */
    windowMs: number;
}

export interface RateLimitState {
    /** Number of requests used in the current window */
    used: number;
    /** Maximum requests allowed */
    limit: number;
    /** When the current window resets (epoch ms) */
    resetsAt: number;
    /** Whether the request is allowed */
    allowed: boolean;
}

export const RATE_LIMITS: Record<UserTier, RateLimitConfig> = {
    free: {
        maxRequests: 100,
        windowMs: 60 * 60 * 1000, // 1 hour
    },
    pro: {
        maxRequests: 200,
        windowMs: 60 * 60 * 1000, // 1 hour
    },
};
