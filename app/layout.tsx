import type { Metadata, Viewport } from 'next';
import { Medicao } from '@/components/Medicao';
import { clinica, page, SITE_URL } from '@/lib/content';
import './globals.css';
import { AvisoRecesso } from '@/components/AvisoRecesso';
import { REC26_HEAD } from '@/lib/recesso-2026'; // Recesso 2026: apagar depois de 05/01/2027

const inicio = page('inicio');

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: inicio.seo.title, template: '%s' },
  description: inicio.seo.description,
  applicationName: clinica.nome,
  authors: [{ name: clinica.nome, url: SITE_URL }],
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    siteName: clinica.nome,
    locale: 'pt_BR',
    url: SITE_URL,
  },
  /* Quadrado e múltiplo de 48, que é o que o Google pede para mostrar o ícone na busca. */
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48' },
      { url: '/icone-192.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: '/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#061423',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: REC26_HEAD }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;500;700&family=Instrument+Serif:ital@1&display=swap"
          rel="stylesheet"
        />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
      </head>
      <body>
        <AvisoRecesso />
        {children}
        <Medicao />
      </body>
    </html>
  );
}
