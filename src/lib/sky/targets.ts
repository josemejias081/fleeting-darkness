/**
 * Búsqueda de objetos y "objetivos" del planetario, y conversión de horas
 * locales de un lugar (zona horaria IANA) a instantes UTC.
 *
 * Objetivos que entiende el planetario (parámetro ?q= de la URL):
 *   Venus | Moon …           → un cuerpo del Sistema Solar
 *   star:Sirius              → una estrella con nombre
 *   con:Ori                  → una constelación
 *   radiant:PER              → radiante de una lluvia de estrellas
 *   group:Venus,Jupiter      → centra un grupo de cuerpos
 *
 * Horas especiales (parámetro ?t=):
 *   ISO                       → ese instante
 *   evening:ISO | morning:ISO → 50 min tras la puesta / antes de la salida del Sol de ese día
 *   night:ISO                 → mitad de esa noche
 *   predawn:ISO               → 1 h 30 min antes del amanecer (mejor hora para meteoros)
 */
import * as A from 'astronomy-engine';
import type { Catalog } from './catalog';
import { BODIES, type SkyView } from './sky-view';

type V3 = [number, number, number];

export interface SearchItem {
  q: string; // objetivo (formato de arriba)
  label: string;
  kind: string;
  norm: string;
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function buildIndex(cat: Catalog, lang: 'es' | 'en', bodyNames: Record<string, string>, kinds: Record<string, string>): SearchItem[] {
  const items: SearchItem[] = [];
  for (const b of BODIES) items.push({ q: b, label: bodyNames[b], kind: kinds.planet, norm: norm(`${bodyNames[b]} ${b}`) });
  for (const [, [es, en]] of cat.names) items.push({ q: `star:${en}`, label: lang === 'es' ? es : en, kind: kinds.star, norm: norm(`${es} ${en}`) });
  for (const c of cat.cons) items.push({ q: `con:${c.id}`, label: lang === 'es' ? c.es : c.en, kind: kinds.constellation, norm: norm(`${c.es} ${c.en} ${c.id}`) });
  for (const r of cat.radiants) items.push({ q: `radiant:${r.code}`, label: lang === 'es' ? r.es : r.en, kind: kinds.radiant, norm: norm(`${r.es} ${r.en} ${r.code}`) });
  return items;
}

export function search(items: SearchItem[], text: string, max = 8) {
  const t = norm(text.trim());
  if (!t) return [];
  const starts = items.filter((i) => i.norm.split(' ').some((w) => w.startsWith(t)));
  const contains = items.filter((i) => !starts.includes(i) && i.norm.includes(t));
  return [...starts, ...contains].slice(0, max);
}

/** Dirección (vector J2000) y campo recomendado para un objetivo. */
export function resolveTarget(view: SkyView, cat: Catalog, q: string): { vec: V3; fov: number; label: string; marker?: boolean; radius?: number } | null {
  const [kind, arg] = q.includes(':') ? q.split(/:(.*)/s) : ['body', q];
  if (kind === 'body' && (BODIES as readonly string[]).includes(arg)) return { vec: view.bodyVec(arg), fov: 60, label: view.bodyNames[arg] ?? arg };
  if (kind === 'star') {
    for (const [i, [es, en]] of cat.names) {
      if (en === arg || es === arg) return { vec: [cat.starVec[i * 3], cat.starVec[i * 3 + 1], cat.starVec[i * 3 + 2]], fov: 50, label: view.lang === 'es' ? es : en };
    }
  }
  if (kind === 'con') {
    const c = cat.cons.find((x) => x.id === arg);
    if (c) return { vec: c.vec, fov: 70, label: view.lang === 'es' ? c.es : c.en };
  }
  if (kind === 'radiant') {
    const r = cat.radiants.find((x) => x.code === arg);
    if (r) return { vec: r.vec, fov: 90, label: view.lang === 'es' ? r.es : r.en, marker: true };
  }
  if (kind === 'group') {
    const vs = arg.split(',').filter((b) => (BODIES as readonly string[]).includes(b)).map((b) => view.bodyVec(b));
    if (!vs.length) return null;
    const m = vs.reduce((a, v) => [a[0] + v[0], a[1] + v[1], a[2] + v[2]] as V3, [0, 0, 0] as V3);
    const n = Math.hypot(...m);
    const center: V3 = [m[0] / n, m[1] / n, m[2] / n];
    // Campo: el doble de la mayor distancia al centro, entre 6° y 160°
    const maxAng = Math.max(...vs.map((v) => Math.acos(Math.min(1, v[0] * center[0] + v[1] * center[1] + v[2] * center[2])) * 180 / Math.PI));
    return { vec: center, fov: Math.min(160, Math.max(6, maxAng * 3.2)), label: '', radius: maxAng };
  }
  return null;
}

/** Desfase (ms) de una zona horaria en un instante. */
function tzOffset(ms: number, tz: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms)).map((p) => [p.type, p.value]),
  );
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second) - Math.floor(ms / 1000) * 1000;
}

/** Hora de pared de un lugar → instante UTC. */
export function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, tz: string): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const first = guess - tzOffset(guess, tz);
  return new Date(guess - tzOffset(first, tz));
}

/** Instante UTC → { fecha 'AAAA-MM-DD', minutos del día } en la zona del lugar. */
export function utcToZoned(t: Date, tz: string) {
  const local = new Date(t.getTime() + tzOffset(t.getTime(), tz));
  return { date: local.toISOString().slice(0, 10), minutes: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

/** Interpreta ?t= (ver arriba) para un lugar. */
export function resolveTime(spec: string | null, lat: number, lon: number): Date {
  if (!spec) return new Date();
  const [kind, iso] = spec.includes(':') && !/^\d/.test(spec) ? spec.split(/:(.*)/s) : ['at', spec];
  const base = new Date(iso);
  if (isNaN(base.getTime())) return new Date();
  const obs = new A.Observer(lat, lon, 0);
  const from = new Date(base.getTime() - 18 * 3600000);
  const sunset = A.SearchRiseSet(A.Body.Sun, obs, -1, from, 2)?.date;
  const sunrise = A.SearchRiseSet(A.Body.Sun, obs, +1, kind === 'predawn' ? new Date(base.getTime() - 6 * 3600000) : from, 2)?.date;
  const M = 60000;
  switch (kind) {
    case 'evening': return sunset ? new Date(sunset.getTime() + 50 * M) : base;
    case 'morning': return sunrise ? new Date(sunrise.getTime() - 50 * M) : base;
    case 'predawn': return sunrise ? new Date(sunrise.getTime() - 90 * M) : base;
    case 'night': {
      const rise = sunset ? A.SearchRiseSet(A.Body.Sun, obs, +1, sunset, 1)?.date : null;
      return sunset && rise ? new Date((sunset.getTime() + rise.getTime()) / 2) : base;
    }
    default: return base;
  }
}
