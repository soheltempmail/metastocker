import Head from "next/head";
import Link from "next/link";
import HomeNavbar from "@/components/navbar/HomeNavbar";
import Breadcrumbs from "@/components/ui/Breadcrumbs";
import { ShieldCheck, Mail, Globe, ExternalLink } from "lucide-react";
import {
  SITE_URL,
  SITE_NAME,
  SITE_AUTHOR,
  CONTACT_EMAIL,
  FOUNDER_WEBSITE_URL,
  FACEBOOK_URL,
  WHATSAPP_URL,
} from "@/lib/config/site";

const TITLE = `About ${SITE_NAME} — Official Site & Identity`;
const DESCRIPTION =
  "Learn about Meta Stocker (metastocker.online), our browser-first privacy architecture, support channels, and official brand identity.";

export default function AboutPage() {
  return (
    <>
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <meta name="robots" content="index, follow" />
        <link rel="canonical" href={`${SITE_URL}/about`} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={SITE_NAME} />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:url" content={`${SITE_URL}/about`} />
        <meta property="og:image" content={`${SITE_URL}/logo.png`} />
      </Head>

      <div className="min-h-full w-full flex flex-col bg-[#0d1512] text-slate-100">
        <HomeNavbar />
        <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 py-10 sm:py-14 space-y-6">
          <Breadcrumbs items={[{ label: "About" }]} />

          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              About {SITE_NAME}
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {SITE_NAME} (<span className="text-emerald-300 font-semibold">metastocker.online</span>) is an independent, browser-first AI metadata generator built for stock photography, EPS vector, and video contributors.
            </p>
          </div>

          <section className="rounded-2xl border border-emerald-500/20 bg-[#13171e]/90 p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
              <ShieldCheck className="w-4 h-4" />
              <span>Official Domain &amp; Brand Notice</span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              The official website for this application is{" "}
              <a href={`${SITE_URL}/`} className="text-emerald-400 hover:underline font-medium">
                www.metastocker.online
              </a>{" "}
              (and{" "}
              <span className="text-slate-200 font-medium">metastocker.online</span>
              ). We are an independent tool created and maintained by Sarowar (
              <a
                href={FOUNDER_WEBSITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 hover:underline"
              >
                hellosaro.site
              </a>
              ).
            </p>
            <p className="text-sm text-slate-400 leading-relaxed">
              {SITE_NAME} is <strong className="text-slate-200">not affiliated</strong> with{" "}
              <span className="text-slate-300">metastocker.net</span>,{" "}
              <span className="text-slate-300">metastock.online</span>, or{" "}
              <span className="text-slate-300">metastock.com</span> (the financial trading platform).
            </p>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 sm:p-6 space-y-3">
            <h2 className="text-lg font-bold text-white">How It Works &amp; Why It Is Safe</h2>
            <ul className="space-y-2 text-sm text-slate-300 list-disc pl-5 leading-relaxed">
              <li>
                <strong className="text-white">Client-side processing:</strong> Image hashing, perceptual deduplication, and Lanczos-3 downscaling run locally in your browser using JavaScript/TypeScript.
              </li>
              <li>
                <strong className="text-white">Local-first storage:</strong> Your albums, generated titles, descriptions, keywords, and workspace files are stored locally in your browser via IndexedDB / OPFS.
              </li>
              <li>
                <strong className="text-white">Bring your own API keys:</strong> When you use Gemini, OpenAI, Claude, OpenRouter, or Groq, requests use the API keys you configure yourself.
              </li>
              <li>
                <strong className="text-white">No forced sign-in:</strong> You can launch and use the core metadata generator without creating an account.
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 sm:p-6 space-y-3">
            <h2 className="text-lg font-bold text-white">About the Author</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              <strong className="text-white">{SITE_AUTHOR.name}</strong> is the {SITE_AUTHOR.role} of {SITE_NAME}. {SITE_AUTHOR.bio}
            </p>
            <a
              href={SITE_AUTHOR.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
            >
              Visit hellosaro.site
            </a>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 sm:p-6 space-y-3">
            <h2 className="text-lg font-bold text-white">Verified Contact Channels</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 hover:border-emerald-500/40 transition-colors"
              >
                <span className="flex items-center gap-2 text-slate-200 truncate">
                  <Mail className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">{CONTACT_EMAIL}</span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </a>
              <a
                href={FOUNDER_WEBSITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 hover:border-emerald-500/40 transition-colors"
              >
                <span className="flex items-center gap-2 text-slate-200 truncate">
                  <Globe className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>hellosaro.site</span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </a>
            </div>
            <p className="text-xs text-slate-400">
              Also available on{" "}
              <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer" className="text-emerald-400 hover:underline">
                Facebook
              </a>{" "}
              and{" "}
              <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="text-emerald-400 hover:underline">
                WhatsApp
              </a>
              , or visit our{" "}
              <Link href="/support" className="text-emerald-400 hover:underline">
                Support page
              </Link>
              .
            </p>
          </section>

          <footer className="pt-4 border-t border-white/5 flex flex-wrap items-center gap-4 text-xs text-slate-500">
            <Link href="/privacy" className="hover:text-emerald-300 transition-colors">
              Privacy Policy
            </Link>
            <Link href="/site-identity" className="hover:text-emerald-300 transition-colors">
              Site Identity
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
