/**
 * Geometría de la sombra de la Luna sobre la Tierra (eclipses solares).
 *
 * Método (el mismo que usan los "elementos besselianos"):
 *  - Trabajamos en el "plano fundamental": pasa por el centro de la Tierra y es
 *    perpendicular al eje de la sombra (la recta Sol–Luna).
 *  - En ese plano la sombra es un círculo (umbra) dentro de otro (penumbra),
 *    cuyos radios dependen de la altura sobre el plano porque son conos.
 *  - Un punto del plano a distancia < 1 radio terrestre del centro cae sobre la
 *    superficie; con su altura ζ obtenemos el punto 3D y luego lat/lon.
 *  - Para tener en cuenta el achatamiento de la Tierra, estiramos el eje z
 *    (polo) antes de calcular, de modo que el elipsoide se vuelve una esfera.
 *
 * Todas las distancias del plano fundamental van en radios ecuatoriales terrestres.
 */
import * as A from 'astronomy-engine';

const R_EQ = 6378.137; // km
const B_A = 1 - 1 / 298.257223563; // b/a del elipsoide WGS84
const R_MOON = 1737.4;
const R_SUN = 696000;
const AU = A.KM_PER_AU;

type V3 = [number, number, number];
export type LonLat = [number, number];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const n = norm(a); return [a[0] / n, a[1] / n, a[2] / n]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Estado de la sombra en un instante. */
export interface ShadowState {
  t: Date;
  time: A.AstroTime;
  ex: V3; ey: V3; ez: V3; // ejes del plano fundamental (ez hacia el Sol)
  x0: number; y0: number; // centro de la sombra en el plano
  zM: number; // altura de la Luna sobre el plano
  rm: number; // radio lunar
  tanf1: number; tanf2: number; // semiángulos de los conos de penumbra y umbra
}

export function shadowAt(t: Date): ShadowState {
  const time = new A.AstroTime(t);
  const rot = A.Rotation_EQJ_EQD(time);
  const s = A.RotateVector(rot, A.GeoVector(A.Body.Sun, time, true));
  const m = A.RotateVector(rot, A.GeoMoon(time));
  // km, con el eje polar estirado para que la Tierra sea una esfera
  const S: V3 = [s.x * AU, s.y * AU, (s.z * AU) / B_A];
  const M: V3 = [m.x * AU, m.y * AU, (m.z * AU) / B_A];
  const ez = unit(sub(S, M));
  const ex = unit(cross([0, 0, 1], ez));
  const ey = cross(ez, ex);
  const D = norm(sub(S, M));
  return {
    t, time, ex, ey, ez,
    x0: dot(M, ex) / R_EQ, y0: dot(M, ey) / R_EQ, zM: dot(M, ez) / R_EQ,
    rm: R_MOON / R_EQ, tanf1: (R_SUN + R_MOON) / D, tanf2: (R_SUN - R_MOON) / D,
  };
}

/** Radio (con signo) de la umbra a la altura ζ. Negativo = antumbra (eclipse anular). */
export const umbraR = (s: ShadowState, z: number) => s.rm - (s.zM - z) * s.tanf2;
export const penumbraR = (s: ShadowState, z: number) => s.rm + (s.zM - z) * s.tanf1;

/** Punto del plano fundamental → lat/lon en la superficie (null si no toca la Tierra). */
export function toLonLat(s: ShadowState, xi: number, eta: number): LonLat | null {
  const r2 = xi * xi + eta * eta;
  if (r2 > 1) return null;
  const zeta = Math.sqrt(1 - r2);
  const v: V3 = [0, 1, 2].map((i) => R_EQ * (xi * s.ex[i] + eta * s.ey[i] + zeta * s.ez[i])) as V3;
  v[2] *= B_A; // deshacemos el estiramiento
  const obs = A.VectorObserver(new A.Vector(v[0] / AU, v[1] / AU, v[2] / AU, s.time), true);
  return [obs.longitude, obs.latitude];
}

/** Punto del borde de la sombra en una dirección θ (radianes) del plano. */
function edgePoint(s: ShadowState, which: 'umbra' | 'penumbra', dx: number, dy: number): LonLat | null {
  const radius = which === 'umbra' ? umbraR : penumbraR;
  let zeta = Math.sqrt(Math.max(0, 1 - s.x0 * s.x0 - s.y0 * s.y0));
  let xi = 0, eta = 0;
  // Unas pocas iteraciones: el radio depende de ζ y ζ del punto
  for (let i = 0; i < 4; i++) {
    const L = Math.abs(radius(s, zeta));
    xi = s.x0 + L * dx; eta = s.y0 + L * dy;
    const r2 = xi * xi + eta * eta;
    if (r2 > 1) return null;
    zeta = Math.sqrt(1 - r2);
  }
  return toLonLat(s, xi, eta);
}

