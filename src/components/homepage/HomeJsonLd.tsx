const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://metastocker.com").replace(/\/+$/, "");

const JSON_LD = [
    {
        "@context": "https://schema.org",
        "@type": "Organization",
        "name": "Meta Stocker",
        "url": SITE_URL,
        "logo": `${SITE_URL}/icon.svg`,
        "image": `${SITE_URL}/logo.png`,
    },
    {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        "name": "Meta Stocker",
        "url": SITE_URL,
        "image": `${SITE_URL}/logo.png`,
        "applicationCategory": "MultimediaApplication",
        "operatingSystem": "All",
        "description": "AI-powered stock metadata generator supporting simultaneous multi-provider API keys (Gemini, OpenAI, Claude, OpenRouter, Groq) for Images, EPS Vectors, and Video clips with 1-click CSV export.",
        "offers": {
            "@type": "Offer",
            "price": "0",
            "priceCurrency": "USD",
        },
        "featureList": [
            "Use multiple provider API keys simultaneously",
            "Rolling AI key rotation and rate limit load balancing",
            "CSV import and export for Images, EPS Vectors, and Video footage",
            "Adobe Stock, Shutterstock, Freepik, Getty Images CSV support",
            "100% Local IndexedDB browser privacy",
        ],
    },
];

export default function HomeJsonLd() {
    return (
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
    );
}
