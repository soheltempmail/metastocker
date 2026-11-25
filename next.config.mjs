/** @type {import('next').NextConfig} */
import path from 'path';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Explicitly enable webpack mode
  webpack(config) {
    config.resolve.alias = {
      ...config.resolve.alias,
      '@': path.resolve('./src'),
    };
    return config;
  },
  // Turbopack disabled - use webpack explicitly
  turbopack: {},
  // Image config
  images: {
    domains: [],
  },
};

export default nextConfig;