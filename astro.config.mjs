// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Sitio estático. Cada página existe en /es/... y /en/...
// En GitHub Pages el flujo de publicación pasa SITE_URL y BASE_PATH
// (p. ej. https://usuario.github.io y /fleeting-darkness). En local, raíz.
export default defineConfig({
  site: process.env.SITE_URL || 'http://localhost:4321',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'ignore',
  integrations: [
    // sitemap-index.xml con las versiones ES/EN enlazadas entre sí
    sitemap({
      i18n: { defaultLocale: 'es', locales: { es: 'es', en: 'en' } },
      filter: (page) => !/\/search\/?$/.test(page) && new URL(page).pathname.split('/').filter(Boolean).length > (process.env.BASE_PATH ? 1 : 0),
    }),
  ],
  i18n: {
    defaultLocale: 'es',
    locales: ['es', 'en'],
    routing: { prefixDefaultLocale: true, redirectToDefaultLocale: false }, // la raíz la gestiona src/pages/index.astro
  },
  vite: {
    // astronomy-engine publica ESM sin "type": "module"; Vite debe empaquetarlo
    ssr: { noExternal: ['astronomy-engine'] },
  },
});
