/**
 * 2026 Commercial Microstock & SEO Metadata Prompt Builder
 * Generates prompt instructions optimized for Adobe Stock, Shutterstock, Freepik, Getty/iStock.
 */

export interface PromptOptions {
    keywordsMin?: number;
    keywordsLimit: number;
    singleWordKeywords: boolean;
    useMetadataContext: boolean;
    titleMin?: number;
    titleLimit?: number;
    descriptionMin?: number;
    descriptionLimit?: number;
    filename?: string;
    promptContext?: string | null;
    isMultiFrame?: boolean;
    isTransparentPng?: boolean;
}

export interface LengthTargets {
    min: number;
    max: number;
    minWords: number;
    maxWords: number;
}

export function computeLengthTargets(
    limit: number | undefined,
    fallback = 120,
    minOverride?: number
): LengthTargets {
    const max = Math.min(Math.max(Math.round(limit || fallback), 30), 200);
    const defaultMin = Math.min(max, Math.max(Math.min(80, max), Math.round(max * 0.67)));
    const min =
        minOverride !== undefined && minOverride > 0
            ? Math.min(max, Math.max(20, Math.round(minOverride)))
            : defaultMin;
    // Average English microstock phrase word length including space is ~6 chars
    const minWords = Math.max(4, Math.round(min / 6.5));
    const maxWords = Math.max(minWords + 1, Math.round(max / 5.5));
    return { min, max, minWords, maxWords };
}

/**
 * Ignores camera/export/random filenames (e.g. IMG_1234.jpg, DSC0042.png, 8f3a1c.webp)
 * so the model never invents a wrong title from a meaningless file name.
 */
function isDescriptiveFilename(filename?: string): boolean {
    if (!filename) return false;
    const base = filename.replace(/\.[^.]+$/g, "").replace(/[-_]+/g, " ").trim();
    if (base.length < 4) return false;
    if (/^(img|dsc|pxl|pic|photo|image|screenshot|whatsapp image|vid|mov|clip|file|untitled|asset|copy)\b[\s\d()a-f-]*$/i.test(base)) {
        return false;
    }
    if (/^[\d\s()-]+$/.test(base)) return false;
    // Must contain at least one 3+ letter word that isn't just hex/digits
    const words = base.split(/\s+/).filter((w) => /^[a-zA-Z]{3,}$/.test(w));
    return words.length >= 1;
}

export function buildMetadataPrompt(options: PromptOptions): string {
    const maxKeywords = Math.min(Math.max(options.keywordsLimit || 50, 3), 50);
    const minKeywords =
        options.keywordsMin !== undefined && options.keywordsMin > 0
            ? Math.min(maxKeywords, Math.max(3, Math.round(options.keywordsMin)))
            : Math.min(maxKeywords, Math.max(3, Math.round(maxKeywords * 0.8)));
    const kwRangeText = minKeywords === maxKeywords ? `exactly ${maxKeywords}` : `between ${minKeywords} and ${maxKeywords}`;
    const keywordsInstruction = options.singleWordKeywords
        ? `Generate ${kwRangeText} unique comma-separated SINGLE-WORD keywords (every keyword must be strictly ONE word — no spaces, no multi-word phrases).`
        : `Generate ${kwRangeText} unique comma-separated keywords (prefer single words; short 2-word phrases allowed only for established stock concepts).`;

    const titleTarget = computeLengthTargets(options.titleLimit, 120, options.titleMin);
    const descTarget = computeLengthTargets(options.descriptionLimit, 120, options.descriptionMin);

    // Additional context from meaningful file name or user prompt — strictly gated by useMetadataContext
    const contextParts: string[] = [];
    if (options.useMetadataContext) {
        if (isDescriptiveFilename(options.filename)) {
            contextParts.push(`File name hint: "${options.filename}". Only use this if it matches what is actually visible in the asset.`);
        }
        if (options.promptContext && options.promptContext.trim()) {
            contextParts.push(`User context & instructions: "${options.promptContext.trim()}".`);
        }
    }
    const contextInstruction = contextParts.length > 0 ? `\n\n**CONTEXT HINTS**:\n${contextParts.join("\n")}` : "";

    // Multi-frame or sequential video frames instruction
    const multiFrameInstruction = options.isMultiFrame
        ? `**IMPORTANT: The provided images are sequential frames from a single video or split grid. Treat them as a continuous video sequence. Describe the single video content they represent, not a collage.**`
        : "Carefully inspect the actual visible content of this asset and generate commercial microstock metadata.";

    // Transparent PNG graphic instruction
    const transparentPngInstruction = options.isTransparentPng
        ? `\n**TRANSPARENT PNG ASSET**: This image is a graphic/clipart isolated on a transparent background. Explicitly state in the title and description that it is "isolated on a transparent background" or a "transparent cutout". Include relevant tags like "isolated", "transparent", "cutout", "graphic", "clipart", "element". The flat white or checkered matte is render background only — do NOT describe it as a white studio background.`
        : "";

    return `You are a senior commercial microstock metadata specialist for Adobe Stock, Shutterstock, Freepik, and Getty/iStock.

${multiFrameInstruction}${transparentPngInstruction}${contextInstruction}

**ACCURACY RULE (CRITICAL)**:
- Describe ONLY what is clearly visible in the asset. Never invent subjects, locations, events, emotions, or stories that are not visually present.
- Use clear, literal, buyer-searchable English optimized for microstock search ranking.

Generate SEO-optimized commercial metadata following these STRICT Control Panel requirements:

1. **Title** (REQUIRED LENGTH: ${titleTarget.min}–${titleTarget.max} characters, roughly ${titleTarget.minWords}–${titleTarget.maxWords} words):
- Front-load the exact main subject and action first, then add visible attributes (style, color, material, lighting, angle, setting, or background) to fill the target length naturally.
- Use a literal, descriptive commercial microstock title (NOT a poetic phrase, NOT a generic short label like "Blue background" or "Happy woman").
- Length MUST be between ${titleTarget.min} and ${titleTarget.max} characters. Do NOT write a short title under ${titleTarget.min} characters, and do NOT exceed ${titleTarget.max} characters.
- Do NOT include words like "image", "photo", "picture", "stock", or "illustration of" unless describing a specific medium/technique (e.g. "watercolor illustration", "3d render", "flat vector").
- No brand names, logos, trademarks, celebrity names, or camera specs.
- No trailing period.

2. **Description** (REQUIRED LENGTH: ${descTarget.min}–${descTarget.max} characters, roughly ${descTarget.minWords}–${descTarget.maxWords} words):
- Clear, factual commercial microstock description expanding on the subject, visual details, composition, colors, lighting, copy space (if present), and practical commercial uses.
- Length MUST be between ${descTarget.min} and ${descTarget.max} characters. Do NOT exceed ${descTarget.max} characters.

3. **Keywords** (REQUIRED COUNT: ${kwRangeText} keywords):
- ${keywordsInstruction}
- Rank by relevance: the first 10 keywords carry the highest search weight — put the exact main nouns, actions, and core visual concepts first.
- Cover: main subject, action/state, objects, setting/background, style/medium, colors, mood/concept, composition/angle, and commercial use cases.
- Use singular nouns (e.g. "car", not "cars") unless a plural is standard.
- No duplicate words, no subjective fluff ("beautiful", "awesome", "amazing", "best", "nice", "cute", "high quality"), no brand names/trademarks, and no camera/technical specs ("4k", "hd", "f/1.8", "nikon", "canon").

**OUTPUT FORMAT**:
Return ONLY a valid JSON object with exactly these 3 fields and no extra text or markdown:
{
  "title": "Your literal commercial microstock title",
  "description": "Your commercial microstock description",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}`;
}

