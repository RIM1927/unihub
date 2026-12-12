import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ['pg', 'sharp'],
  experimental: { serverActions: { bodySizeLimit: '12mb' } },
};
export default nextConfig;
