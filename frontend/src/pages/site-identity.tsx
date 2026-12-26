import Head from "next/head";
import Link from "next/link";
import HomeNavbar from "@/components/navbar/HomeNavbar";
import Breadcrumbs from "@/components/ui/Breadcrumbs";
import {
  SITE_URL,
  SITE_NAME,
  SITE_ALTERNATE_NAMES,
  SITE_AUTHOR,
  CONTACT_EMAIL,
  FOUNDER_WEBSITE_URL,
  FACEBOOK_URL,
  WHATSAPP_URL,
} from "@/lib/config/site";
import { ShieldCheck, UserCheck, Mail, Globe, ExternalLink } from "lucide-react";

const TITLE = `Site Identity & Privacy Policy | ${SITE_NAME}`;
const DESCRIPTION =
  "Official site identity and privacy policy for Meta Stocker (metastocker.online): verified domains, author, contact channels, local browser storage, optional accounts, and API key handling.";
const PATH = "/site-identity";

const PAGE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}${PATH}#webpage`,
  url: `${SITE_URL}${PATH}`,
  name: TITLE,
  description: DESCRIPTION,
  inLanguage: "en",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#organization` },
  author: {
    "@type": "Person",
    name: SITE_AUTHOR.name,
    url: SITE_AUTHOR.url,
  },
};

const PRIVACY_SECTIONS = [
  {
    heading: "1. Local-First Processing",
    body: null,
  },
  {
    heading: "2. Bring-Your-Own API Keys",
    body: "If you add your own API keys (such as Google Gemini, OpenAI, Anthropic Claude, OpenRouter, or Groq), those keys are used solely to send metadata-generation requests to the provider you selected. Each provider processes requests according to its own privacy policy. We do not sell, rent, or trade your API keys or media content.",
  },
  {
    heading: "3. Optional Account & Authentication",
    body: "Creating an account or signing in with Google OAuth is optional. When you sign in, we store basic account details (such as your email address, display name, profile image URL, and subscription status) in our Supabase database to authenticate your session and manage plan limits.",
  },
  {
    heading: "4. Cookies & Browser Storage",
    body: "We use essential browser storage and authentication cookies/tokens solely to keep you signed in and remember your workspace preferences. We do not sell personal data to third-party advertisers.",
  },
];

