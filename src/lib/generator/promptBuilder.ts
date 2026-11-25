/**
 * 2026 Commercial Microstock & SEO Metadata Prompt Builder
 * Generates prompt instructions optimized for Adobe Stock, Shutterstock, Freepik, Getty/iStock.
 */

export interface PromptOptions {
    keywordsLimit: number;
    singleWordKeywords: boolean;
    useMetadataContext: boolean;
    titleLimit?: number;
    descriptionLimit?: number;
    filename?: string;
    promptContext?: string | null;
    isMultiFrame?: boolean;
    isTransparentPng?: boolean;
}

export function buildMetadataPrompt(options: PromptOptions): string {
    const targetKeywords = Math.min(Math.max(options.keywordsLimit || 50, 5), 50);
    const keywordsInstruction = options.singleWordKeywords
        ? `Generate exactly ${targetKeywords} comma-separated SINGLE-WORD keywords (each keyword must be one single word, strictly no multi-word phrases, no spaces inside a keyword).`
        : `Generate at least ${targetKeywords} comma-separated keywords (can include short 2-word phrases where relevant, maximum ${targetKeywords} tags).`;

    const minTitleLen = options.titleLimit ? Math.min(Math.max(options.titleLimit, 40), 100) : 70;
    const maxTitleLen = options.titleLimit || 100;

    const minDescLen = options.descriptionLimit ? Math.min(Math.max(options.descriptionLimit, 40), 100) : 80;
    const maxDescLen = options.descriptionLimit || 100;

    // Additional context from file name or user prompt
    const contextParts: string[] = [];
    if (options.useMetadataContext && options.filename) {
        contextParts.push(`File name: "${options.filename}". Use this subject hint to inform metadata.`);
    }
    if (options.promptContext && options.promptContext.trim()) {
        contextParts.push(`User context & instructions: "${options.promptContext.trim()}".`);
    }
    const contextInstruction = contextParts.length > 0 ? `\n\n**CONTEXT HINTS**:\n${contextParts.join("\n")}` : "";

    // Multi-frame or sequential video frames instruction
    const multiFrameInstruction = options.isMultiFrame
        ? `**IMPORTANT: The provided images are sequential frames from a single video or split grid. Treat them as a continuous video sequence. Describe the single video content they represent, not a collage.**`
        : "Analyze this image and generate commercial stock metadata.";

    // Transparent PNG graphic instruction
    const transparentPngInstruction = options.isTransparentPng
        ? `\n**TRANSPARENT PNG ASSET**: This image is a graphic/clipart isolated on a transparent background. Explicitly state in the title and description that it is "isolated on a transparent background" or a "transparent cutout". Include relevant tags like "isolated", "transparent background", "cutout", "graphic", "clipart", "design element". The flat white or checkered matte is render background only — do NOT describe it as a white studio background.`
        : "";

    return `You are a world-class commercial stock metadata specialist for Adobe Stock, Freepik, and Shutterstock.

${multiFrameInstruction}${transparentPngInstruction}${contextInstruction}

Generate SEO-optimized commercial metadata following these strict rules:

1. **Title**:
- Descriptive, commercial, natural sentence answering Who, What, Where, When, Why.
- Front-load primary subject keywords.
- Must be between ${minTitleLen} and ${maxTitleLen} characters. Do NOT exceed ${maxTitleLen} characters.
- Avoid generic words like "image", "photo", "picture" unless specifying a technique.
- Avoid brand names and trademarks (e.g. use "smartphone", not "iPhone").

2. **Description**:
- Clear, commercial stock description detailing the subject, composition, lighting, colors, and potential uses.
- Target ${minDescLen} to ${maxDescLen} characters. Do NOT exceed ${maxDescLen} characters.

3. **Keywords**:
- ${keywordsInstruction}
- The first 10 keywords are the most critical — place the most relevant, high-intent keywords first.
- Re-inforce the main nouns from the title.
- Use singular forms (e.g. "car", not "cars").
- Strictly avoid subjective buzzwords ("beautiful", "awesome", "best", "cute").
- Strictly avoid camera technical data (e.g. "f/1.8", "4k", "nikon").

**OUTPUT FORMAT**:
You must return ONLY a valid JSON object with exactly these 3 fields and no surrounding text or markdown formatting outside the JSON:
{
  "title": "Your commercial title here",
  "description": "Your comprehensive description here",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}`;
}
