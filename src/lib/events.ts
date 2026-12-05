/**
 * Motor de fenómenos astronómicos.
 *
 * Todo se calcula con astronomy-engine (precisión ~1 minuto de arco), así que
 * funciona igual en el servidor (al compilar) que en el navegador (en vivo).
 * No dependemos de ninguna API externa para eclipses ni lluvias de estrellas.
 */
import * as A from 'astronomy-engine';
import showersData from '../data/meteor-showers.json';
import { conjunctions, alignments } from './conjunctions';

import type { SkyEvent } from './events-types';
export * from './events-types';

/** Años para los que se generan datos y fichas al compilar. */
export const YEAR_RANGE = { from: 2020, to: 2035 };

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Eclipses solares entre dos fechas. lat/lon = punto de máximo eclipse. */
export function solarEclipses(from: Date, to: Date): SkyEvent[] {
  const out: SkyEvent[] = [];
  let e = A.SearchGlobalSolarEclipse(from);
  while (e.peak.date < to) {
    out.push({
      id: `solar-${isoDay(e.peak.date)}`,
      type: 'solar',
      kind: e.kind,
      peak: e.peak.date,
      meta: { lat: e.latitude, lon: e.longitude, obscuration: e.obscuration },
    });
    e = A.NextGlobalSolarEclipse(e.peak);
  }
  return out;
}

/** Eclipses lunares. sd_* = semiduración de cada fase, en minutos. */
export function lunarEclipses(from: Date, to: Date): SkyEvent[] {
  const out: SkyEvent[] = [];
  let e = A.SearchLunarEclipse(from);
  while (e.peak.date < to) {
    out.push({
      id: `lunar-${isoDay(e.peak.date)}`,
      type: 'lunar',
      kind: e.kind,
      peak: e.peak.date,
      meta: { penumbral: e.sd_penum, partial: e.sd_partial, total: e.sd_total, obscuration: e.obscuration },
    });
    e = A.NextLunarEclipse(e.peak);
  }
  return out;
}

/**
 * Lluvias de estrellas: el máximo ocurre cuando el Sol alcanza una longitud
 * eclíptica concreta cada año, así que basta con buscar ese instante.
 */
export function meteorShowers(from: Date, to: Date): SkyEvent[] {
  const out: SkyEvent[] = [];
  for (const s of showersData.showers) {
    let start = new Date(from);
    while (start < to) {
      const t = A.SearchSunLongitude(s.solarLon, start, 370);
      if (!t || t.date >= to) break;
      out.push({
        id: `meteor-${s.code.toLowerCase()}-${t.date.getUTCFullYear()}`,
        type: 'meteor',
        kind: s.code,
        peak: t.date,
        meta: { zhr: s.zhr, ra: s.ra, dec: s.dec, v: s.v, es: s.es, en: s.en, parent: s.parent, solarLon: s.solarLon, b: s.b, b2: s.b2 },
      });
      start = new Date(t.date.getTime() + 2 * 86400000);
    }
  }
  return out;
}

/** Conjunciones como fenómenos del calendario. */
export function conjunctionEvents(from: Date, to: Date): SkyEvent[] {
  return conjunctions(from, to).map((c) => ({
    id: `conj-${c.a.toLowerCase()}-${c.b.toLowerCase()}-${isoDay(c.peak)}`,
    type: 'conjunction',
    kind: c.a === 'Moon' ? 'moon' : 'planets',
    peak: c.peak,
    meta: { a: c.a, b: c.b, sep: c.sep, elong: c.elong, side: c.side },
  }));
}

/** Alineaciones ("desfiles") como fenómenos del calendario. */
export function alignmentEvents(from: Date, to: Date): SkyEvent[] {
  return alignments(from, to).map((w) => ({
    id: `align-${isoDay(w.peak)}`,
    type: 'alignment',
    kind: String(w.planets.length),
    peak: w.peak,
    meta: { planets: w.planets.join(','), span: w.span, side: w.side, start: w.start.toISOString(), end: w.end.toISOString() },
  }));
}

/**
 * Todos los fenómenos de un año, en caché: al compilar, muchas páginas piden
 * el mismo año y así solo se calcula una vez.
 */
const yearCache = new Map<number, SkyEvent[]>();
export function eventsForYear(year: number): SkyEvent[] {
  let list = yearCache.get(year);
  if (!list) {
    const from = new Date(Date.UTC(year, 0, 1)), to = new Date(Date.UTC(year + 1, 0, 1));
    list = [
      ...solarEclipses(from, to), ...lunarEclipses(from, to), ...meteorShowers(from, to),
      ...conjunctionEvents(from, to),
      // Ampliamos el margen para no partir en dos una alineación que cruza el año nuevo
      ...alignmentEvents(new Date(from.getTime() - 45 * 86400000), new Date(to.getTime() + 45 * 86400000))
        .filter((e) => e.peak >= from && e.peak < to),
    ].sort((a, b) => a.peak.getTime() - b.peak.getTime());
    yearCache.set(year, list);
  }
  return list;
}

/** Todos los fenómenos entre dos fechas, ordenados cronológicamente. */
export function allEvents(from: Date, to: Date): SkyEvent[] {
  const out: SkyEvent[] = [];
  for (let y = from.getUTCFullYear(); y <= to.getUTCFullYear(); y++) {
    out.push(...eventsForYear(y).filter((e) => e.peak >= from && e.peak < to));
  }
  return out;
}

/** Fase lunar actual: ángulo (0 = nueva, 180 = llena) y fracción iluminada. */
export function moonNow(date = new Date()) {
  const angle = A.MoonPhase(date);
  const illum = A.Illumination(A.Body.Moon, date).phase_fraction;
  const nextFull = A.SearchMoonPhase(180, date, 40)?.date;
  const nextNew = A.SearchMoonPhase(0, date, 40)?.date;
  return { angle, illum, nextFull, nextNew };
}

/** Fecha juliana (días desde el 1 de enero de 4713 a. C.), útil en astronomía. */
export function julianDate(date = new Date()) {
  return new A.AstroTime(date).ut + 2451545.0;
}
