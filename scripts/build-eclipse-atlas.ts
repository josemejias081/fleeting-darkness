/**
 * Genera public/data/eclipse-atlas.json: todas las franjas de eclipses
 * solares de 2000 a 2100, simplificadas (un punto cada 4 minutos).
 * Se ejecuta a mano (los datos no cambian):  npm run data:atlas
 */
import { writeFileSync } from 'node:fs';
import { solarEclipses } from '../src/lib/events';
import { solarPath, type LonLat } from '../src/lib/eclipse/solar-path';

const r2 = (segs: LonLat[][]) => segs.map((s) => s.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]));
const out = solarEclipses(new Date(Date.UTC(2000, 0, 1)), new Date(Date.UTC(2101, 0, 1))).map((e) => {
  const base = { id: e.id, peak: e.peak.toISOString(), kind: e.kind, lat: e.meta.lat, lon: e.meta.lon };
  if (e.kind === 'partial') return base;
  const p = solarPath(e.peak, 4);
  return { ...base, central: r2(p.central), north: r2(p.north), south: r2(p.south), width: p.width && Math.round(p.width) };
});
writeFileSync(process.argv[2] ?? 'public/data/eclipse-atlas.json', JSON.stringify({ _fuente: 'Calculado con astronomy-engine (scripts/build-eclipse-atlas.ts)', eclipses: out }));
console.log(`${out.length} eclipses solares`);
