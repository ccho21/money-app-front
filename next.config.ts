import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: { serverActions: { bodySizeLimit: '3mb' } }, // 1년치 거래도 한 번에 저장
};

export default nextConfig;
