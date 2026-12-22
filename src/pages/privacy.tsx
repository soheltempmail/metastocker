import Head from "next/head";
import Link from "next/link";
import HomeNavbar from "@/components/navbar/HomeNavbar";
import { ArrowLeft } from "lucide-react";
import { SITE_URL, SITE_NAME, CONTACT_EMAIL } from "@/lib/config/site";

const TITLE = `Privacy Policy | ${SITE_NAME}`;
const DESCRIPTION =
  "Privacy policy for Meta Stocker (metastocker.online). Learn how local browser storage, optional accounts, and third-party AI API keys are handled.";

export default function PrivacyPage() {
  return (
    <>
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <meta name="robots" content="index, follow" />
        <link rel="canonical" href={`${SITE_URL}/privacy`} />
      </Head>

      <div className="min-h-full w-full flex flex-col bg-[#0d1512] text-slate-100">
        <HomeNavbar />
        <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 py-10 sm:py-14 space-y-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>

          <div className="space-y-1">
            <h1 className="text-3xl font-black tracking-tight text-white">Privacy Policy</h1>
            <p className="text-xs text-slate-400">Last updated: December 22, 2026</p>
          </div>

          <div className="space-y-5 text-sm text-slate-300 leading-relaxed">
            <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 space-y-2">
              <h2 className="text-base font-bold text-white">1. Local-First Processing</h2>
              <p>
                {SITE_NAME} (<span className="text-emerald-300">metastocker.online</span>) processes your stock images, vectors, and metadata locally inside your browser whenever possible. Working files, albums, and generated metadata are stored in your browser&apos;s IndexedDB and Origin Private File System (OPFS), which remain on your device unless you choose to export or delete them.
              </p>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 space-y-2">
              <h2 className="text-base font-bold text-white">2. Bring-Your-Own API Keys</h2>
              <p>
                If you add your own API keys (such as Google Gemini, OpenAI, Anthropic Claude, OpenRouter, or Groq), those keys are used solely to send metadata-generation requests to the provider you selected. Each provider processes requests according to its own privacy policy. We do not sell, rent, or trade your API keys or media content.
              </p>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 space-y-2">
              <h2 className="text-base font-bold text-white">3. Optional Account &amp; Authentication</h2>
              <p>
                Creating an account or signing in with Google OAuth is optional. When you sign in, we store basic account details (such as your email address, display name, profile image URL, and subscription status) in our Supabase database to authenticate your session and manage plan limits.
              </p>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 space-y-2">
              <h2 className="text-base font-bold text-white">4. Cookies &amp; Browser Storage</h2>
              <p>
                We use essential browser storage and authentication cookies/tokens solely to keep you signed in and remember your workspace preferences. We do not sell personal data to third-party advertisers.
              </p>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 space-y-2">
              <h2 className="text-base font-bold text-white">5. Contact &amp; Data Requests</h2>
              <p>
                To request account deletion, data export, or to ask any privacy question, contact us at{" "}
                <a href={`mailto:${CONTACT_EMAIL}`} className="text-emerald-400 hover:underline">
                  {CONTACT_EMAIL}
                </a>
                .
              </p>
            </section>
          </div>

          <footer className="pt-4 border-t border-white/5 flex flex-wrap items-center gap-4 text-xs text-slate-500">
            <Link href="/about" className="hover:text-emerald-300 transition-colors">
              About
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