export default function SiteIdentityPrivacyPage() {
  return (
    <>
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <meta
          name="keywords"
          content="Meta Stocker site identity, metastocker.online official site, Meta Stocker privacy policy, stock metadata generator privacy, Meta Stocker official domain"
        />
        <meta name="robots" content="index, follow, max-image-preview:large" />
        <link rel="canonical" href={`${SITE_URL}${PATH}`} />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={SITE_NAME} />
        <meta property="og:locale" content="en_US" />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:url" content={`${SITE_URL}${PATH}`} />
        <meta property="og:image" content={`${SITE_URL}/logo.png`} />
        <meta property="og:image:width" content="512" />
        <meta property="og:image:height" content="512" />
        <meta property="og:image:alt" content={`${SITE_NAME} logo`} />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={TITLE} />
        <meta name="twitter:description" content={DESCRIPTION} />
        <meta name="twitter:image" content={`${SITE_URL}/logo.png`} />

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(PAGE_JSON_LD) }}
        />
      </Head>

      <div className="min-h-full w-full flex flex-col bg-[#0d1512] text-slate-100">
        <HomeNavbar />
        <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 py-10 sm:py-14 space-y-6">
          <Breadcrumbs items={[{ label: "Site Identity & Privacy Policy" }]} />

          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              Site Identity &amp; Privacy Policy
            </h1>
            <p className="text-xs text-slate-400">Last updated: December 26, 2026</p>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              This page states the official identity of {SITE_NAME} and explains, in plain words, how
              we handle your data.
            </p>
          </div>

          {/* Site identity */}
          <section
            aria-labelledby="identity-heading"
            className="rounded-2xl border border-emerald-500/20 bg-[#13171e]/90 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-base">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              <h2 id="identity-heading" className="text-base font-bold text-white">
                Official Site Identity
              </h2>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-3 text-sm">
              <dt className="text-slate-500 sm:col-span-1">Official name</dt>
              <dd className="text-slate-200 sm:col-span-2 font-medium">
                {SITE_NAME} (also written {SITE_ALTERNATE_NAMES.slice(0, 2).join(", ")})
              </dd>

              <dt className="text-slate-500 sm:col-span-1">Official domain</dt>
              <dd className="text-slate-200 sm:col-span-2">
                <a href={`${SITE_URL}/`} className="text-emerald-400 hover:underline font-medium">
                  www.metastocker.online
                </a>{" "}
                <span className="text-slate-400">(and metastocker.online)</span>
              </dd>

              <dt className="text-slate-500 sm:col-span-1">Founder &amp; author</dt>
              <dd className="text-slate-200 sm:col-span-2">
                {SITE_AUTHOR.name}, {SITE_AUTHOR.role} —{" "}
                <a
                  href={FOUNDER_WEBSITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-400 hover:underline"
                >
                  hellosaro.site
                </a>
              </dd>

              <dt className="text-slate-500 sm:col-span-1">Contact email</dt>
              <dd className="text-slate-200 sm:col-span-2">
                <a href={`mailto:${CONTACT_EMAIL}`} className="text-emerald-400 hover:underline">
                  {CONTACT_EMAIL}
                </a>
              </dd>

              <dt className="text-slate-500 sm:col-span-1">Official social</dt>
              <dd className="text-slate-200 sm:col-span-2 flex flex-wrap gap-3">
                <a
                  href={FACEBOOK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                >
                  Facebook
                </a>
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                >
                  WhatsApp
                </a>
              </dd>
            </dl>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-2 text-sm text-slate-300 leading-relaxed">
              <p>
                <strong className="text-white">Not affiliated:</strong> {SITE_NAME} is not affiliated with
                metastocker.net, metastock.online, or metastock.com (the financial trading platform).
              </p>
              <p className="flex items-start gap-2 text-slate-400">
                <UserCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  To confirm you are on the real site, check that the address bar shows
                  {" "}<span className="text-slate-200 font-medium">https://www.metastocker.online</span>{" "}
                  with a valid padlock, and that this page is linked from the home page footer.
                </span>
              </p>
            </div>
          </section>

          {/* Privacy policy */}
          <div className="space-y-3">
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">Privacy Policy</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {SITE_NAME} (<span className="text-emerald-300">metastocker.online</span>) is a
              browser-first tool. This policy explains what stays on your device and what is sent to
              our servers or third-party AI providers.
            </p>
          </div>

          <div className="space-y-5 text-sm text-slate-300 leading-relaxed">
            {PRIVACY_SECTIONS.map((section) => (
              <section
                key={section.heading}
                className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 space-y-2"
              >
                <h3 className="text-base font-bold text-white">{section.heading}</h3>
                {section.body ? (
                  <p>{section.body}</p>
                ) : (
                  <p>
                    {SITE_NAME} (<span className="text-emerald-300">metastocker.online</span>) processes
                    your stock images, vectors, and metadata locally inside your browser whenever
                    possible. Working files, albums, and generated metadata are stored in your
                    browser&apos;s IndexedDB and Origin Private File System (OPFS), which remain on your
                    device unless you choose to export or delete them.
                  </p>
                )}
              </section>
            ))}

            <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 space-y-2">
              <h3 className="text-base font-bold text-white">5. Contact &amp; Data Requests</h3>
              <p>
                To request account deletion, data export, or to ask any privacy question, contact us at{" "}
                <a href={`mailto:${CONTACT_EMAIL}`} className="text-emerald-400 hover:underline">
                  {CONTACT_EMAIL}
                </a>
                . You can also reach us on the{" "}
                <Link href="/support" className="text-emerald-400 hover:underline">
                  Support page
                </Link>
                .
              </p>
            </section>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-emerald-300 transition-colors">
                {CONTACT_EMAIL}
              </a>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <a
                href={FOUNDER_WEBSITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-emerald-300 transition-colors"
              >
                hellosaro.site
              </a>
            </span>
            <Link href="/about" className="inline-flex items-center gap-1 hover:text-emerald-300 transition-colors">
              About
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </Link>
          </div>

          <footer className="pt-4 border-t border-white/5 flex flex-wrap items-center gap-4 text-xs text-slate-500">
            <Link href="/about" className="hover:text-emerald-300 transition-colors">
              About
            </Link>
            <Link href="/privacy" className="hover:text-emerald-300 transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-emerald-300 transition-colors">
              Terms of Service
            </Link>
            <Link href="/support" className="hover:text-emerald-300 transition-colors">
              Support
            </Link>
          </footer>
        </main>
      </div>
    </>
  );
}
