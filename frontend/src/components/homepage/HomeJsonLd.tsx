import {
    SITE_URL,
    SITE_NAME,
    SITE_ALTERNATE_NAMES,
    SITE_DESCRIPTION,
    SITE_SAME_AS,
    SITE_AUTHOR,
    CONTACT_EMAIL,
    FOUNDER_WEBSITE_URL,
} from "@/lib/config/site";

const JSON_LD = [
    {
        "@context": "https://schema.org",
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        "name": SITE_NAME,
        "alternateName": SITE_ALTERNATE_NAMES,
        "url": `${SITE_URL}/`,
        "description": SITE_DESCRIPTION,
        "inLanguage": "en",
        "publisher": {
            "@id": `${SITE_URL}/#organization`,
        },
    },
    {
        "@context": "https://schema.org",
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        "name": SITE_NAME,
        "alternateName": SITE_ALTERNATE_NAMES,
        "url": `${SITE_URL}/`,
        "logo": {
            "@type": "ImageObject",
            "url": `${SITE_URL}/logo.png`,
        },
        "image": `${SITE_URL}/logo.png`,
        "email": CONTACT_EMAIL,
        "sameAs": SITE_SAME_AS,
        "contactPoint": [
            {
                "@type": "ContactPoint",
                "contactType": "customer support",
                "email": CONTACT_EMAIL,
                "url": `${SITE_URL}/support`,
                "availableLanguage": ["English"],
            },
        ],
        "founder": {
            "@type": "Person",
            "name": SITE_AUTHOR.name,
            "url": FOUNDER_WEBSITE_URL,
        },
    },
    {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        "@id": `${SITE_URL}/#app`,
        "name": SITE_NAME,
        "alternateName": SITE_ALTERNATE_NAMES,
        "url": `${SITE_URL}/`,
        "image": `${SITE_URL}/logo.png`,
        "applicationCategory": "MultimediaApplication",
        "operatingSystem": "All",
        "browserRequirements": "Requires JavaScript. Modern browsers supported.",
        "description": SITE_DESCRIPTION,
        "publisher": {
            "@id": `${SITE_URL}/#organization`,
        },
        "author": {
            "@type": "Person",
            "name": SITE_AUTHOR.name,
            "url": SITE_AUTHOR.url,
            "sameAs": SITE_AUTHOR.sameAs,
        },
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