export interface RefinementOptions extends PromptOptions {
    previousTitle: string;
    previousDescription: string;
    previousKeywords: string[];
    issues: string[];
}

export function buildRefinementPrompt(options: RefinementOptions): string {
    const titleTarget = computeLengthTargets(options.titleLimit, 120, options.titleMin);
    const descTarget = computeLengthTargets(options.descriptionLimit, 120, options.descriptionMin);
    const maxKeywords = Math.min(Math.max(options.keywordsLimit || 50, 3), 50);
    const minKeywords =
        options.keywordsMin !== undefined && options.keywordsMin > 0
            ? Math.min(maxKeywords, Math.max(3, Math.round(options.keywordsMin)))
            : Math.min(maxKeywords, Math.max(3, Math.round(maxKeywords * 0.8)));
    const kwRangeText = minKeywords === maxKeywords ? `exactly ${maxKeywords}` : `${minKeywords}–${maxKeywords}`;

    const kwRule = options.singleWordKeywords
        ? `${kwRangeText} unique single-word keywords (no spaces inside any keyword)`
        : `${kwRangeText} unique keywords`;

    return `You are revising commercial microstock metadata (Adobe Stock, Shutterstock, Freepik, Getty/iStock) for the attached asset so it strictly matches the user's Control Panel requirements and accurately depicts what is visibly shown.

**CURRENT DRAFT**:
- Title (${options.previousTitle.length} chars): "${options.previousTitle}"
- Description (${options.previousDescription.length} chars): "${options.previousDescription}"
- Keywords (${options.previousKeywords.length} count): ${JSON.stringify(options.previousKeywords)}

**PROBLEMS TO FIX**:
${options.issues.map((i) => `- ${i}`).join("\n")}

**STRICT RULES**:
1. Verify the subject directly against the attached image/frames — fix any inaccurate wording.
2. Title MUST be ${titleTarget.min}–${titleTarget.max} characters (~${titleTarget.minWords}–${titleTarget.maxWords} words). Front-load the main subject and add accurate visible details (style, colors, lighting, background, composition, setting) so it hits this length naturally without fluff or truncation. No trailing period.
3. Description MUST be ${descTarget.min}–${descTarget.max} characters (~${descTarget.minWords}–${descTarget.maxWords} words), literal and commercial.
4. Keywords MUST contain ${kwRule}, ranked with the top 10 most relevant subject nouns first, singular nouns, no duplicates, no brands, no camera specs, no subjective fluff.

Return ONLY valid JSON with no extra text:
{
  "title": "...",
  "description": "...",
  "keywords": ["..."]
}`;
}
