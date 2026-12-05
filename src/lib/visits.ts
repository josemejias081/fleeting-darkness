/**
 * Contador de visitas con GoatCounter (https://www.goatcounter.com):
 * sin cookies y sin identificar a nadie; solo suma visitas.
 *
 * - El script oficial (count.js) registra la visita. No cuenta en localhost.
 * - La cifra total pública se lee de /counter/TOTAL.json (requiere activar en
 *   GoatCounter: Settings → "Allow adding visitor counts on your website").
 *   Si no está activado o falla, el contador simplemente no se muestra.
 */
export const GOATCOUNTER = 'https://fleeting-darkness.goatcounter.com';

/** 12408 → "12 408" (espacio fino como separador, legible en ES y EN) */
const group = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export async function showVisits(el: HTMLElement) {
  try {
    const r = await fetch(`${GOATCOUNTER}/counter/TOTAL.json`);
    if (!r.ok) return;
    const d = (await r.json()) as { count?: string };
    const n = Number(String(d.count ?? '').replace(/\D/g, ''));
    if (!Number.isFinite(n) || n <= 0) return;
    el.querySelector('[data-n]')!.textContent = group(n);
    el.hidden = false;
  } catch {
    /* sin red o servicio caído: no mostramos nada */
  }
}
