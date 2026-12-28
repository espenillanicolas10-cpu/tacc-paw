import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@paw/shared', '@paw/chord-engine', '@paw/db'],
};

export default nextConfig;
