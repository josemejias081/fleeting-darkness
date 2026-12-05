/** Punto subsolar (donde el Sol está en el cénit) para dibujar el lado nocturno. */
import * as A from 'astronomy-engine';
import type { LonLat } from './world-map';

export function subsolar(t: Date): LonLat {
  const o = A.VectorObserver(A.GeoVector(A.Body.Sun, t, true), false);
  return [o.longitude, o.latitude];
}
export function sublunar(t: Date): LonLat {
  const o = A.VectorObserver(A.GeoMoon(t), false);
  return [o.longitude, o.latitude];
}
/** Punto opuesto en el globo. */
export const antipode = (p: LonLat): LonLat => [((p[0] + 360) % 360) - 180, -p[1]];
