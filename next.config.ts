import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  // The 404 page belongs to no language, so it lies outside app/[lang]: app/global-not-found.tsx.
  experimental: { globalNotFound: true },
};

export default config;