/** Contorno de la umbra o penumbra en el suelo (para la animación). Tramos separados donde sale de la Tierra. */
export function shadowOutline(s: ShadowState, which: 'umbra' | 'penumbra', n = 90): LonLat[][] {
  const segs: LonLat[][] = [];
  let cur: LonLat[] = [];
  for (let i = 0; i <= n; i++) {
    const th = (i / n) * Math.PI * 2;
    const p = edgePoint(s, which, Math.cos(th), Math.sin(th));
    if (p) cur.push(p);
    else if (cur.length) { segs.push(cur); cur = []; }
  }
  const closed = cur.length > 0 && segs.length > 0 && segs[0].length > 0 && edgePoint(s, which, 1, 0) !== null;
  if (cur.length) segs.push(cur);
  // θ = 0 y θ = 2π son el mismo punto: si ambos extremos tocan la Tierra, unimos el último tramo con el primero
  if (closed && segs.length > 1) {
    const last = segs.pop()!;
    segs[0] = [...last, ...segs[0]];
  }
  return segs;
}

export interface SolarPath {
  central: LonLat[][];
  north: LonLat[][]; // límites de la umbra/antumbra
  south: LonLat[][];
  penNorth: LonLat[][]; // límites de la zona de eclipse parcial
  penSouth: LonLat[][];
  /** Primer y último instante en que el eje de la sombra toca la Tierra */
  centralStart?: Date;
  centralEnd?: Date;
  /** Ancho de la franja en el máximo (km) */
  width?: number;
  /** Velocidad de la sombra en el máximo (km/s) */
  speed?: number;
  /** Ventana con penumbra sobre la Tierra (para la animación) */
  start: Date;
  end: Date;
}

const haversine = (a: LonLat, b: LonLat) => {
  const R = 6371, d = Math.PI / 180;
  const dLat = (b[1] - a[1]) * d, dLon = (b[0] - a[0]) * d;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * d) * Math.cos(b[1] * d) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/** Calcula la franja completa alrededor del máximo (muestreo cada `stepMin` minutos). */
export function solarPath(peak: Date, stepMin = 1): SolarPath {
  const lines = { central: [] as LonLat[][], north: [] as LonLat[][], south: [] as LonLat[][], penNorth: [] as LonLat[][], penSouth: [] as LonLat[][] };
  const cur: Record<keyof typeof lines, LonLat[]> = { central: [], north: [], south: [], penNorth: [], penSouth: [] };
  const push = (k: keyof typeof lines, p: LonLat | null) => {
    if (p) cur[k].push(p);
    else if (cur[k].length) { lines[k].push(cur[k]); cur[k] = []; }
  };
  let centralStart: Date | undefined, centralEnd: Date | undefined, start: Date | undefined, end: Date | undefined;
  let width: number | undefined, speed: number | undefined;
  const step = stepMin * 60000;
  let prev = shadowAt(new Date(peak.getTime() - 4 * 3600000 - step));
  for (let ms = peak.getTime() - 4 * 3600000; ms <= peak.getTime() + 4 * 3600000; ms += step) {
    const s = shadowAt(new Date(ms));
    const r = Math.hypot(s.x0, s.y0);
    // Dirección del movimiento de la sombra en el plano → perpendicular para los límites
    const vx = s.x0 - prev.x0, vy = s.y0 - prev.y0, vn = Math.hypot(vx, vy) || 1;
    const nx = -vy / vn, ny = vx / vn;
    prev = s;
    const onEarth = r < 1 + Math.abs(penumbraR(s, 0));
    if (onEarth) { start ??= s.t; end = s.t; }
    const c = toLonLat(s, s.x0, s.y0);
    if (c) { centralStart ??= s.t; centralEnd = s.t; }
    push('central', c);
    const n = edgePoint(s, 'umbra', nx, ny), so = edgePoint(s, 'umbra', -nx, -ny);
    push('north', n);
    push('south', so);
    push('penNorth', edgePoint(s, 'penumbra', nx, ny));
    push('penSouth', edgePoint(s, 'penumbra', -nx, -ny));
    if (Math.abs(ms - peak.getTime()) < step / 2 && n && so) width = haversine(n, so);
  }
  for (const k of Object.keys(lines) as (keyof typeof lines)[]) if (cur[k].length) lines[k].push(cur[k]);
  // Velocidad en el máximo: distancia recorrida por el punto central en 1 minuto
  const a = toLonLat(shadowAt(peak), shadowAt(peak).x0, shadowAt(peak).y0);
  const b2 = shadowAt(new Date(peak.getTime() + 60000));
  const b = toLonLat(b2, b2.x0, b2.y0);
  if (a && b) speed = haversine(a, b) / 60;
  return { ...lines, centralStart, centralEnd, width, speed, start: start ?? peak, end: end ?? peak };
}

/** Circunstancias locales de un eclipse solar en un punto (null si no se ve). */
export function localCircumstances(peak: Date, lat: number, lon: number) {
  const obs = new A.Observer(lat, lon, 0);
  const e = A.SearchLocalSolarEclipse(new Date(peak.getTime() - 86400000), obs);
  if (Math.abs(e.peak.time.date.getTime() - peak.getTime()) > 86400000) return null;
  const visible = e.peak.altitude > -1;
  return {
    kind: e.kind,
    obscuration: e.obscuration,
    visible,
    partialBegin: e.partial_begin,
    totalBegin: e.total_begin,
    peak: e.peak,
    totalEnd: e.total_end,
    partialEnd: e.partial_end,
    duration: e.total_begin && e.total_end ? (e.total_end.time.date.getTime() - e.total_begin.time.date.getTime()) / 1000 : 0,
  };
}
