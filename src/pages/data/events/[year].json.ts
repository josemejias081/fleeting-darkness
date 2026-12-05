/**
 * /data/events/2027.json — todos los fenómenos de un año, calculados al
 * compilar. El navegador los descarga en lugar de recalcularlos (las
 * conjunciones tardan ~1 s por año en calcularse).
 */
import type { APIRoute } from 'astro';
import { eventsForYear, toJSON, YEAR_RANGE } from '../../../lib/events';

export function getStaticPaths() {
  const out = [];
  for (let y = YEAR_RANGE.from; y <= YEAR_RANGE.to; y++) out.push({ params: { year: String(y) } });
  return out;
}

export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(eventsForYear(Number(params.year)).map(toJSON)), {
    headers: { 'Content-Type': 'application/json' },
  });
