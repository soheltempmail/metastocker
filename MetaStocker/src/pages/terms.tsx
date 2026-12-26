import Head from "next/head";
import Link from "next/link";
import HomeNavbar from "@/components/navbar/HomeNavbar";
import { ArrowLeft } from "lucide-react";
import { SITE_URL, SITE_NAME, CONTACT_EMAIL } from "@/lib/config/site";

const TITLE = `Terms of Service | ${SITE_NAME}`;
const DESCRIPTION =
  "Terms of service for using Meta Stocker (metastocker.online), the browser-based AI stock metadata generator.";

export default function TermsPage() {
  return (
    <>
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <meta name="robots" content="index, follow" />
        <link rel="canonical" href={`${SITE_URL}/terms`} />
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
            <h1 className="text-3xl font-black tracking-tight text-white">Terms of Service</h1>
            <p className="text-xs text-slate-400">Last updated: December 22, 2026</p>
          </div>

          <div className="space-y-5 text-sm text-slate-300 leading-relaxed">
            <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 space-y-2">
              <h2 className="text-base font-bold text-white">1. Acceptance of Terms</h2>
              <p>
                By accessing or using {SITE_NAME} at{" "}
                <span className="text-emerald-300">metastocker.online</span>, you agree to these Terms of Service. If you do not agree, please discontinue use of the service.
              </p>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 space-y-2">
              <h2 className="text-base font-bold text-white">2. User Responsibilities</h2>
              <p>
                You retain full ownership of your images, vectors, videos, and exported CSV metadata. You are responsible for reviewing AI-generated titles, descriptions, and keywords before submitting them to stock agencies (such as Adobe Stock, Shutterstock, Freepik, or Getty Images) and for complying with each platform&apos;s contributor guidelines.
              </p>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 space-y-2">
              <h2 className="text-base font-bold text-white">3. Third-Party AI Providers</h2>
              <p>
                {SITE_NAME} connects to third-party AI APIs using the credentials you supply. Usage limits, billing, uptime, and content policies for those providers are governed solely by their respective terms of service.
              </p>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 space-y-2">
              <h2 className="text-base font-bold text-white">4. Disclaimer</h2>
              <p>
                The service is provided &quot;as is&quot; without warranties of any kind. We are not responsible for stock agency rejections, third-party API downtime, or loss of locally stored browser data if you clear your browser storage without exporting backups.
              </p>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#13171e]/80 p-5 space-y-2">
              <h2 className="text-base font-bold text-white">5. Contact</h2>
              <p>
                Questions about these terms? Email{" "}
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
            <Link href="/privacy" className="hover:text-emerald-300 transition-colors">
              Privacy Policy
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
