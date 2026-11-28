import Head from "next/head";
import HomeNavbar from "@/components/navbar/HomeNavbar";
import HomeContent from "@/components/homepage";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://metastocker.com").replace(/\/+$/, "");
const PAGE_TITLE = "Meta Stocker — AI Stock Image, Vector & Video Metadata Generator";
const PAGE_DESCRIPTION =
  "AI-powered stock metadata generator supporting multi-provider API key rotation (Gemini, OpenAI, Claude, OpenRouter, Groq) for Images, EPS Vectors, and Video clips with 1-click CSV export.";

/**
 * Statically generated (SSG) SEO home page for instant first-byte delivery and crawler indexing.
 */
export default function StaticHomePage() {
  return (
    <>
      <Head>
        <title>{PAGE_TITLE}</title>
        <meta name="description" content={PAGE_DESCRIPTION} />
        <meta
          name="keywords"
          content="AI stock metadata generator, stock photography keywords, Adobe Stock CSV generator, Shutterstock metadata tool, Freepik keywords, EPS vector metadata, Meta Stocker"
        />
        <meta name="robots" content="index, follow" />
        <meta name="theme-color" content="#0d1512" />
        <link rel="canonical" href={`${SITE_URL}/`} />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Meta Stocker" />
        <meta property="og:title" content={PAGE_TITLE} />
        <meta property="og:description" content={PAGE_DESCRIPTION} />
        <meta property="og:url" content={`${SITE_URL}/`} />
        <meta property="og:image" content={`${SITE_URL}/logo.png`} />
        <meta property="og:logo" content={`${SITE_URL}/icon.svg`} />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={PAGE_TITLE} />
        <meta name="twitter:description" content={PAGE_DESCRIPTION} />
        <meta name="twitter:image" content={`${SITE_URL}/logo.png`} />
      </Head>

      <div className="h-full w-full flex flex-col bg-[#0d1512] text-slate-100 transition-colors overflow-hidden">
        <HomeNavbar />
        <div className="flex-1 flex min-h-0 overflow-hidden relative p-0 gap-0">
          <main className="relative flex-1 min-w-0 flex flex-col h-full overflow-y-auto overflow-x-hidden">
            <div className="relative z-10 flex flex-1 min-h-0 flex-col">
              <HomeContent />
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
