import type { MetadataRoute } from 'next';
import { PRODEJOMAT_DESCRIPTION, PRODEJOMAT_NAME, PRODEJOMAT_TAGLINE } from '@/lib/prodejomat/seo';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: `${PRODEJOMAT_NAME} – ${PRODEJOMAT_TAGLINE}`,
    short_name: 'Prodejomat',
    description: PRODEJOMAT_DESCRIPTION,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#f8fafc',
    theme_color: '#020617',
    lang: 'cs',
    dir: 'ltr',
    categories: ['business', 'productivity'],
    icons: [
      {
        src: '/favicon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Nový inzerát',
        short_name: 'Vytvořit',
        description: 'Vytvořit a vyfotit nový inzerát',
        url: '/create',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Moje nabídka',
        short_name: 'Nabídka',
        description: 'Přehled a správa skladu',
        url: '/',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Rezervace',
        short_name: 'Rezervace',
        description: 'Přehled rezervací a poptávek',
        url: '/rezervace',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
    ],
  };
}
