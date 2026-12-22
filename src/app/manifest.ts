import type { MetadataRoute } from 'next';
import { i18n } from '@/i18n/i18n';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: i18n.t('app.name'),
    short_name: i18n.t('app.name'),
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    // Mirrors --color-surface of the default light colour set in tokens.scss: the manifest needs a literal.
    theme_color: '#faf7f2',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}
