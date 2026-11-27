import Head from "next/head";
import Navbar from "@/components/navbar/Navbar";
import NotFoundContent from "@/components/ui/NotFoundContent";

export default function Custom404() {
  return (
    <>
      <Head>
        <title>404 — Page Not Found | Meta Stocker</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div className="h-full w-full flex flex-col bg-[#0d1512] text-slate-100 overflow-hidden">
        <Navbar />
        <main className="flex-1 min-h-0 flex flex-col overflow-y-auto">
          <NotFoundContent />
        </main>
      </div>
    </>
  );
}
