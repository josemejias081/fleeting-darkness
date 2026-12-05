/**
 * ¿Se ve este fenómeno desde un lugar? Criterios sencillos y explicables:
 *  - Eclipse solar: el Sol está sobre el horizonte en algún momento del eclipse local.
 *  - Eclipse lunar: la Luna está sobre el horizonte en el máximo o en algún contacto de la fase más profunda.
 *  - Lluvia de estrellas: el radiante sube a más de 20° con el cielo oscuro la noche del máximo.
 *  - Conjunción / alineación: a la hora recomendada (anochecer, amanecer o medianoche)
 *    los cuerpos están a más de 5° sobre el horizonte.
 */
import * as A from 'astronomy-engine';
import type { SkyEvent } from './events-types';
import { localCircumstances } from './eclipse/solar-path';
import { resolveTime } from './sky/targets';

const H = 3600000;

function altitude(body: A.Body, t: Date, obs: A.Observer) {
  const eq = A.Equator(body, t, obs, true, true);
  return A.Horizon(t, obs, eq.ra, eq.dec, 'normal').altitude;
}

export function isVisible(e: SkyEvent, lat: number, lon: number): boolean {
  const obs = new A.Observer(lat, lon, 0);
  const m = e.meta as Record<string, any>;
  switch (e.type) {
    case 'solar': {
      const lc = localCircumstances(e.peak, lat, lon);
      if (!lc || lc.obscuration <= 0) return false;
      return [lc.partialBegin, lc.peak, lc.partialEnd].some((ev) => ev.altitude > 0);
    }
    case 'lunar': {
      const half = (e.kind === 'total' ? m.total : e.kind === 'partial' ? m.partial : m.penumbral) as number;
      return [-half, 0, half].some((min) => altitude(A.Body.Moon, new Date(e.peak.getTime() + min * 60000), obs) > 0);
    }
    case 'meteor': {
      // Radiante como "estrella" fija; noche del máximo, cada 30 min con el Sol bajo −12°
      A.DefineStar(A.Body.Star2, m.ra / 15, m.dec, 1000);
      for (let ms = e.peak.getTime() - 12 * H; ms <= e.peak.getTime() + 12 * H; ms += H / 2) {
        const t = new Date(ms);
        if (altitude(A.Body.Sun, t, obs) < -12 && altitude(A.Body.Star2, t, obs) > 20) return true;
      }
      return false;
    }
    case 'conjunction':
    case 'alignment': {
      const side = m.side === 'evening' ? 'evening' : m.side === 'morning' ? 'morning' : 'night';
      const t = resolveTime(`${side}:${e.peak.toISOString()}`, lat, lon);
      const bodies: string[] = e.type === 'conjunction' ? [m.a, m.b] : String(m.planets).split(',');
      const up = bodies.filter((b) => altitude(A.Body[b as 'Moon'], t, obs) > 5).length;
      return e.type === 'conjunction' ? up === 2 : up >= 3;
    }
  }
  return false;
}
