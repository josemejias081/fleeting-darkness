// @ts-check
import { defineConfig } from 'astro/config';

// Sitio estático. Cada página existe en /es/... y /en/...
export default defineConfig({
  site: 'https://fleeting-darkness.pages.dev',
  i18n: {
    defaultLocale: 'es',
    locales: ['es', 'en'],
    routing: { prefixDefaultLocale: true, redirectToDefaultLocale: true },
  },
  vite: {
    // astronomy-engine publica ESM sin "type": "module"; Vite debe empaquetarlo
    ssr: { noExternal: ['astronomy-engine'] },
  },
});
