/**
 * Favoritos (solo navegador, localStorage) y exportación a calendario (.ics).
 * Se guarda el fenómeno completo para poder listarlo sin descargar nada.
 */
import type { SkyEventJSON } from './events-types';

const KEY = 'fd-favorites';

export function getFavorites(): SkyEventJSON[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}
function save(list: SkyEventJSON[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {}
  window.dispatchEvent(new CustomEvent('fd-favorites'));
}
export const isFavorite = (id: string) => getFavorites().some((e) => e.id === id);
export function toggleFavorite(e: SkyEventJSON): boolean {
  const list = getFavorites();
  const i = list.findIndex((x) => x.id === e.id);
  if (i >= 0) list.splice(i, 1);
  else list.push(e);
  list.sort((a, b) => a.peak.localeCompare(b.peak));
  save(list);
  return i < 0;
}
export const removeFavorite = (id: string) => save(getFavorites().filter((e) => e.id !== id));

/** Texto iCalendar (RFC 5545). Cada fenómeno: 1 h desde el máximo y aviso el día antes. */
export function toICS(items: { id: string; peak: string; title: string; url: string; description: string }[]) {
  const stamp = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  // Escapa caracteres especiales y corta líneas largas (máx. 75 octetos aprox.)
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  // RFC 5545: líneas de máximo 75 octetos (los acentos ocupan 2 octetos en UTF-8)
  const enc = new TextEncoder();
  const fold = (line: string) => {
    const parts: string[] = [];
    let cur = '', bytes = 0;
    for (const ch of line) {
      const n = enc.encode(ch).length;
      if (bytes + n > (parts.length ? 73 : 74)) { parts.push(cur); cur = ''; bytes = 0; }
      cur += ch; bytes += n;
    }
    parts.push(cur);
    return parts.join('\r\n ');
  };
  const now = stamp(new Date().toISOString());
  const events = items.map((it) => {
    const start = new Date(it.peak);
    const end = new Date(start.getTime() + 3600000);
    return [
      'BEGIN:VEVENT',
      `UID:${it.id}@fleeting-darkness`,
      `DTSTAMP:${now}`,
      `DTSTART:${stamp(start.toISOString())}`,
      `DTEND:${stamp(end.toISOString())}`,
      fold(`SUMMARY:${esc(it.title)}`),
      fold(`DESCRIPTION:${esc(it.description)}`),
      fold(`URL:${it.url}`),
      'BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${esc(it.title)}`), 'TRIGGER:-P1D', 'END:VALARM',
      'END:VEVENT',
    ].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fleeting Darkness//ES', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

/** Descarga un texto como archivo (generado en el propio navegador). */
export function downloadText(name: string, text: string, type = 'text/calendar') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
