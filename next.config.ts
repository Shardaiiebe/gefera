import type { NextConfig } from 'next';

const devHost = process.env['TAURI_DEV_HOST'];

const nextConfig: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  agentRules: false,
  experimental: { agentUpgrade: false },
  ...(process.env.NODE_ENV !== 'production' && devHost !== undefined && devHost !== ''
    ? { assetPrefix: `http://${devHost}:3000`, allowedDevOrigins: [devHost] }
    : {}),
};

export default nextConfig;
