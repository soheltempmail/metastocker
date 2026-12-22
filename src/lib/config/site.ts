/**
 * Central site identity & SEO configuration for Meta Stocker.
 * Reads NEXT_PUBLIC_SITE_URL first, then NEXT_PUBLIC_APP_URL (set in Vercel),
 * and falls back to the canonical production origin.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  "https://www.metastocker.online"
).replace(/\/+$/, "");

export const SITE_NAME = "Meta Stocker";
export const SITE_ALTERNATE_NAMES = ["MetaStocker", "metastocker.online", "www.metastocker.online"];
export const SITE_TAGLINE = "AI Stock Image, Vector & Video Metadata Generator";
export const SITE_DESCRIPTION =
  "AI-powered stock metadata generator supporting multi-provider API key rotation (Gemini, OpenAI, Claude, OpenRouter, Groq) for Images, EPS Vectors, and Video clips with 1-click CSV export.";

export const CONTACT_EMAIL = "hellosarowarhn@gmail.com";
export const WHATSAPP_URL = "https://wa.me/8801580375966";
export const FOUNDER_WEBSITE_URL = "https://hellosaro.site";
export const FACEBOOK_URL = "https://www.facebook.com/sarowarhn/";

/** Social & authoritative identity links used in schema.org `sameAs`. */
export const SITE_SAME_AS = [FACEBOOK_URL, FOUNDER_WEBSITE_URL];
