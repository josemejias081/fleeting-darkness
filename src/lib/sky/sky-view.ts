/**
 * Planetario en <canvas>.
 *
 * Cómo funciona, en tres pasos por fotograma:
 *  1. astronomy-engine da la matriz que gira el cielo (ecuatorial J2000) al
 *     horizonte del observador para la fecha elegida.
 *  2. Esa matriz se combina con la orientación de la "cámara" (acimut,
 *     altura) en una sola matriz 3×3, que se aplica a cada estrella.
 *  3. Proyección estereográfica: conserva las formas de las constelaciones
 *     incluso con campos muy amplios, como un ojo de pez suave.
 *
 * Coordenadas del horizonte: x = norte, y = oeste, z = cénit.
 * Acimut: 0 = norte, 90 = este, 180 = sur, 270 = oeste.
 */
import * as A from 'astronomy-engine';
import type { Catalog } from './catalog';
import { moonPath } from '../moon';

export interface Place { lat: number; lon: number; elev?: number; name?: string; tz?: string }
export interface Layers { constellations: boolean; names: boolean; grid: boolean; ecliptic: boolean; ground: boolean }
export interface Marker { vec: [number, number, number]; label: string }
export interface Pick {
  kind: 'planet' | 'star' | 'constellation' | 'marker';
  id: string;
  label: string;
  ra: number; // horas
  dec: number;
  mag?: number;
  alt: number;
  az: number;
}

