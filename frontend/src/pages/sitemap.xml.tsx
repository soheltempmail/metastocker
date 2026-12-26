import type { GetServerSideProps } from "next";
import { SITE_URL } from "@/lib/config/site";

/**
 * Public, indexable pages. Private app routes (/login, /profile, /subscription,
 * /admin, /generator/api, /google-callback) and coming-soon tools (/events,
 * /prompts, /stock-tracker, /upscaler) are left out on purpose.
 */
const SITEMAP_PAGES = [
  { path: "/", changefreq: "weekly", priority: "1.0" },
  { path: "/generator", changefreq: "weekly", priority: "0.9" },
  { path: "/folder", changefreq: "monthly", priority: "0.6" },
  { path: "/about", changefreq: "monthly", priority: "0.8" },
  { path: "/site-identity", changefreq: "monthly", priority: "0.5" },
  { path: "/support", changefreq: "monthly", priority: "0.7" },
  { path: "/privacy", changefreq: "monthly", priority: "0.5" },
  { path: "/terms", changefreq: "monthly", priority: "0.5" },
];

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  const lastmod = new Date().toISOString().slice(0, 10);

  const urls = SITEMAP_PAGES.map(
    ({ path, changefreq, priority }) =>
      `  <url>\n` +
      `    <loc>${SITE_URL}${path === "/" ? "/" : path}</loc>\n` +
      `    <lastmod>${lastmod}</lastmod>\n` +
      `    <changefreq>${changefreq}</changefreq>\n` +
      `    <priority>${priority}</priority>\n` +
      `  </url>`
  ).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.end(xml);

  return { props: {} };
};

export default function Sitemap() {
  return null;
}
