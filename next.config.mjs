/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Since this is a React 19 + Tailwind CSS v4 project, we configure accordingly
  images: {
    domains: [], // Will be configured based on actual image domains used
  },
  // Preserve the @ alias for imports
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      '@': require('path').resolve('./src'),
    };
    return config;
  },
};

export default nextConfig;