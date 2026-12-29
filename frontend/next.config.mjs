/** @type {import('next').NextConfig} */
import path from 'path';
import nextEnv from '@next/env';

// Env files live at the repo root (one level above frontend/).
// Pass forceReload=true because Next.js already called loadEnvConfig() on frontend/.
nextEnv.loadEnvConfig(path.resolve(process.cwd(), '..'), process.env.NODE_ENV !== 'production', console, true);

// Optional Rust backend origin for local development (next dev + separate backend).
// On Vercel the root vercel.json routes /api/* to the backend service, so no rewrite is needed.
const RUST_API_URL = (process.env.RUST_API_URL || "").replace(/\/$/, "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Proxy the Keybridge sub-app at /keybridge. Declared as `beforeFiles` so it is
  // evaluated before the filesystem and before the src/pages/[...slug].tsx SPA
  // catch-all — vercel.json mirrors this rewrite for the standalone Vercel router.
  async rewrites() {
    const KEYBRIDGE = "https://keybridge-alpha.vercel.app";
    return {
      beforeFiles: [
        { source: "/keybridge", destination: `${KEYBRIDGE}/keybridge` },
        { source: "/keybridge/", destination: `${KEYBRIDGE}/keybridge/` },
        { source: "/keybridge/:path*", destination: `${KEYBRIDGE}/keybridge/:path*` },
      ],
      // Local dev only: afterFiles runs after Next.js matches its own /api/auth/*
      // routes and before the [...slug].tsx catch-all, proxying remaining /api/* to Rust.
      afterFiles: RUST_API_URL
        ? [{ source: "/api/:path*", destination: `${RUST_API_URL}/api/:path*` }]
        : [],
    };
  },
  // Explicitly enable webpack mode
  webpack(config) {
    config.resolve.alias = {
      ...config.resolve.alias,
      '@': path.resolve('./src'),
    };
    return config;
  },
  // Image config
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
    ],
  },
  // CDN & browser cache headers for static public assets (also respected by Vercel Edge)
  async headers() {
    return [
      {
        source: '/ghostscript/:path(.*\\.wasm)',
        headers: [
          { key: 'Content-Type', value: 'application/wasm' },
          {
            key: 'Cache-Control',
            value: 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400',
          },
        ],
      },
      {
        source: '/ghostscript/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400',
          },
        ],
      },
      {
        source: '/logo.png',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
          },
        ],
      },
      {
        source: '/favicon.png',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
          },
        ],
      },
      {
        source: '/favicon.ico',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
          },
        ],
      },
    ];
  },
};

export default nextConfig;