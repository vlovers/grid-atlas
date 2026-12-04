import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import path from 'node:path';
// Preserve the incoming origin when Next 15 handles locale-prefix redirects.
const nextConfig: NextConfig = {
  reactStrictMode: true, skipMiddlewareUrlNormalize: true,
  // Container packaging only; ordinary development/verification behavior is unchanged.
  ...(process.env.GRID_ATLAS_STANDALONE === '1' ? { output: 'standalone' as const, outputFileTracingRoot: path.join(__dirname, '../..') } : {}),
  // Production verification must not share artifacts with a running dev server.
  distDir: process.env.GRID_ATLAS_NEXT_DIST_DIR || '.next',
};
export default createNextIntlPlugin()(nextConfig);
