/**
 * Wegplanung im Hafenbecken: Raster mit Abstand zum nächsten Hindernis
 * (Stege, Mauern, Boote, Dalben) und A*-Suche mit Vorliebe für die Mitte
 * des Fahrwassers. Unabhängig vom konkreten Hafen – funktioniert auch für
 * später selbst gebaute Häfen.
 */
import type { Harbor } from '../harbor/harbor';
import { closestOnSegment, pointInPolygon, type Vec2 } from '../physics/vec';

const RES = 0.5;
/** über diesen Abstand hinaus interessiert die genaue Entfernung nicht [m] */
const MAX_CLEAR = 10;

export class WaterGrid {
  readonly minX: number;
  readonly minY: number;
  readonly nx: number;
  readonly ny: number;
  /** Abstand der Zellmitte zum nächsten Hindernis [m] (0 = im Hindernis) */
  readonly clear: Float32Array;

  constructor(h: Harbor) {
    const b = h.bounds;
    this.minX = b.minX;
    this.minY = b.minY;
    this.nx = Math.ceil((b.maxX - b.minX) / RES);
    this.ny = Math.ceil((b.maxY - b.minY) / RES);
    this.clear = new Float32Array(this.nx * this.ny).fill(MAX_CLEAR);
    const polys = h.solids.map((s) => {
      const xs = s.poly.map((p) => p.x);
      const ys = s.poly.map((p) => p.y);
      return { poly: s.poly, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
    for (let j = 0; j < this.ny; j++) {
      for (let i = 0; i < this.nx; i++) {
        const p = this.center(i, j);
        let d = MAX_CLEAR;
        for (const o of polys) {
          if (p.x < o.x0 - d || p.x > o.x1 + d || p.y < o.y0 - d || p.y > o.y1 + d) continue;
          if (p.x >= o.x0 && p.x <= o.x1 && p.y >= o.y0 && p.y <= o.y1 && pointInPolygon(p, o.poly)) {
            d = 0;
            break;
          }
          for (let k = 0; k < o.poly.length; k++) {
            const q = closestOnSegment(p, o.poly[k], o.poly[(k + 1) % o.poly.length]);
            d = Math.min(d, Math.hypot(p.x - q.x, p.y - q.y));
          }
        }
        if (d > 0) {
          for (const c of h.piles) d = Math.min(d, Math.max(0, Math.hypot(p.x - c.pos.x, p.y - c.pos.y) - c.radius));
        }
        this.clear[j * this.nx + i] = d;
      }
    }
  }

  center(i: number, j: number): Vec2 {
    return { x: this.minX + (i + 0.5) * RES, y: this.minY + (j + 0.5) * RES };
  }

  cell(p: Vec2): [number, number] {
    return [Math.floor((p.x - this.minX) / RES), Math.floor((p.y - this.minY) / RES)];
  }

  clearanceAt(p: Vec2): number {
    const [i, j] = this.cell(p);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return 0;
    return this.clear[j * this.nx + i];
  }

  /** Frei befahrbare Strecke a→b mit mindestens `minClear` Abstand. */
  lineFree(a: Vec2, b: Vec2, minClear: number): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (RES / 2));
    for (let k = 0; k <= n; k++) {
      const t = n ? k / n : 0;
      if (this.clearanceAt({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }) < minClear) return false;
    }
    return true;
  }

  /**
   * Weg von a nach b (A*, 8 Nachbarn). Kosten bevorzugen große Abstände
   * (Mitte des Fahrwassers). Start und Ziel dürfen etwas enger liegen.
   * Rückgabe: geglättete Wegpunkte oder null.
   */
  path(a: Vec2, b: Vec2, minClear: number): Vec2[] | null {
    const nx = this.nx;
    const ny = this.ny;
    const [si, sj] = this.cell(a);
    const [gi, gj] = this.cell(b);
    if (si < 0 || sj < 0 || si >= nx || sj >= ny || gi < 0 || gj < 0 || gi >= nx || gj >= ny) return null;
    const start = sj * nx + si;
    const goal = gj * nx + gi;
    // Start/Ziel-Umgebung freigeben (die Yacht liegt dort ggf. enger)
    const ok = (idx: number) => {
      const c = this.clear[idx];
      if (c >= minClear) return true;
      const i = idx % nx;
      const j = (idx - i) / nx;
      const near = (ci: number, cj: number) => Math.hypot(i - ci, j - cj) * RES < 4;
      return c > 0.3 && (near(si, sj) || near(gi, gj));
    };
    const g = new Float32Array(nx * ny).fill(Infinity);
    const from = new Int32Array(nx * ny).fill(-1);
    const closed = new Uint8Array(nx * ny);
    // binärer Heap über [f, idx]
    const heap: number[] = [];
    const fval = new Float32Array(nx * ny);
    const push = (idx: number) => {
      heap.push(idx);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (fval[heap[p]] <= fval[heap[k]]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        k = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1;
          const r = l + 1;
          let m = k;
          if (l < heap.length && fval[heap[l]] < fval[heap[m]]) m = l;
          if (r < heap.length && fval[heap[r]] < fval[heap[m]]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          k = m;
        }
      }
      return top;
    };
    const h = (i: number, j: number) => Math.hypot(i - gi, j - gj) * RES;
    g[start] = 0;
    fval[start] = h(si, sj);
    push(start);
    const nb = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, Math.SQRT2],
      [1, -1, Math.SQRT2],
      [-1, 1, Math.SQRT2],
      [-1, -1, Math.SQRT2],
    ];
    while (heap.length) {
      const cur = pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const ci = cur % nx;
      const cj = (cur - ci) / nx;
      for (const [di, dj, len] of nb) {
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
        const idx = nj * nx + ni;
        if (closed[idx] || !ok(idx)) continue;
        // Mitte des Fahrwassers bevorzugen
        const cost = len * RES * (1 + 3 / Math.max(0.5, this.clear[idx]));
        const ng = g[cur] + cost;
        if (ng < g[idx]) {
          g[idx] = ng;
          from[idx] = cur;
          fval[idx] = ng + h(ni, nj);
          push(idx);
        }
      }
    }
    if (from[goal] < 0 && goal !== start) return null;
    const raw: Vec2[] = [];
    for (let k = goal; k >= 0; k = from[k]) {
      raw.push(this.center(k % nx, Math.floor(k / nx)));
      if (k === start) break;
    }
    raw.reverse();
    raw[0] = { ...a };
    raw[raw.length - 1] = { ...b };
    // glätten: so weit wie möglich geradeaus, solange frei
    const out: Vec2[] = [raw[0]];
    let k = 0;
    while (k < raw.length - 1) {
      let m = raw.length - 1;
      while (m > k + 1 && !this.lineFree(raw[k], raw[m], Math.min(minClear, this.clearanceAt(raw[k]), this.clearanceAt(raw[m])) * 0.95)) m--;
      out.push(raw[m]);
      k = m;
    }
    return out;
  }
}
