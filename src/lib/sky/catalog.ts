/**
 * Catálogo del cielo: descarga /data/sky.json y lo convierte en vectores
 * unitarios (sistema ecuatorial J2000) listos para proyectar.
 */
import showers from '../../data/meteor-showers.json';
import { withBase } from '../base';

export interface Catalog {
  /** x,y,z por estrella (vector unitario J2000) */
  starVec: Float32Array;
  mag: Float32Array;
  ra: Float32Array;
  dec: Float32Array;
  count: number;
  /** Índice de estrella → nombre [es, en] */
  names: Map<number, [string, string]>;
  /** Polilíneas de constelaciones como vectores x,y,z consecutivos */
  lines: Float32Array[];
  cons: { id: string; vec: [number, number, number]; ra: number; dec: number; es: string; en: string; rank: number }[];
  radiants: { code: string; es: string; en: string; ra: number; dec: number; vec: [number, number, number] }[];
}

const D2R = Math.PI / 180;
export const radecToVec = (raDeg: number, decDeg: number): [number, number, number] => {
  const a = raDeg * D2R, d = decDeg * D2R;
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
};

let promise: Promise<Catalog> | null = null;

export function loadCatalog(): Promise<Catalog> {
  promise ??= fetch(withBase('/data/sky.json'))
    .then((r) => r.json())
    .then((raw: { stars: number[]; names: [number, string, string][]; lines: number[][]; cons: [string, number, number, string, string, number][] }) => {
      const count = raw.stars.length / 4;
      const starVec = new Float32Array(count * 3), mag = new Float32Array(count);
      const ra = new Float32Array(count), dec = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const [x, y, z] = radecToVec(raw.stars[i * 4], raw.stars[i * 4 + 1]);
        starVec[i * 3] = x; starVec[i * 3 + 1] = y; starVec[i * 3 + 2] = z;
        ra[i] = raw.stars[i * 4]; dec[i] = raw.stars[i * 4 + 1]; mag[i] = raw.stars[i * 4 + 2];
      }
      const lines = raw.lines.map((pl) => {
        const out = new Float32Array((pl.length / 2) * 3);
        for (let i = 0; i < pl.length / 2; i++) out.set(radecToVec(pl[i * 2], pl[i * 2 + 1]), i * 3);
        return out;
      });
      return {
        starVec, mag, ra, dec, count, lines,
        names: new Map(raw.names.map(([i, es, en]) => [i, [es, en]])),
        cons: raw.cons.map(([id, ra, dec, es, en, rank]) => ({ id, ra, dec, es, en, rank, vec: radecToVec(ra, dec) })),
        radiants: showers.showers.map((s) => ({ code: s.code, es: s.es, en: s.en, ra: s.ra, dec: s.dec, vec: radecToVec(s.ra, s.dec) })),
      };
    });
  return promise;
}
