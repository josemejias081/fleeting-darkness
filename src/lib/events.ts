/**
 * Motor de fenómenos astronómicos.
 *
 * Todo se calcula con astronomy-engine (precisión ~1 minuto de arco), así que
 * funciona igual en el servidor (al compilar) que en el navegador (en vivo).
 * No dependemos de ninguna API externa para eclipses ni lluvias de estrellas.
 */
import * as A from 'astronomy-engine';
import showersData from '../data/meteor-showers.json';

export type EventType = 'solar' | 'lunar' | 'meteor';

export interface SkyEvent {
  /** Identificador estable, usado en la URL: p. ej. "solar-2027-08-02" */
  id: string;
  type: EventType;
  /** Subtipo: total, anular, parcial, penumbral… o el código de la lluvia */
  kind: string;
  /** Instante del máximo (UTC) */
  peak: Date;
  /** Datos extra según el tipo */
  meta: Record<string, number | string | undefined>;
}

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
        meta: { zhr: s.zhr, ra: s.ra, dec: s.dec, v: s.v, es: s.es, en: s.en, parent: s.parent },
      });
      start = new Date(t.date.getTime() + 2 * 86400000);
    }
  }
  return out;
}

/** Todos los fenómenos entre dos fechas, ordenados cronológicamente. */
export function allEvents(from: Date, to: Date): SkyEvent[] {
  return [...solarEclipses(from, to), ...lunarEclipses(from, to), ...meteorShowers(from, to)]
    .sort((a, b) => a.peak.getTime() - b.peak.getTime());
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

/** Serializa un evento para pasarlo al navegador como JSON. */
export const toJSON = (e: SkyEvent) => ({ ...e, peak: e.peak.toISOString() });
