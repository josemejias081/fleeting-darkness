/**
 * Ubicación del usuario (solo navegador).
 *
 * Orden de preferencia:
 *  1. La que el usuario guardó (localStorage).
 *  2. Una ciudad de la lista con la misma zona horaria que su navegador
 *     (aproximada, sin pedir permisos).
 *  3. Greenwich.
 * El GPS solo se usa si el usuario pulsa "Usar mi ubicación".
 *
 * Cuando cambia, se emite el evento `fd-location` en window para que cada
 * módulo de la página se recalcule.
 */
import cities from '../data/cities.json';
import type { Place } from './tonight';

export { cities };
const KEY = 'fd-location';

export interface StoredPlace extends Place {
  /** 'saved' = elegida por el usuario; 'tz' = deducida de la zona horaria */
  source: 'saved' | 'tz' | 'default';
}

const browserTz = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'UTC'; }
};

export function getPlace(): StoredPlace {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (typeof p.lat === 'number' && typeof p.lon === 'number') return { ...p, source: 'saved' };
    }
  } catch {}
  const tz = browserTz();
  const match = cities.find((c) => c.tz === tz);
  if (match) return { ...match, source: 'tz' };
  const g = cities.find((c) => c.name === 'Greenwich')!;
  return { ...g, source: 'default' };
}

export function setPlace(p: Place) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
  window.dispatchEvent(new CustomEvent('fd-location', { detail: { ...p, source: 'saved' } }));
}

/** Pide la posición al navegador (GPS / red). La zona horaria es la del navegador. */
export function locateMe(label: string): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('geolocation'));
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        lat: +pos.coords.latitude.toFixed(3),
        lon: +pos.coords.longitude.toFixed(3),
        elev: pos.coords.altitude ?? undefined,
        name: label,
        tz: browserTz(),
      }),
      reject,
      { timeout: 15000, maximumAge: 3600000 },
    );
  });
}

/** Hora local del lugar: "21:34" */
export const fmtLocalTime = (d: Date | null | undefined, p: Place, lang: string) =>
  d ? new Intl.DateTimeFormat(lang, { timeZone: p.tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) : '—';
