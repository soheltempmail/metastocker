import Head from "next/head";
import HomeNavbar from "@/components/navbar/HomeNavbar";
import HomeContent from "@/components/homepage";
import { SITE_URL, SITE_NAME, SITE_AUTHOR } from "@/lib/config/site";

const PAGE_TITLE = "Meta Stocker — Free AI Stock Metadata Generator for Adobe Stock & Shutterstock";
const PAGE_DESCRIPTION =
  "Generate commercial titles, descriptions, and 50 keywords for stock photos, EPS vectors, and videos with AI. Export CSV for Adobe Stock, Shutterstock, and Freepik. Free, private, in your browser.";
const PAGE_KEYWORDS =
  "AI stock metadata generator, stock photography keywords, Adobe Stock CSV generator, Shutterstock metadata tool, Freepik keywords, EPS vector metadata, stock video keywords, keyword generator, Meta Stocker";

const FAQ = [
  {
    question: "What is Meta Stocker?",
    answer:
      "Meta Stocker is a free, browser-based AI metadata generator for stock contributors. It creates commercial titles, descriptions, and up to 50 keywords for stock photos, EPS vectors, and videos, then exports ready-to-upload CSV files for Adobe Stock, Shutterstock, Freepik, and Getty Images.",
  },
  {
    question: "Is Meta Stocker free to use?",
    answer:
      "Yes. Meta Stocker has no subscription fee and no forced sign-in. You bring your own API keys from Gemini, OpenAI, Claude, OpenRouter, or Groq, and the tool rotates them across providers so you do not hit rate limits.",
  },
  {
    question: "Which file formats does Meta Stocker support?",
    answer:
      "Meta Stocker supports JPG, PNG, and WebP images, EPS, AI, and SVG vector files, and MP4 and MOV video clips. You can upload single files or whole folders in one batch.",
  },
  {
    question: "Where are my images and API keys stored?",
    answer:
      "Your files, albums, and API keys stay in your own browser using IndexedDB and OPFS. Image hashing, perceptual deduplication, and thumbnail processing also run locally on your device. Nothing is uploaded to a Meta Stocker server.",
  },
  {
    question: "Can I export metadata for Adobe Stock and Shutterstock?",
    answer:
      "Yes. Meta Stocker generates CSV files with the column layout each agency expects, including custom keyword counts and single-word rules, so you can upload the file directly to Adobe Stock, Shutterstock, Freepik, or Getty Images.",
  },
];

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": `${SITE_URL}/#faq`,
  mainEntity: FAQ.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

/**
 * Statically generated (SSG) SEO home page for instant first-byte delivery and crawler indexing.
 */
export default function StaticHomePage() {
  return (
    <>
      <Head>
        <title>{PAGE_TITLE}</title>
        <meta name="description" content={PAGE_DESCRIPTION} />
        <meta name="keywords" content={PAGE_KEYWORDS} />
        <meta name="author" content={SITE_NAME} />
        <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
        <meta name="theme-color" content="#0d1512" />
        <link rel="canonical" href={`${SITE_URL}/`} />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={SITE_NAME} />
        <meta property="og:locale" content="en_US" />
        <meta property="og:title" content={PAGE_TITLE} />
        <meta property="og:description" content={PAGE_DESCRIPTION} />
        <meta property="og:url" content={`${SITE_URL}/`} />
        <meta property="og:image" content={`${SITE_URL}/logo.png`} />
        <meta property="og:image:width" content="512" />
        <meta property="og:image:height" content="512" />
        <meta property="og:image:alt" content={`${SITE_NAME} logo`} />
        <meta property="og:logo" content={`${SITE_URL}/icon.svg`} />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={PAGE_TITLE} />
        <meta name="twitter:description" content={PAGE_DESCRIPTION} />
        <meta name="twitter:image" content={`${SITE_URL}/logo.png`} />
        <meta name="twitter:image:alt" content={`${SITE_NAME} logo`} />

        {/* FAQ structured data (matches the visible FAQ section below) */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
        />
      </Head>

      <div className="h-full w-full flex flex-col bg-[#0d1512] text-slate-100 transition-colors overflow-hidden">
        <HomeNavbar />
        <div className="flex-1 flex min-h-0 overflow-hidden relative p-0 gap-0">
          <main className="relative flex-1 min-w-0 flex flex-col h-full overflow-y-auto overflow-x-hidden">
            <div className="relative z-10 flex flex-1 min-h-0 flex-col">
              <HomeContent />

              {/* Author bio (E-E-A-T) */}
              <section
                aria-labelledby="home-author-heading"
                className="px-4 sm:px-6 max-w-4xl mx-auto w-full mb-12 relative z-10"
              >
                <div className="rounded-2xl bg-[#13171e] border border-white/[0.08] p-5 sm:p-6 flex flex-col sm:flex-row items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-emerald-400 text-slate-950 flex items-center justify-center font-black text-lg shrink-0" aria-hidden="true">
                    {SITE_AUTHOR.name.slice(0, 1)}
                  </div>
                  <div className="space-y-1.5">
                    <h2 id="home-author-heading" className="text-base font-bold text-white">
                      Written by {SITE_AUTHOR.name} — {SITE_AUTHOR.role}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">{SITE_AUTHOR.bio}</p>
                    <a
                      href={SITE_AUTHOR.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
                    >
                      More about the author
                    </a>
                  </div>
                </div>
              </section>

              {/* SEO FAQ section */}
              <section
                aria-labelledby="home-faq-heading"
                className="px-4 sm:px-6 max-w-4xl mx-auto w-full mb-16 relative z-10"
              >
                <div className="text-center mb-6">
                  <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-widest">FAQ</span>
                  <h2 id="home-faq-heading" className="text-xl sm:text-2xl font-bold text-white mt-1">
                    Questions about Meta Stocker
                  </h2>
                </div>
                <div className="space-y-3">
                  {FAQ.map((item) => (
                    <details
                      key={item.question}
                      className="group rounded-2xl bg-[#13171e] border border-white/[0.08] open:border-emerald-500/30 transition-colors"
                    >
                      <summary className="cursor-pointer list-none px-5 py-4 flex items-center justify-between gap-4 text-sm sm:text-base font-semibold text-white hover:text-emerald-300 transition-colors">
                        <h3 className="font-semibold">{item.question}</h3>
                        <span className="text-emerald-400 text-lg leading-none shrink-0 group-open:rotate-45 transition-transform">+</span>
                      </summary>
                      <p className="px-5 pb-4 pt-0 text-xs sm:text-sm text-slate-400 leading-relaxed">
                        {item.answer}
                      </p>
                    </details>
                  ))}
                </div>
              </section>
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