export const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'] as const;
type V3 = [number, number, number];
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class SkyView {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  cat: Catalog | null = null;
  lang: 'es' | 'en';
  place: Place = { lat: 0, lon: 0 };
  time = new Date();
  az = 180;
  alt = 30;
  fov = 100;
  layers: Layers = { constellations: true, names: true, grid: false, ecliptic: true, ground: true };
  markers: Marker[] = [];
  bodyNames: Record<string, string> = {};
  highlight: string | null = null;
  /** Avisos a la interfaz (cambio de vista, de hora, selección) */
  onChange: () => void = () => {};
  onPick: (p: Pick | null) => void = () => {};

  // Estado calculado en cada fotograma (también lo usa la selección con clic)
  private W = 0; private H = 0; private dpr = 1;
  private M = new Float64Array(9); // EQJ → cámara
  private HZ = new Float64Array(3); // EQJ → altura (componente z del horizonte)
  private scale = 1;
  private bodies: { id: string; vec: V3; mag: number }[] = [];
  private eclVecs: V3[] = [];
  private frame = 0;
  private anim = 0;
  private colors = { ink: '#000', ink2: '#111', rule: '#333', paper: '#eee', dim: '#999', amber: '#fa3' };

  constructor(canvas: HTMLCanvasElement, lang: 'es' | 'en') {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.lang = lang;
    // Eclíptica: círculo de latitud 0 en coordenadas eclípticas, girado a ecuatoriales
    const rot = A.Rotation_ECL_EQJ();
    for (let l = 0; l <= 360; l += 3) {
      const v = A.RotateVector(rot, new A.Vector(Math.cos(l * D2R), Math.sin(l * D2R), 0, new A.AstroTime(0)));
      this.eclVecs.push([v.x, v.y, v.z]);
    }
    new ResizeObserver(() => this.resize()).observe(canvas);
    // Repinta al activar/desactivar la visión nocturna (cambian los colores)
    new MutationObserver(() => this.request()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-night'] });
    this.resize();
    this.bindInput();
  }

  setCatalog(c: Catalog) { this.cat = c; this.request(); }
  setPlace(p: Place) { this.place = p; this.request(); }
  setTime(t: Date) { this.time = t; this.request(); this.onChange(); }
  setView(az: number, alt: number, fov = this.fov) {
    this.az = ((az % 360) + 360) % 360;
    this.alt = clamp(alt, -85, 89.9);
    this.fov = clamp(fov, 4, 200);
    this.request();
    this.onChange();
  }

  /** Movimiento suave hacia una vista (salta directo si el usuario prefiere menos movimiento). */
  animateTo(az: number, alt: number, fov = this.fov) {
    cancelAnimationFrame(this.anim);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return this.setView(az, alt, fov);
    const a0 = this.az, h0 = this.alt, f0 = this.fov;
    const da = ((az - a0 + 540) % 360) - 180; // camino corto
    const t0 = performance.now(), dur = 900;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      this.setView(a0 + da * e, h0 + (alt - h0) * e, f0 + (fov - f0) * e);
      if (k < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }

  /** Acimut y altura de un vector J2000 para la hora y lugar actuales. */
  horizontal(vec: V3): { az: number; alt: number } {
    const rot = A.Rotation_EQJ_HOR(this.time, this.observer());
    const h = A.RotateVector(rot, new A.Vector(vec[0], vec[1], vec[2], new A.AstroTime(this.time)));
    return { alt: Math.asin(clamp(h.z, -1, 1)) * R2D, az: ((Math.atan2(-h.y, h.x) * R2D) + 360) % 360 };
  }

  /** Vector J2000 topocéntrico de un cuerpo del Sistema Solar. */
  bodyVec(id: string, t = this.time): V3 {
    const v = A.Equator(A.Body[id as 'Sun'], t, this.observer(), false, true).vec;
    const n = Math.hypot(v.x, v.y, v.z);
    return [v.x / n, v.y / n, v.z / n];
  }

  observer() { return new A.Observer(this.place.lat, this.place.lon, this.place.elev ?? 0); }

  request() {
    if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.render(); });
  }

  private resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = this.canvas.getBoundingClientRect();
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.request();
  }

  private readColors() {
    const s = getComputedStyle(this.canvas);
    const v = (n: string) => s.getPropertyValue(n).trim();
    this.colors = { ink: v('--ink'), ink2: v('--ink-2'), rule: v('--rule'), paper: v('--paper'), dim: v('--paper-dim'), amber: v('--amber') };
  }

  /** Prepara las matrices de este fotograma. */
  private setup() {
    const R = A.Rotation_EQJ_HOR(this.time, this.observer()).rot;
    // Matriz EQJ→HOR en notación fila: h_i = Σ_j R[j][i] e_j
    const Rh = (i: number, j: number) => R[j][i];
    const az = this.az * D2R, alt = this.alt * D2R;
    // Base de la cámara en coordenadas del horizonte (N, O, cénit)
    const f = [Math.cos(alt) * Math.cos(az), -Math.cos(alt) * Math.sin(az), Math.sin(alt)];
    const u = [-Math.sin(alt) * Math.cos(az), Math.sin(alt) * Math.sin(az), Math.cos(alt)];
    const r = [-Math.sin(az), -Math.cos(az), 0]; // hacia la derecha = acimut creciente
    const rows = [r, u, f];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      this.M[i * 3 + j] = rows[i][0] * Rh(0, j) + rows[i][1] * Rh(1, j) + rows[i][2] * Rh(2, j);
    }
    for (let j = 0; j < 3; j++) this.HZ[j] = Rh(2, j);
    this.scale = (this.W / 2) / (2 * Math.tan((Math.min(this.fov, 179) * D2R) / 4));
    this.bodies = BODIES.map((id) => ({ id, vec: this.bodyVec(id), mag: A.Illumination(A.Body[id], this.time).mag }));
  }

  /** Proyecta un vector J2000; null si queda detrás de la cámara. */
  private project(x: number, y: number, z: number): [number, number, number] | null {
    const M = this.M;
    const cz = M[6] * x + M[7] * y + M[8] * z;
    if (cz < -0.3) return null;
    const k = (2 / (1 + cz)) * this.scale;
    return [this.W / 2 + k * (M[0] * x + M[1] * y + M[2] * z), this.H / 2 - k * (M[3] * x + M[4] * y + M[5] * z), cz];
  }
  private altOf(x: number, y: number, z: number) { return this.HZ[0] * x + this.HZ[1] * y + this.HZ[2] * z; }

  /** Proyecta un vector del horizonte (az, alt en grados). */
  private projectHor(azDeg: number, altDeg: number) {
    const az = azDeg * D2R, al = altDeg * D2R;
    const h = [Math.cos(al) * Math.cos(az), -Math.cos(al) * Math.sin(az), Math.sin(al)];
    const a = this.az * D2R, b = this.alt * D2R;
    const f = [Math.cos(b) * Math.cos(a), -Math.cos(b) * Math.sin(a), Math.sin(b)];
    const u = [-Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)];
    const r = [-Math.sin(a), -Math.cos(a), 0];
    const dot = (p: number[]) => p[0] * h[0] + p[1] * h[1] + p[2] * h[2];
    const cz = dot(f);
    if (cz < -0.3) return null;
    const k = (2 / (1 + cz)) * this.scale;
    return [this.W / 2 + k * dot(r), this.H / 2 - k * dot(u), cz] as [number, number, number];
  }

  render() {
    const { ctx } = this;
    this.readColors();
    this.setup();
    const c = this.colors;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = c.ink;
    ctx.fillRect(0, 0, this.W, this.H);

    const sun = this.bodies[0];
    const sunAlt = Math.asin(clamp(this.altOf(...sun.vec), -1, 1)) * R2D;
    // De día las estrellas se atenúan (en el cielo real no se verían)
    const daylight = clamp((sunAlt + 12) / 12, 0, 1);
    if (daylight > 0) {
      ctx.globalAlpha = 0.6 * daylight;
      ctx.fillStyle = c.ink2;
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.globalAlpha = 1;
    }

    if (this.layers.grid) this.drawGrid();
    if (this.layers.ecliptic) this.drawPolyline(this.eclVecs, c.amber, 0.45, [4, 6]);
    if (this.layers.constellations && this.cat) for (const pl of this.cat.lines) this.drawLineArray(pl, c.dim, 0.45);
    this.drawStars(1 - 0.85 * daylight);
    if (this.layers.constellations && this.cat) this.drawConstellationNames();
    this.drawMarkers();
    this.drawBodies();
    if (this.layers.ground) this.drawGround();
    this.drawCardinals();
  }

  private drawStars(fade: number) {
    if (!this.cat) return;
    const { ctx, cat } = this;
    const zoom = clamp(Math.sqrt(90 / this.fov), 0.8, 3);
    const limit = clamp(4 + 2.5 * zoom, 4.5, 6.5);
    ctx.fillStyle = this.colors.paper;
    for (let i = 0; i < cat.count; i++) {
      const m = cat.mag[i];
      if (m > limit) break; // ordenadas por brillo
      const x = cat.starVec[i * 3], y = cat.starVec[i * 3 + 1], z = cat.starVec[i * 3 + 2];
      if (this.layers.ground && this.altOf(x, y, z) < 0) continue;
      const p = this.project(x, y, z);
      if (!p || p[0] < -10 || p[1] < -10 || p[0] > this.W + 10 || p[1] > this.H + 10) continue;
      const r = Math.max(0.5, (limit + 0.5 - m) * 0.42 * zoom);
      ctx.globalAlpha = clamp(1.15 - m / 7, 0.3, 1) * fade;
      ctx.beginPath();
      ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
      ctx.fill();
      if (this.layers.names && fade > 0.3) {
        const name = cat.names.get(i);
        const nameLimit = this.fov > 110 ? 1.6 : this.fov > 50 ? 2.6 : 3.5;
        if (name && m < nameLimit) {
          ctx.globalAlpha = 0.85 * fade;
          ctx.font = '11px "IBM Plex Sans", sans-serif';
          ctx.fillText(name[this.lang === 'es' ? 0 : 1], p[0] + r + 4, p[1] + 4);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawConstellationNames() {
    if (!this.cat) return;
    const { ctx } = this;
    ctx.font = '500 10px "IBM Plex Mono", monospace';
    ctx.fillStyle = this.colors.dim;
    ctx.textAlign = 'center';
    for (const c of this.cat.cons) {
      if (this.fov > 120 && c.rank > 1) continue;
      if (this.fov > 70 && c.rank > 2) continue;
      if (this.layers.ground && this.altOf(...c.vec) < 0) continue;
      const p = this.project(...c.vec);
      if (!p) continue;
      ctx.globalAlpha = 0.75;
      ctx.fillText((this.lang === 'es' ? c.es : c.en).toUpperCase(), p[0], p[1]);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  private drawBodies() {
    const { ctx } = this;
    const c = this.colors;
    for (const b of this.bodies) {
      if (this.layers.ground && this.altOf(...b.vec) < -0.01) continue;
      const p = this.project(...b.vec);
      if (!p) continue;
      const pxPerDeg = this.scale * (2 / (1 + p[2])) * D2R;
      if (b.id === 'Sun') {
        const r = Math.max(6, 0.27 * pxPerDeg);
        ctx.fillStyle = c.amber;
        ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill();
      } else if (b.id === 'Moon') {
        const r = Math.max(6, 0.26 * pxPerDeg);
        ctx.fillStyle = c.ink2;
        ctx.strokeStyle = c.rule;
        ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Fase: la parte iluminada mira hacia el Sol en la pantalla
        const phase = A.MoonPhase(this.time);
        const lit = phase < 180 ? phase : 360 - phase;
        // Dirección hacia el Sol en pantalla: proyectamos un punto un poco
        // desplazado desde la Luna hacia el Sol (funciona aunque el Sol no se vea)
        let ang = 0;
        const s = this.bodies[0].vec, mv = b.vec;
        const q3 = [mv[0] + 0.03 * (s[0] - mv[0]), mv[1] + 0.03 * (s[1] - mv[1]), mv[2] + 0.03 * (s[2] - mv[2])];
        const qn = Math.hypot(q3[0], q3[1], q3[2]);
        const q = this.project(q3[0] / qn, q3[1] / qn, q3[2] / qn);
        if (q) ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
        ctx.save();
        ctx.translate(p[0], p[1]); ctx.rotate(ang); ctx.scale(r / 46, r / 46); ctx.translate(-50, -50);
        ctx.fillStyle = c.paper;
        ctx.fill(new Path2D(moonPath(lit)));
        ctx.restore();
      } else {
        const r = clamp(3.6 - b.mag * 0.5, 2.2, 5.5);
        ctx.fillStyle = c.amber;
        ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill();
        if (this.highlight === b.id) {
          ctx.strokeStyle = c.amber;
          ctx.beginPath(); ctx.arc(p[0], p[1], r + 6, 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.fillStyle = c.amber;
      ctx.font = '500 12px "IBM Plex Sans", sans-serif';
      ctx.fillText(this.bodyNames[b.id] ?? b.id, p[0] + 9, p[1] - 8);
    }
  }

  private drawMarkers() {
    const { ctx } = this;
    for (const m of this.markers) {
      if (this.layers.ground && this.altOf(...m.vec) < 0) continue;
      const p = this.project(...m.vec);
      if (!p) continue;
      ctx.strokeStyle = this.colors.amber;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p[0], p[1], 10, 0, Math.PI * 2);
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { ctx.moveTo(p[0] + dx * 14, p[1] + dy * 14); ctx.lineTo(p[0] + dx * 22, p[1] + dy * 22); }
      ctx.stroke();
      ctx.fillStyle = this.colors.amber;
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.fillText(m.label, p[0] + 16, p[1] + 26);
    }
  }

  private drawLineArray(pl: Float32Array, color: string, alpha: number) {
    const { ctx } = this;
    ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = 1;
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i < pl.length; i += 3) {
      const below = this.layers.ground && this.altOf(pl[i], pl[i + 1], pl[i + 2]) < 0;
      const p = below ? null : this.project(pl[i], pl[i + 1], pl[i + 2]);
      if (!p) { pen = false; continue; }
      if (pen) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
      pen = true;
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawPolyline(vecs: V3[], color: string, alpha: number, dash: number[] = []) {
    this.ctx.setLineDash(dash);
    const arr = new Float32Array(vecs.length * 3);
    vecs.forEach((v, i) => arr.set(v, i * 3));
    this.drawLineArray(arr, color, alpha);
    this.ctx.setLineDash([]);
  }

  private drawGrid() {
    const { ctx } = this;
    ctx.strokeStyle = this.colors.rule; ctx.lineWidth = 1;
    const line = (pts: ([number, number, number] | null)[]) => {
      ctx.beginPath(); let pen = false;
      for (const p of pts) { if (!p) { pen = false; continue; } if (pen) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); pen = true; }
      ctx.stroke();
    };
    for (const alt of [15, 30, 45, 60, 75]) line(Array.from({ length: 121 }, (_, i) => this.projectHor(i * 3, alt)));
    for (let az = 0; az < 360; az += 30) line(Array.from({ length: 31 }, (_, i) => this.projectHor(az, i * 3)));
    // Etiquetas de altura sobre el meridiano que mira la cámara
    ctx.fillStyle = this.colors.dim; ctx.font = '10px "IBM Plex Mono", monospace';
    for (const alt of [15, 30, 45, 60, 75]) { const p = this.projectHor(this.az, alt); if (p) ctx.fillText(`${alt}°`, p[0] + 4, p[1] - 3); }
  }

  /**
   * Suelo: el horizonte es un círculo máximo y la proyección estereográfica
   * transforma círculos en círculos, así que basta con tres puntos para
   * dibujarlo y rellenar el lado de abajo.
   */
  private drawGround() {
    const { ctx } = this;
    const pts: [number, number][] = [];
    const cands = Array.from({ length: 36 }, (_, i) => this.projectHor(i * 10, 0)).filter((p): p is [number, number, number] => !!p && p[2] > -0.25);
    if (cands.length >= 3) {
      const n = cands.length;
      pts.push([cands[0][0], cands[0][1]], [cands[Math.floor(n / 3)][0], cands[Math.floor(n / 3)][1]], [cands[Math.floor((2 * n) / 3)][0], cands[Math.floor((2 * n) / 3)][1]]);
    }
    ctx.fillStyle = this.colors.ink2;
    ctx.strokeStyle = this.colors.paper;
    ctx.lineWidth = 1;
    const circle = pts.length === 3 ? circleFrom3(pts[0], pts[1], pts[2]) : null;
    const nadir = this.projectHor(0, -90);
    ctx.globalAlpha = 0.94;
    ctx.beginPath();
    if (circle && circle.r < 1e5) {
      const nadirInside = nadir ? Math.hypot(nadir[0] - circle.x, nadir[1] - circle.y) < circle.r : this.alt < 0;
      if (nadirInside) ctx.arc(circle.x, circle.y, circle.r, 0, Math.PI * 2);
      else { ctx.rect(0, 0, this.W, this.H); ctx.arc(circle.x, circle.y, circle.r, 0, Math.PI * 2, true); }
      ctx.fill('evenodd');
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(circle.x, circle.y, circle.r, 0, Math.PI * 2); ctx.stroke();
    } else if (cands.length >= 2) {
      // Horizonte casi recto: rellenamos por debajo de la línea
      const [a, b] = [cands[0], cands[cands.length - 1]];
      const below = nadir ? nadir[1] > (a[1] + b[1]) / 2 : true;
      ctx.moveTo(-1e4, a[1] + (b[1] - a[1]) * ((-1e4 - a[0]) / (b[0] - a[0] || 1)));
      ctx.lineTo(1e4, a[1] + (b[1] - a[1]) * ((1e4 - a[0]) / (b[0] - a[0] || 1)));
      ctx.lineTo(1e4, below ? 1e4 : -1e4); ctx.lineTo(-1e4, below ? 1e4 : -1e4);
      ctx.fill();
    } else if (this.alt < 0) {
      ctx.fillRect(0, 0, this.W, this.H);
    }
    ctx.globalAlpha = 1;
  }

  private drawCardinals() {
    const { ctx } = this;
    const es = this.lang === 'es';
    const names = es ? ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    ctx.textAlign = 'center';
    names.forEach((n, i) => {
      const p = this.projectHor(i * 45, 0);
      if (!p || p[0] < 0 || p[0] > this.W || p[1] < 0 || p[1] > this.H) return;
      ctx.fillStyle = i % 2 ? this.colors.dim : this.colors.amber;
      ctx.font = `500 ${i % 2 ? 11 : 13}px "IBM Plex Mono", monospace`;
      ctx.fillText(n, p[0], p[1] + 18);
    });
    ctx.textAlign = 'left';
  }

  /** Objeto más cercano a un punto de la pantalla (para el clic). */
  pick(px: number, py: number): Pick | null {
    this.setup();
    let best: { d: number; p: Pick } | null = null;
    const consider = (vec: V3, d0: number, make: () => Omit<Pick, 'alt' | 'az' | 'ra' | 'dec'>) => {
      if (this.layers.ground && this.altOf(...vec) < 0) return;
      const p = this.project(...vec);
      if (!p) return;
      const d = Math.hypot(p[0] - px, p[1] - py) - d0;
      if (d < 14 && (!best || d < best.d)) {
        const h = this.horizontal(vec);
        const ra = ((Math.atan2(vec[1], vec[0]) * R2D + 360) % 360) / 15;
        best = { d, p: { ...make(), ...h, ra, dec: Math.asin(vec[2]) * R2D } as Pick };
      }
    };
    for (const b of this.bodies) consider(b.vec, 4, () => ({ kind: 'planet', id: b.id, label: this.bodyNames[b.id] ?? b.id, mag: b.mag }));
    if (this.cat) {
      for (let i = 0; i < this.cat.count && this.cat.mag[i] < 5; i++) {
        const v: V3 = [this.cat.starVec[i * 3], this.cat.starVec[i * 3 + 1], this.cat.starVec[i * 3 + 2]];
        const n = this.cat.names.get(i);
        consider(v, n ? 1 : -2, () => ({ kind: 'star', id: `hip-${i}`, label: n ? n[this.lang === 'es' ? 0 : 1] : '', mag: this.cat!.mag[i] }));
      }
    }
    for (const m of this.markers) consider(m.vec, 3, () => ({ kind: 'marker', id: m.label, label: m.label }));
    return (best as { d: number; p: Pick } | null)?.p ?? null;
  }

  private bindInput() {
    const c = this.canvas;
    const pointers = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch0 = 0, fov0 = 0;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = 0;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch0 = Math.hypot(a.x - b.x, a.y - b.y); fov0 = this.fov;
      }
    });
    c.addEventListener('pointermove', (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved += Math.abs(dx) + Math.abs(dy);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0) this.setView(this.az, this.alt, fov0 * (pinch0 / d));
        return;
      }
      cancelAnimationFrame(this.anim);
      const k = this.fov / this.W; // grados por píxel aproximados
      this.setView(this.az - dx * k / Math.max(0.3, Math.cos(this.alt * D2R)), this.alt + dy * k);
    });
    const up = (e: PointerEvent) => {
      if (pointers.size === 1 && moved < 5) {
        const r = c.getBoundingClientRect();
        const p = this.pick(e.clientX - r.left, e.clientY - r.top);
        this.highlight = p?.kind === 'planet' ? p.id : null;
        this.onPick(p);
        this.request();
      }
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch0 = 0;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.setView(this.az, this.alt, this.fov * Math.exp(e.deltaY * 0.0012));
    }, { passive: false });
    c.addEventListener('keydown', (e) => {
      const k = this.fov / 20;
      const map: Record<string, () => void> = {
        ArrowLeft: () => this.setView(this.az - k, this.alt),
        ArrowRight: () => this.setView(this.az + k, this.alt),
        ArrowUp: () => this.setView(this.az, this.alt + k),
        ArrowDown: () => this.setView(this.az, this.alt - k),
        '+': () => this.setView(this.az, this.alt, this.fov / 1.2),
        '=': () => this.setView(this.az, this.alt, this.fov / 1.2),
        '-': () => this.setView(this.az, this.alt, this.fov * 1.2),
      };
      if (map[e.key]) { e.preventDefault(); map[e.key](); }
    });
  }
}

/** Círculo que pasa por tres puntos. */
function circleFrom3(a: [number, number], b: [number, number], c: [number, number]) {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return null;
  const s = (p: [number, number]) => p[0] * p[0] + p[1] * p[1];
  const x = (s(a) * (b[1] - c[1]) + s(b) * (c[1] - a[1]) + s(c) * (a[1] - b[1])) / d;
  const y = (s(a) * (c[0] - b[0]) + s(b) * (a[0] - c[0]) + s(c) * (b[0] - a[0])) / d;
  return { x, y, r: Math.hypot(a[0] - x, a[1] - y) };
}
