/**
 * Formateo de fechas y textos de los fenómenos en cada idioma.
 */
import type { SkyEvent } from './events';
import { ui, type Lang } from '../i18n/ui';

/** "2 ago 2027" — siempre en UTC para que coincida con las fuentes oficiales. */
export const fmtDate = (lang: Lang, d: Date) =>
  new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(d);

/** "10:07" UTC */
export const fmtTime = (d: Date) => d.toISOString().slice(11, 16);

/** Grados con hemisferio: 25.5° N */
export const fmtLat = (v: number) => `${Math.abs(v).toFixed(1)}° ${v >= 0 ? 'N' : 'S'}`;
export const fmtLon = (v: number) => `${Math.abs(v).toFixed(1)}° ${v >= 0 ? 'E' : 'W'}`;

/** Minutos → "1 h 43 min" */
export const fmtMinutes = (m: number) => {
  const h = Math.floor(m / 60), mm = Math.round(m % 60);
  return h ? `${h} h ${mm} min` : `${mm} min`;
};

/** Nombre del fenómeno: "Eclipse solar total" / "Perseidas" */
export function eventName(lang: Lang, e: SkyEvent): string {
  const t = ui[lang];
  if (e.type === 'meteor') return String(e.meta[lang]);
  const kind = t[`kind.${e.kind}` as keyof typeof t] ?? e.kind;
  const base = t[`type.${e.type}` as keyof typeof t];
  return lang === 'es' ? `${base} ${kind}` : `${kind[0].toUpperCase()}${kind.slice(1)} ${base.toLowerCase()}`;
}

/** Dato clave que se muestra en las tablas. */
export function keyFigure(lang: Lang, e: SkyEvent): string {
  const m = e.meta;
  if (e.type === 'meteor') return `ZHR ${m.zhr} · ${ui[lang].zhr}`;
  if (e.type === 'solar') {
    if (typeof m.lat === 'number' && typeof m.lon === 'number') return `${fmtLat(m.lat)} ${fmtLon(m.lon)}`;
    return lang === 'es' ? 'solo zonas polares' : 'polar regions only';
  }
  // Eclipse lunar: duración de la fase más profunda (semiduración × 2)
  const half = e.kind === 'total' ? m.total : e.kind === 'partial' ? m.partial : m.penumbral;
  const label = lang === 'es' ? 'duración' : 'duration';
  return `${label} ${fmtMinutes(2 * Number(half))}`;
}
