/**
 * Curated stock-content prompt library.
 *
 * Each entry is a ready-to-use generation brief tuned for commercial stock
 * marketplaces (Adobe Stock, Shutterstock, Freepik, Getty Images).
 */

export type PromptCategoryId =
    | "commercial"
    | "flat-vector"
    | "3d-renders"
    | "backgrounds"
    | "seasonal";

export interface PromptCategory {
    id: PromptCategoryId;
    label: string;
    shortLabel: string;
    description: string;
}

export interface StockPrompt {
    id: string;
    title: string;
    category: PromptCategoryId;
    /** Topic pills used by the library filter. */
    topics: string[];
    summary: string;
    prompt: string;
}

export const PROMPT_CATEGORIES: PromptCategory[] = [
    {
        id: "commercial",
        label: "Commercial Photography",
        shortLabel: "Photography",
        description: "Editorial, product, and lifestyle imagery for commercial licensing.",
    },
    {
        id: "flat-vector",
        label: "Flat Vector Illustrations",
        shortLabel: "Flat Vectors",
        description: "Clean scalable artwork for web, print, and marketing design.",
    },
    {
        id: "3d-renders",
        label: "3D Renders",
        shortLabel: "3D Renders",
        description: "Dimensionally lit CG assets with studio-quality materials.",
    },
    {
        id: "backgrounds",
        label: "Backgrounds & Textures",
        shortLabel: "Backgrounds",
        description: "Seamless backdrops, surfaces, and abstract design fills.",
    },
    {
        id: "seasonal",
        label: "Seasonal/Holidays",
        shortLabel: "Seasonal",
        description: "Timely campaigns for holidays, seasons, and celebrations.",
    },
];

