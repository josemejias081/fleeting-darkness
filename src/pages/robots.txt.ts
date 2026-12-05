/** robots.txt con la dirección del mapa del sitio (respeta la ruta base). */
import type { APIRoute } from 'astro';
import { withBase } from '../lib/base';

export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL(withBase('/sitemap-index.xml'), site).href}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
