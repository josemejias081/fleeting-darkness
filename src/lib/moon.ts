/**
 * Dibuja la fase lunar como un trazado SVG.
 * angle: 0 = luna nueva, 90 = cuarto creciente, 180 = llena, 270 = cuarto menguante.
 * Vista desde el hemisferio norte (creciente iluminada por la derecha).
 */
export function moonPath(angle: number, cx = 50, cy = 50, r = 46): string {
  const a = ((angle % 360) + 360) % 360;
  const waxing = a < 180;
  const crescent = Math.cos((a * Math.PI) / 180) > 0;
  const rx = Math.abs(Math.cos((a * Math.PI) / 180)) * r;
  const outerSweep = waxing ? 1 : 0;
  const termSweep = waxing === crescent ? 0 : 1;
  return [
    `M ${cx} ${cy - r}`,
    `A ${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r}`,
    `A ${rx.toFixed(2)} ${r} 0 0 ${termSweep} ${cx} ${cy - r}`,
    'Z',
  ].join(' ');
}
