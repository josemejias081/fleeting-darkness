/**
 * Conjunciones y alineaciones planetarias.
 *
 * - Conjunción: dos cuerpos se ven muy juntos en el cielo (mínimo de su
 *   separación angular vista desde la Tierra). Calculamos la separación real
 *   en 3D, no solo la diferencia de longitud, porque es lo que ve el ojo.
 * - Alineación ("desfile de planetas"): varios planetas visibles a simple vista
 *   agrupados en un mismo sector del cielo, todos al anochecer o al amanecer.
 */
import * as A from 'astronomy-engine';

export const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'] as const;
export type PlanetName = (typeof PLANETS)[number];

/** Umbrales: por debajo de esto, el acercamiento merece aparecer en el calendario. */
export const LIMITS = {
  planetPair: 3, // grados entre dos planetas
  moonPlanet: 1.5, // grados entre la Luna y un planeta
  minElongation: 12, // grados al Sol: más cerca, el brillo solar lo tapa
  alignMin: 4, // planetas mínimos para una alineación
  alignSpan: 100, // grados máximos que ocupan en la eclíptica
};

const DAY = 86400000;

/** Separación angular (grados) entre dos cuerpos vistos desde el centro de la Tierra. */
export const separation = (a: A.Body, b: A.Body, t: Date) =>
  A.AngleBetween(A.GeoVector(a, t, true), A.GeoVector(b, t, true));

/** Refina un mínimo entre t1 y t3 por búsqueda ternaria (precisión ~1 minuto). */
function refineMin(f: (t: number) => number, lo: number, hi: number) {
  while (hi - lo > 60000) {
    const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    if (f(m1) < f(m2)) hi = m2; else lo = m1;
  }
  const t = (lo + hi) / 2;
  return { t, sep: f(t) };
}

export interface Conjunction {
  a: string;
  b: string;
  peak: Date;
  sep: number; // grados
  elong: number; // distancia al Sol del par (grados)
  side: 'morning' | 'evening' | 'night';
}

/**
 * Muestreador con caché: calcula la posición de un cuerpo cada `stepMs` y
 * entre muestras interpola linealmente. Así cada posición se calcula una sola
 * vez aunque el cuerpo participe en varios pares (5× más rápido).
 */
function sampler(body: A.Body, from: number, to: number, stepMs: number) {
  const n = Math.ceil((to - from) / stepMs) + 3;
  const xs = new Float64Array(n), ys = new Float64Array(n), zs = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const v = A.GeoVector(body, new Date(from + (i - 1) * stepMs), true);
    xs[i] = v.x; ys[i] = v.y; zs[i] = v.z;
  }
  return (ms: number) => {
    const f = (ms - from) / stepMs + 1;
    const i = Math.min(n - 2, Math.max(0, Math.floor(f))), k = f - i;
    return [xs[i] + (xs[i + 1] - xs[i]) * k, ys[i] + (ys[i + 1] - ys[i]) * k, zs[i] + (zs[i + 1] - zs[i]) * k];
  };
}

const angle = (u: number[], v: number[]) => {
  const d = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(u[0], u[1], u[2]) * Math.hypot(v[0], v[1], v[2]));
  return (Math.acos(Math.min(1, Math.max(-1, d))) * 180) / Math.PI;
};

/**
 * Busca mínimos de separación muestreando cada `stepH` horas; cada candidato
 * se refina después con posiciones exactas (sin interpolar).
 */
function scanPair(
  a: A.Body, b: A.Body, pa: (ms: number) => number[], pb: (ms: number) => number[],
  from: Date, to: Date, stepH: number, limit: number,
): Conjunction[] {
  const f = (ms: number) => angle(pa(ms), pb(ms));
  const exact = (ms: number) => separation(a, b, new Date(ms));
  const step = stepH * 3600000;
  const out: Conjunction[] = [];
  let t0 = from.getTime() - step, s0 = f(t0);
  let t1 = from.getTime(), s1 = f(t1);
  for (let t2 = t1 + step; t2 <= to.getTime() + step; t2 += step) {
    const s2 = f(t2);
    if (s1 <= s0 && s1 < s2 && s1 < limit + 2) {
      // Primero refinamos con posiciones interpoladas (barato) y solo si el
      // candidato promete, afinamos con posiciones exactas en ±2 horas.
      const rough = refineMin(f, t0, t2);
      if (rough.sep > limit + 0.2) { t0 = t1; s0 = s1; t1 = t2; s1 = s2; continue; }
      const { t, sep } = refineMin(exact, rough.t - 7200000, rough.t + 7200000);
      if (sep < limit && t >= from.getTime() && t < to.getTime()) {
        const date = new Date(t);
        // Para la visibilidad usamos el cuerpo del par más próximo al Sol
        const ea = A.Elongation(a, date), eb = A.Elongation(b, date);
        const near = ea.elongation < eb.elongation ? ea : eb;
        if (near.elongation >= LIMITS.minElongation) {
          // Lejos del Sol (cerca de la oposición) el par se ve casi toda la noche
          const side = near.elongation > 120 ? 'night' : (near.visibility as 'morning' | 'evening');
          out.push({ a, b, peak: date, sep, elong: near.elongation, side });
        }
      }
    }
    t0 = t1; s0 = s1; t1 = t2; s1 = s2;
  }
  return out;
}

