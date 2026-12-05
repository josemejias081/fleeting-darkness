/**
 * Genera las filas de la tabla de fenómenos. Se usa al compilar (HTML inicial)
 * y en el navegador (para recalcular con la fecha real del visitante).
 */
import type { SkyEvent } from '../lib/events-types';
import { eventName, fmtDate, fmtTime, keyFigure } from '../lib/format';
import { ui, href, type Lang } from '../i18n/ui';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function eventRowsHTML(lang: Lang, events: SkyEvent[]): string {
  const t = ui[lang];
  return events
    .map((e) => {
      const url = href(lang, `events/${e.id}`);
      return `<tr data-href="${url}">
  <td class="mono"><time datetime="${e.peak.toISOString()}">${fmtDate(lang, e.peak)}</time> <span class="dim">${e.type === 'alignment' ? '' : fmtTime(e.peak)}</span></td>
  <td><span class="tag" data-type="${e.type}">${esc(t[`type.${e.type}` as keyof typeof t])}</span></td>
  <td><a href="${url}">${esc(eventName(lang, e))}</a></td>
  <td class="mono dim">${esc(keyFigure(lang, e))}</td>
</tr>`;
    })
    .join('');
}
