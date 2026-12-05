/**
 * Lado navegador: descarga los fenómenos ya calculados (/data/events/AAAA.json)
 * sin cargar el motor astronómico completo.
 */
import { withBase } from './base';
import { fromJSON, type SkyEvent, type SkyEventJSON } from './events-types';

const cache = new Map<number, Promise<SkyEvent[]>>();

export function loadYear(year: number): Promise<SkyEvent[]> {
  if (!cache.has(year)) {
    cache.set(year, fetch(withBase(`/data/events/${year}.json`))
      .then((r) => (r.ok ? r.json() : []))
      .then((list: SkyEventJSON[]) => list.map(fromJSON))
      .catch(() => []));
  }
  return cache.get(year)!;
}

/** Fenómenos entre dos fechas (descarga los años necesarios). */
export async function loadRange(from: Date, to: Date): Promise<SkyEvent[]> {
  const years = [];
  for (let y = from.getUTCFullYear(); y <= to.getUTCFullYear(); y++) years.push(loadYear(y));
  return (await Promise.all(years)).flat().filter((e) => e.peak >= from && e.peak < to);
}
