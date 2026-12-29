import type { AppProps } from "next/app";
import Head from "next/head";
import { useRouter } from "next/router";
import { SITE_URL, SITE_NAME } from "@/lib/config/site";
import "../globals.css";

/** Public SPA routes served by the client app shell (not static pages). */
const SPA_ROUTE_SEO: Record<string, { title: string; description: string }> = {
  "/metadata": {
    title: `Metadata Generator | ${SITE_NAME}`,
    description:
      "Generate AI stock titles, descriptions, and keywords for photos, EPS vectors, and videos, then export CSV for Adobe Stock, Shutterstock, and Freepik.",
  },
  "/folder": {
    title: `Folders & Albums | ${SITE_NAME}`,
    description:
      "Organize your stock files into local folders and albums stored in your browser. Group up to 45 files per folder for batch metadata generation.",
  },
  "/support": {
    title: `Support | ${SITE_NAME}`,
    description:
      "Get help with Meta Stocker. Contact support by email or WhatsApp for account, API key, or subscription questions.",
  },
};

/** Private routes that should never be indexed. */
const PRIVATE_ROUTES = ["/login", "/profile", "/subscription", "/google-callback", "/admin"];

function RouteSeo() {
  const router = useRouter();
  if (router.pathname !== "/[...slug]") return null;

  const path = router.asPath.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  const isPrivate =
    PRIVATE_ROUTES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)) ||
    path.startsWith("/metadata/api") || path.startsWith("/generator/api");

  if (isPrivate) {
    return (
      <Head>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
    );
  }

  const seo = SPA_ROUTE_SEO[path];
  if (!seo) return null;

  const url = `${SITE_URL}${path}`;
  return (
    <Head>
      <title>{seo.title}</title>
      <meta name="description" content={seo.description} />
      <meta name="robots" content="index, follow" />
      <link rel="canonical" href={url} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={seo.title} />
      <meta property="og:description" content={seo.description} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={`${SITE_URL}/logo.png`} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={seo.title} />
      <meta name="twitter:description" content={seo.description} />
      <meta name="twitter:image" content={`${SITE_URL}/logo.png`} />
    </Head>
  );
}

export default function MyApp({ Component, pageProps }: AppProps) {
  return (
    <>
      <Head>
        <title>Meta Stocker</title>
        <meta name="application-name" content="Meta Stocker" />
        <meta name="theme-color" content="#0d1512" />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="alternate icon" href="/favicon.png" type="image/png" />
        <link rel="apple-touch-icon" href="/icon.svg" />
        <link rel="manifest" href="/site.webmanifest" />
      </Head>
      <RouteSeo />
      <Component {...pageProps} />
    </>
  );
}
