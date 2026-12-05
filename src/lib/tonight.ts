/**
 * "Esta noche": qué se ve desde una ubicación concreta.
 *
 * Calcula la noche en curso (o la siguiente), los crepúsculos y, para la Luna
 * y los cinco planetas a simple vista, cuándo están por encima del horizonte
 * con el cielo ya oscuro, a qué altura y en qué dirección mirar.
 */
import * as A from 'astronomy-engine';

export interface Place {
  lat: number;
  lon: number;
  /** Altitud en metros (opcional) */
  elev?: number;
  name: string;
  /** Zona horaria IANA para mostrar las horas, p. ej. "America/Caracas" */
  tz: string;
}

export interface BodyTonight {
  body: string;
  mag: number;
  constellation: string;
  /** Intervalo visible con cielo oscuro (Sol < −6°) y el cuerpo > 5° de altura */
  from?: Date;
  to?: Date;
  /** Mejor momento: máxima altura dentro de ese intervalo */
  best?: Date;
  alt?: number;
  az?: number;
}

export interface Night {
  sunset: Date | null;
  sunrise: Date | null;
  /** Fin/inicio del crepúsculo astronómico (Sol a −18°). null en noches claras de verano en latitudes altas */
  dusk: Date | null;
  dawn: Date | null;
  bodies: BodyTonight[];
}

const BODIES = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'] as const;
const H = 3600000;
const MIN_ALT = 5;
const DARK_SUN = -6; // fin del crepúsculo civil: ya se ven planetas brillantes

const altAz = (body: A.Body, t: Date, obs: A.Observer) => {
  const eq = A.Equator(body, t, obs, true, true);
  const hor = A.Horizon(t, obs, eq.ra, eq.dec, 'normal');
  return { alt: hor.altitude, az: hor.azimuth, ra: eq.ra, dec: eq.dec };
};

/** Calcula la noche en curso o la próxima para un lugar. */
export function tonight(place: Place, now = new Date()): Night {
  const obs = new A.Observer(place.lat, place.lon, place.elev ?? 0);
  const t = (x: A.AstroTime | null) => (x ? x.date : null);

  // ¿Ya es de noche? Entonces la noche empezó con la puesta anterior.
  const prevSet = t(A.SearchRiseSet(A.Body.Sun, obs, -1, new Date(now.getTime() - 24 * H), 1));
  const riseAfterPrev = prevSet ? t(A.SearchRiseSet(A.Body.Sun, obs, +1, prevSet, 1)) : null;
  const inNight = prevSet && riseAfterPrev && prevSet <= now && riseAfterPrev > now;
  const sunset = inNight ? prevSet : t(A.SearchRiseSet(A.Body.Sun, obs, -1, now, 1));
  const sunrise = sunset ? t(A.SearchRiseSet(A.Body.Sun, obs, +1, sunset, 1)) : null;
  const dusk = sunset ? t(A.SearchAltitude(A.Body.Sun, obs, -1, sunset, 1, -18)) : null;
  const dawn = dusk ? t(A.SearchAltitude(A.Body.Sun, obs, +1, dusk, 1, -18)) : null;

  // Ventana de muestreo: de la puesta a la salida (o 12 h si es sol de medianoche / noche polar)
  const start = sunset ?? now;
  const end = sunrise ?? new Date(start.getTime() + 12 * H);
  const step = 10 * 60000;

  const bodies: BodyTonight[] = BODIES.map((name) => {
    const body = A.Body[name];
    const mid = new Date((start.getTime() + end.getTime()) / 2);
    const { ra, dec } = altAz(body, mid, obs);
    const info: BodyTonight = {
      body: name,
      mag: A.Illumination(body, mid).mag,
      constellation: A.Constellation(ra, dec).name,
    };
    for (let ms = start.getTime(); ms <= end.getTime(); ms += step) {
      const when = new Date(ms);
      if (altAz(A.Body.Sun, when, obs).alt > DARK_SUN) continue;
      const p = altAz(body, when, obs);
      if (p.alt < MIN_ALT) continue;
      info.from ??= when;
      info.to = when;
      if (info.alt === undefined || p.alt > info.alt) Object.assign(info, { best: when, alt: p.alt, az: p.az });
    }
    return info;
  });

  return { sunset, sunrise, dusk, dawn, bodies };
}

/** Azimut → punto cardinal (N, NE, E…). Se traduce O/W según idioma. */
export function cardinal(az: number, lang: 'es' | 'en') {
  const es = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const en = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return (lang === 'es' ? es : en)[Math.round(az / 45) % 8];
}