export const STOCK_PROMPTS: StockPrompt[] = [
    // ── Commercial Photography ──────────────────────────────────────────────
    {
        id: "commercial-product-studio",
        title: "Premium Product Hero on Seamless Backdrop",
        category: "commercial",
        topics: ["Product", "Studio", "Business"],
        summary: "Clean e-commerce hero shot with soft gradient light and reflection.",
        prompt:
            "Professional studio product photograph of a matte ceramic skincare bottle standing on a pale stone plinth, single soft key light from the upper left, gentle reflected fill, subtle floor shadow, seamless warm off-white backdrop, shallow depth of field, crisp label detail, no text, no logos, commercial advertising style, 3:2 horizontal composition with generous negative space on the right for copy.",
    },
    {
        id: "commercial-office-team",
        title: "Collaborative Business Team in Modern Office",
        category: "commercial",
        topics: ["People", "Business", "Lifestyle"],
        summary: "Authentic workplace collaboration in a bright glass-walled office.",
        prompt:
            "Candid commercial photograph of a diverse team of four professionals collaborating around a tablet in a sunlit modern glass office, natural window light, genuine expressions, smart casual clothing, plants and blurred city skyline in background, warm neutral color grade, editorial corporate photography, no visible brand logos, medium-wide framing, realistic skin texture.",
    },
    {
        id: "commercial-food-overhead",
        title: "Overhead Gourmet Food Flat Lay",
        category: "commercial",
        topics: ["Food", "Lifestyle", "Studio"],
        summary: "Appetizing flat lay with natural props and directional daylight.",
        prompt:
            "Overhead flat lay food photograph of a rustic bowl of fresh pasta with tomato and basil on a weathered oak table, scattered cherry tomatoes, olive oil drizzle, linen napkin, antique fork, soft directional daylight from the left, natural color grading, shallow shadows, food magazine styling, no hands, no text, square composition.",
    },
    {
        id: "commercial-fitness",
        title: "Athlete Training in Sunlit Gym",
        category: "commercial",
        topics: ["People", "Lifestyle", "Nature"],
        summary: "High-energy fitness campaign image with dramatic side lighting.",
        prompt:
            "Commercial sports photograph of a fit young woman performing a kettlebell lift in a bright industrial gym, dramatic side lighting, subtle motion blur on the hands, determined expression, concrete walls and rubber flooring, cool blue-gray tones with warm skin highlights, authentic athletic apparel without logos, vertical 4:5 composition suitable for social advertising.",
    },
    {
        id: "commercial-architecture",
        title: "Minimal Architecture with Golden Hour Light",
        category: "commercial",
        topics: ["Nature", "Business", "Abstract"],
        summary: "Clean architectural exterior with long shadows and graphic geometry.",
        prompt:
            "Fine-art architectural photograph of a minimalist concrete building facade with repeating geometric windows at golden hour, long diagonal shadows, warm amber light against cool blue sky, single small figure for scale, ultra-clean lines, no signage, no people close-up, wide-angle lens with corrected verticals, high dynamic range, horizontal composition.",
    },
    {
        id: "commercial-travel",
        title: "Travel Lifestyle at Coastal Cliff",
        category: "commercial",
        topics: ["People", "Nature", "Lifestyle"],
        summary: "Aspirational travel imagery with natural sunlight and open sky.",
        prompt:
            "Editorial travel photograph of a solo traveler in a linen shirt standing on a coastal cliff overlooking a turquoise sea, late afternoon sun, light breeze in the hair, weathered grass in foreground, expansive sky with soft clouds, vibrant yet natural color, cinematic wide composition, no text, no recognizable landmarks, authentic lifestyle campaign aesthetic.",
    },

    // ── Flat Vector Illustrations ───────────────────────────────────────────
    {
        id: "vector-fintech-dashboard",
        title: "Fintech Dashboard Vector Concept",
        category: "flat-vector",
        topics: ["Technology", "Business", "Abstract"],
        summary: "Modern flat vector for fintech UI, analytics, and app onboarding.",
        prompt:
            "Flat vector illustration of a financial analytics dashboard on a floating device, clean geometric shapes, layered bar charts and rising line graph, indigo and teal palette with soft coral accents, thin consistent strokes, subtle drop shadows, isolated on transparent background, pixel-perfect alignment, no text, no brand marks, scalable editorial style for a technology blog hero.",
    },
    {
        id: "vector-remote-work",
        title: "Remote Work from Home Vector Scene",
        category: "flat-vector",
        topics: ["People", "Business", "Technology"],
        summary: "Friendly character scene for remote work and SaaS onboarding.",
        prompt:
            "Flat vector illustration of a person working remotely from a bright home desk with laptop, plant, coffee cup and video-call bubbles, rounded organic characters, warm pastel palette with navy accents, simple three-quarter view, soft ambient shadow, clean edges, no text, isolated on white background, modern SaaS onboarding illustration style.",
    },
    {
        id: "vector-eco-energy",
        title: "Renewable Energy Flat Infographic",
        category: "flat-vector",
        topics: ["Nature", "Technology", "Abstract"],
        summary: "Eco-friendly vector set with solar, wind, and leaf motifs.",
        prompt:
            "Flat vector infographic composition showing solar panels, wind turbine and green leaves connected by flowing arrow paths, eco green and sky blue palette, consistent 2px outlines, geometric grid-based construction, balanced negative space, no text or numbers, isolated on transparent background, suitable for sustainability presentation slides.",
    },
    {
        id: "vector-medical-team",
        title: "Healthcare Professionals Vector Set",
        category: "flat-vector",
        topics: ["People", "Business", "Nature"],
        summary: "Inclusive medical characters for clinics and health apps.",
        prompt:
            "Flat vector illustration set of four diverse healthcare professionals in scrubs with stethoscope, clipboard, mask and tablet, friendly simplified faces, rounded shapes, calm teal and white palette with soft peach skin tones, matching stroke weight, individual characters evenly spaced on a transparent background, no text, no logos, clean medical app icon style.",
    },
    {
        id: "vector-ecommerce-delivery",
        title: "E-commerce Delivery Vector Journey",
        category: "flat-vector",
        topics: ["Product", "Business", "Technology"],
        summary: "Step-by-step parcel delivery concept for logistics products.",
        prompt:
            "Flat vector illustration of an e-commerce delivery journey with parcel box, delivery van, route pin and doorstep package, playful rounded geometry, orange and slate-blue color scheme, subtle long shadows, left-to-right visual flow, no labels or letters, transparent background, crisp scalable shapes for website hero graphics.",
    },
    {
        id: "vector-creative-workspace",
        title: "Designer Workspace Vector Flat Lay",
        category: "flat-vector",
        topics: ["Abstract", "Technology", "Lifestyle"],
        summary: "Top-down creative tools composition for design-focused content.",
        prompt:
            "Flat vector top-down illustration of a designer desk with tablet, stylus, color swatches, sketch pad and coffee mug, arranged in a neat grid, muted lavender and sand palette with bright accent colors, soft geometric shadows, no text, no readable UI, isolated on transparent background, modern editorial flat-lay vector style.",
    },

    // ── 3D Renders ───────────────────────────────────────────────────────────
    {
        id: "3d-glass-abstract",
        title: "Iridescent Glass Abstract 3D Render",
        category: "3d-renders",
        topics: ["Abstract", "Technology", "Background"],
        summary: "Glossy translucent sculpture with prismatic studio reflections.",
        prompt:
            "High-end 3D render of an abstract iridescent glass ribbon sculpture twisting in mid-air, physically based materials, subtle chromatic dispersion, soft studio lighting with rim highlights, pale lavender-to-cyan gradient background, clean shadows, octane-style ray tracing, centered composition, no text, no logos, ultra-detailed 4k product visualization.",
    },
    {
        id: "3d-app-icon",
        title: "Glossy 3D App Icon Render",
        category: "3d-renders",
        topics: ["Technology", "Product", "Abstract"],
        summary: "Rounded app-icon block with soft clay-material shading.",
        prompt:
            "3D rendered rounded-square app icon tile floating above a soft pastel plinth, smooth clay and glossy hybrid material, gentle gradient from violet to blue, ambient occlusion, soft contact shadow, studio softbox lighting, clean centered isometric view, no letters or symbols, transparent background, modern mobile app store aesthetic.",
    },
    {
        id: "3d-product-mockup",
        title: "Minimal Cosmetic Bottle 3D Mockup",
        category: "3d-renders",
        topics: ["Product", "Studio", "Business"],
        summary: "Neutral packaging mockup with realistic reflections and shadow.",
        prompt:
            "Photorealistic 3D product mockup of an unbranded frosted glass cosmetic pump bottle on a smooth cream cyclorama, soft daylight key light, delicate reflections, subtle condensation detail, warm neutral palette, shallow shadow, centered vertical composition with empty space for labeling, no text, no brand, high-resolution commercial render.",
    },
    {
        id: "3d-isometric-city",
        title: "Isometric Smart City 3D Illustration",
        category: "3d-renders",
        topics: ["Technology", "Business", "Abstract"],
        summary: "Compact isometric city block for tech and urban content.",
        prompt:
            "Isometric 3D render of a miniature smart city block with simplified buildings, trees, tiny cars and connected network nodes, soft clay materials in mint, white and coral, gentle ambient lighting, clean orthographic camera, subtle ground shadow, no signage, no text, isolated on pale background, perfect for technology article thumbnails.",
    },
    {
        id: "3d-metallic-typography",
        title: "Chrome Liquid Typography 3D Render",
        category: "3d-renders",
        topics: ["Abstract", "Background", "Technology"],
        summary: "Liquid chrome shapes with reflective studio environment.",
        prompt:
            "3D render of abstract liquid chrome forms and inflated metallic tubes floating against a deep midnight-blue background, mirror-polished reflections, soft area lights, subtle color fringing, dark dramatic mood with cyan rim highlights, high contrast, centered composition, no readable letters, no logos, futuristic advertising visual.",
    },
    {
        id: "3d-toy-character",
        title: "Cute 3D Mascot Character Render",
        category: "3d-renders",
        topics: ["People", "Abstract", "Product"],
        summary: "Friendly rounded mascot for playful brand campaigns.",
        prompt:
            "3D render of a cute abstract mascot character with a rounded body, glossy eyes and soft matte pastel-yellow material, friendly pose waving one hand, soft studio lighting with gentle contact shadow, pale mint background, Pixar-like appeal without resembling any existing character, centered full-body composition, no text, high-quality character design render.",
    },

    // ── Backgrounds & Textures ───────────────────────────────────────────────
    {
        id: "bg-soft-gradient",
        title: "Soft Mesh Gradient Background",
        category: "backgrounds",
        topics: ["Background", "Abstract", "Technology"],
        summary: "Seamless mesh gradient for product and UI backdrops.",
        prompt:
            "High-resolution seamless mesh gradient background blending peach, lavender and sky blue with soft organic transitions, subtle film grain, no hard edges, no objects, even lighting, minimal editorial design aesthetic, wide 16:9 composition with clean central area for text overlay, tileable texture.",
    },
    {
        id: "bg-watercolor-paper",
        title: "Watercolor Paper Texture",
        category: "backgrounds",
        topics: ["Background", "Nature", "Abstract"],
        summary: "Fine art paper grain with delicate washed pigment blooms.",
        prompt:
            "Seamless watercolor paper texture with subtle cold-press grain, faint indigo and blush pigment blooms bleeding softly into each other, natural fiber detail, neutral warm-white base, even diffuse lighting, no objects or text, flat-lay scan aesthetic, tileable high-resolution background for stationery design.",
    },
    {
        id: "bg-concrete-wall",
        title: "Weathered Concrete Wall Texture",
        category: "backgrounds",
        topics: ["Background", "Abstract", "Business"],
        summary: "Urban concrete surface with realistic patina and micro-detail.",
        prompt:
            "Seamless photorealistic texture of a weathered light-gray concrete wall, fine cracks, subtle water stains and natural aggregate speckles, soft even daylight, neutral color temperature, straight-on flat perspective, no graffiti, no text, no fixtures, tileable surface scan for architectural visualization.",
    },
    {
        id: "bg-tropical-leaves",
        title: "Tropical Foliage Flat Lay Background",
        category: "backgrounds",
        topics: ["Background", "Nature", "Seasonal"],
        summary: "Botanical flat lay with deep greens and soft shadows.",
        prompt:
            "Overhead flat lay background of assorted tropical leaves arranged edge to edge, monstera, palm and fern shapes, deep emerald and sage greens with natural variation, soft directional daylight and gentle shadows, organic negative spaces, saturated but realistic color, no flowers or objects, seamless botanical texture for summer designs.",
    },
    {
        id: "bg-neon-grid",
        title: "Futuristic Neon Grid Background",
        category: "backgrounds",
        topics: ["Background", "Technology", "Abstract"],
        summary: "Retro-futuristic perspective grid with subtle glow.",
        prompt:
            "Futuristic dark background with a receding neon grid in perspective, thin cyan and magenta lines fading into a deep navy horizon, subtle atmospheric haze and bloom, clean symmetry, no objects, no text, high-contrast sci-fi game or technology presentation backdrop, wide horizontal composition.",
    },
    {
        id: "bg-linen-fabric",
        title: "Natural Linen Fabric Texture",
        category: "backgrounds",
        topics: ["Background", "Product", "Nature"],
        summary: "Organic woven linen with soft folds for product flat lays.",
        prompt:
            "Seamless natural linen fabric texture in warm oatmeal beige, visible woven threads, gentle soft folds and wrinkles, diffuse window light, realistic fiber micro-detail, neutral shadows, no props or text, top-down view, tileable high-resolution textile background for product photography composites.",
    },

    // ── Seasonal / Holidays ──────────────────────────────────────────────────
    {
        id: "season-christmas-flatlay",
        title: "Christmas Flat Lay with Pine and Ornaments",
        category: "seasonal",
        topics: ["Seasonal", "Product", "Background"],
        summary: "Warm festive flat lay with classic red-and-green palette.",
        prompt:
            "Overhead Christmas flat lay on a dark wooden table with pine branches, matte red baubles, gold ribbon, wrapped gift boxes and a linen napkin, warm candlelight glow, rich red and forest-green palette, subtle shadows, elegant commercial styling, no text, no brand marks, square composition with clear center space for greeting copy.",
    },
    {
        id: "season-autumn-harvest",
        title: "Autumn Harvest Lifestyle Scene",
        category: "seasonal",
        topics: ["Seasonal", "Nature", "Food"],
        summary: "Cozy autumn still life with pumpkins and warm sunlight.",
        prompt:
            "Cozy autumn harvest still life photograph of pumpkins, dried wheat, apples and a plaid blanket on a rustic wooden table, warm golden-hour sunlight streaming from the side, shallow depth of field, amber and burnt-orange palette, soft bokeh leaves in background, no text, editorial seasonal campaign image, horizontal composition.",
    },
    {
        id: "season-summer-beach",
        title: "Summer Beach Lifestyle Hero",
        category: "seasonal",
        topics: ["Seasonal", "Nature", "People"],
        summary: "Bright summer campaign with sand, surf and clear sky.",
        prompt:
            "Bright summer lifestyle photograph of a beach towel, straw hat, sunglasses and tropical drink on golden sand with turquoise ocean and clear blue sky in the background, midday sun with gentle lens flare, vibrant natural colors, clean central space for copy, no people close-up, no logos, wide horizontal travel campaign composition.",
    },
    {
        id: "season-halloween",
        title: "Playful Halloween Night Illustration",
        category: "seasonal",
        topics: ["Seasonal", "Abstract", "Background"],
        summary: "Friendly Halloween scene with pumpkins and moonlit sky.",
        prompt:
            "Flat vector Halloween illustration with smiling carved pumpkins, a friendly ghost, bats and a crescent moon against a deep purple night sky, orange and violet palette, rounded friendly shapes, subtle glowing lantern light, no text, transparent background, suitable for greeting cards and social campaigns.",
    },
    {
        id: "season-valentine",
        title: "Valentine's Day Gift Flat Lay",
        category: "seasonal",
        topics: ["Seasonal", "Product", "Lifestyle"],
        summary: "Romantic gift composition with roses and soft pink tones.",
        prompt:
            "Elegant Valentine's Day flat lay with a small wrapped gift box, single red rose petals, satin ribbon and a blank greeting card on a blush pink surface, soft diffused daylight, delicate shadows, romantic rose and cream palette, no readable text, luxury stationery styling, square composition for social media.",
    },
    {
        id: "season-newyear",
        title: "New Year Celebration 3D Scene",
        category: "seasonal",
        topics: ["Seasonal", "3D", "Background"],
        summary: "Festive 3D countdown scene with metallic balloons.",
        prompt:
            "Festive 3D render of metallic gold balloons, confetti ribbons and a sleek blank countdown clock floating on a deep navy backdrop, soft studio lighting with warm golden highlights, glossy reflective materials, gentle motion and floating particles, no text or numbers, celebratory modern campaign visual, wide composition.",
    },
];

/** All topic pills available in the library, in display order. */
export const PROMPT_TOPICS = Array.from(
    new Set(STOCK_PROMPTS.flatMap((prompt) => prompt.topics))
).sort((a, b) => a.localeCompare(b));