/** Conjunciones planeta–planeta y Luna–planeta entre dos fechas. */
export function conjunctions(from: Date, to: Date): Conjunction[] {
  const F = from.getTime() - 2 * DAY, T = to.getTime() + 2 * DAY;
  const moon = sampler(A.Body.Moon, F, T, 6 * 3600000);
  const pos = Object.fromEntries(PLANETS.map((p) => [p, sampler(A.Body[p], F, T, DAY)]));
  const out: Conjunction[] = [];
  for (let i = 0; i < PLANETS.length; i++) {
    const pi = PLANETS[i];
    for (let j = i + 1; j < PLANETS.length; j++) {
      const pj = PLANETS[j];
      out.push(...scanPair(A.Body[pi], A.Body[pj], pos[pi], pos[pj], from, to, 24, LIMITS.planetPair));
    }
    out.push(...scanPair(A.Body.Moon, A.Body[pi], moon, pos[pi], from, to, 6, LIMITS.moonPlanet));
  }
  return out;
}

export interface Alignment {
  peak: Date;
  start: Date;
  end: Date;
  planets: string[];
  span: number; // grados de eclíptica que ocupan en el día de máxima concentración
  side: 'morning' | 'evening';
}

/** Longitud eclíptica geocéntrica (J2000) de un cuerpo. */
const elon = (body: A.Body, t: Date) => A.Ecliptic(A.GeoVector(body, t, true)).elon;

/** Menor arco que contiene todas las longitudes dadas (grados). */
function arcSpan(lons: number[]) {
  const s = [...lons].sort((x, y) => x - y);
  let maxGap = 360 - s[s.length - 1] + s[0];
  for (let i = 1; i < s.length; i++) maxGap = Math.max(maxGap, s[i] - s[i - 1]);
  return 360 - maxGap;
}

/**
 * Recorre los días y agrupa en "ventanas" los periodos en que al menos
 * `alignMin` planetas visibles comparten lado del Sol y caben en `alignSpan` grados.
 */
export function alignments(from: Date, to: Date): Alignment[] {
  const out: Alignment[] = [];
  let cur: (Alignment & { key: string }) | null = null;
  for (let ms = from.getTime(); ms < to.getTime(); ms += DAY) {
    const t = new Date(ms);
    let best: { planets: string[]; span: number; side: 'morning' | 'evening' } | null = null;
    const el = PLANETS.map((p) => ({ p, e: A.Elongation(A.Body[p], t) }));
    for (const side of ['evening', 'morning'] as const) {
      const vis = el.filter(({ e }) => e.visibility === side && e.elongation >= 15).map(({ p }) => p);
      if (vis.length < LIMITS.alignMin) continue;
      const span = arcSpan(vis.map((p) => elon(A.Body[p], t)));
      if (span <= LIMITS.alignSpan && (!best || vis.length > best.planets.length)) best = { planets: [...vis], span, side };
    }
    const key = best ? `${best.side}:${best.planets.join(',')}` : '';
    if (best && cur && cur.key === key) {
      cur.end = t;
      if (best.span < cur.span) { cur.span = best.span; cur.peak = t; }
    } else {
      if (cur) out.push(cur);
      cur = best ? { key, peak: t, start: t, end: t, ...best } : null;
    }
  }
  if (cur) out.push(cur);
  // Descartamos ventanas de menos de 3 días (ruido en los bordes)
  return out
    .filter((w) => w.end.getTime() - w.start.getTime() >= 3 * DAY)
    .map(({ key, ...w }: any) => w as Alignment);
}
