/**
 * Mapa del mundo en <canvas> con d3-geo: globo (ortográfica, se gira
 * arrastrando) o plano (Equal Earth). Los mapas de eclipses dibujan sus
 * capas encima con `drawExtra`.
 *
 * Datos: Natural Earth 1:110m vía world-atlas (public/data/world-110m.json).
 */
import { geoOrthographic, geoEqualEarth, geoPath, geoGraticule10, geoCircle, geoArea, type GeoProjection, type GeoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import { withBase } from '../base';

export type LonLat = [number, number];
export interface MapColors { ink: string; ink2: string; rule: string; paper: string; dim: string; amber: string; signal: string }

let world: Promise<{ land: any; borders: any }> | null = null;
function loadWorld() {
  world ??= fetch(withBase('/data/world-110m.json')).then((r) => r.json()).then((topo) => ({
    land: feature(topo, topo.objects.land),
    borders: mesh(topo, topo.objects.countries, (a: unknown, b: unknown) => a !== b),
  }));
  return world;
}

export class WorldMap {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  mode: 'globe' | 'flat';
  rotate: [number, number] = [0, 0];
  zoom = 1;
  projection!: GeoProjection;
  path!: GeoPath;
  colors!: MapColors;
  drawExtra: (m: WorldMap) => void = () => {};
  onClick: (p: LonLat) => void = () => {};
  /** Clic en el mapa plano: permite a quien lo use elegir otra cosa (p. ej. una franja) */
  onPointer: ((x: number, y: number) => boolean) | null = null;
  private data: { land: any; borders: any } | null = null;
  private W = 0; private H = 0; private dpr = 1; private frame = 0;

  constructor(canvas: HTMLCanvasElement, mode: 'globe' | 'flat' = 'globe') {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.mode = mode;
    new ResizeObserver(() => this.resize()).observe(canvas);
    new MutationObserver(() => this.request()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-night'] });
    this.resize();
    this.bind();
    loadWorld().then((d) => { this.data = d; this.request(); });
  }

  centerOn(lon: number, lat: number) { this.rotate = [-lon, -lat]; this.request(); }
  setMode(m: 'globe' | 'flat') { this.mode = m; this.zoom = 1; this.request(); }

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

  private buildProjection() {
    const pad = 12;
    if (this.mode === 'globe') {
      const r = (Math.min(this.W, this.H) / 2 - pad) * this.zoom;
      this.projection = geoOrthographic().rotate(this.rotate).scale(r).translate([this.W / 2, this.H / 2]).clipAngle(90).precision(0.3);
    } else {
      this.projection = geoEqualEarth().rotate([this.rotate[0], 0]).fitExtent([[pad, pad], [this.W - pad, this.H - pad]], { type: 'Sphere' });
      this.projection.scale(this.projection.scale() * this.zoom);
    }
    this.path = geoPath(this.projection, this.ctx);
  }

  render() {
    const s = getComputedStyle(this.canvas);
    const v = (n: string) => s.getPropertyValue(n).trim();
    this.colors = { ink: v('--ink'), ink2: v('--ink-2'), rule: v('--rule'), paper: v('--paper'), dim: v('--paper-dim'), amber: v('--amber'), signal: v('--signal') };
    const { ctx } = this;
    const c = this.colors;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = c.ink;
    ctx.fillRect(0, 0, this.W, this.H);
    this.buildProjection();

    // Océano (la esfera) y retícula
    ctx.beginPath(); this.path({ type: 'Sphere' });
    ctx.fillStyle = c.ink; ctx.fill();
    ctx.strokeStyle = c.rule; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); this.path(geoGraticule10());
    ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1;

    if (this.data) {
      ctx.beginPath(); this.path(this.data.land);
      ctx.fillStyle = c.ink2; ctx.fill();
      ctx.strokeStyle = c.dim; ctx.globalAlpha = 0.6; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.beginPath(); this.path(this.data.borders);
      ctx.globalAlpha = 0.25; ctx.lineWidth = 0.5; ctx.stroke();
      ctx.globalAlpha = 1;
    }
    this.drawExtra(this);
  }

  // ---------- Utilidades de dibujo para las capas ----------
  line(segs: LonLat[][], color: string, width = 1, dash: number[] = [], alpha = 1) {
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.globalAlpha = alpha;
    ctx.beginPath();
    this.path({ type: 'MultiLineString', coordinates: segs });
    ctx.stroke();
    ctx.restore();
  }
  polygon(ring: LonLat[], fill: string, alpha: number) {
    const { ctx } = this;
    // En la esfera, el sentido del anillo decide qué lado es "dentro":
    // si el área sale mayor que media esfera, lo invertimos.
    if (ring.length && (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1])) ring = [...ring, ring[0]];
    let poly = { type: 'Polygon', coordinates: [ring] } as any;
    if (geoArea(poly) > 2 * Math.PI) poly = { type: 'Polygon', coordinates: [[...ring].reverse()] };
    ctx.save();
    ctx.fillStyle = fill; ctx.globalAlpha = alpha;
    ctx.beginPath();
    this.path(poly);
    ctx.fill();
    ctx.restore();
  }
  /** Círculo sobre la esfera (p. ej. hemisferio nocturno: radio 90° en el punto antisolar). */
  circle(center: LonLat, radiusDeg: number, fill: string | null, alpha: number, stroke?: string, dash: number[] = []) {
    const { ctx } = this;
    const g = geoCircle().center(center).radius(radiusDeg).precision(2)();
    ctx.save();
    ctx.beginPath(); this.path(g);
    if (fill) { ctx.fillStyle = fill; ctx.globalAlpha = alpha; ctx.fill(); }
    if (stroke) { ctx.globalAlpha = 1; ctx.strokeStyle = stroke; ctx.setLineDash(dash); ctx.lineWidth = 1; ctx.stroke(); }
    ctx.restore();
  }
  dot(p: LonLat, r: number, fill: string, label?: string) {
    const xy = this.visible(p);
    if (!xy) return;
    const { ctx } = this;
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(xy[0], xy[1], r, 0, Math.PI * 2); ctx.fill();
    if (label) { ctx.font = '500 11px "IBM Plex Mono", monospace'; ctx.fillText(label, xy[0] + r + 4, xy[1] - r - 2); }
  }
  /** Coordenadas en pantalla si el punto está en la cara visible. */
  visible(p: LonLat): [number, number] | null {
    if (this.mode === 'globe') {
      const r = this.projection.rotate();
      const d = Math.PI / 180;
      const lam = (p[0] + r[0]) * d, phi = p[1] * d, phi0 = -r[1] * d;
      const cosc = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(lam);
      if (cosc < 0) return null;
    }
    return this.projection(p) as [number, number];
  }

  private bind() {
    const c = this.canvas;
    let down: { x: number; y: number; rot: [number, number] } | null = null;
    let moved = 0;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      down = { x: e.clientX, y: e.clientY, rot: [...this.rotate] as [number, number] };
      moved = 0;
    });
    c.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      moved = Math.abs(dx) + Math.abs(dy);
      const k = this.mode === 'globe' ? 90 / this.projection.scale() * 2 : 360 / this.W;
      this.rotate = [down.rot[0] + dx * k * 0.5 * (this.mode === 'globe' ? 1 : 2), this.mode === 'globe' ? Math.max(-90, Math.min(90, down.rot[1] - dy * k * 0.5)) : 0];
      this.request();
    });
    c.addEventListener('pointerup', (e) => {
      if (down && moved < 5) {
        const r = c.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top;
        if (!this.onPointer || !this.onPointer(x, y)) {
          const ll = this.projection.invert?.([x, y]);
          if (ll && Number.isFinite(ll[0]) && (this.mode === 'flat' || this.visible(ll as LonLat))) this.onClick(ll as LonLat);
        }
      }
      down = null;
    });
    c.addEventListener('wheel', (e) => {
      if (this.mode !== 'globe') return; // el mapa plano no se amplía (la página sigue desplazándose)
      e.preventDefault();
      this.zoom = Math.max(0.8, Math.min(8, this.zoom * Math.exp(-e.deltaY * 0.0015)));
      this.request();
    }, { passive: false });
  }
}
