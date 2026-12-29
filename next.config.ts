import type { NextConfig } from 'next';
import { redirects } from './lib/redirects';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  async redirects() {
    return redirects();
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      },
      { source: '/whatsapp', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
      /*
       * Imagem de `public/` tem nome fixo: um dia de cache, nunca `immutable`,
       * senão a foto trocada não chega a quem já visitou. O que tem hash no
       * nome (`/_next/static`) o Next já guarda por um ano sozinho.
       */
      {
        source: '/:arquivo(.+\\.(?:png|jpg|webp|ico))',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
      },
    ];
  },
};

export default nextConfig;
