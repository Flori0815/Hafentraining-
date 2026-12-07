/**
 * Kontaktmodell: Rumpfkontur gegen Dalben (Kreise) und feste Polygone
 * (Stege, Mauern, andere Boote). Penalty-Verfahren mit Feder/Dämpfer
 * (entspricht Fender/Scheuerleiste) und Coulomb-Reibung.
 */
import { clamp, dot, pointInPolygon, sub, type Vec2 } from './vec';
import type { ExternalForce, Yacht } from './yacht';
import type { FenderCollider } from './fenders';

export interface CircleObstacle {
  id: string;
  pos: Vec2;
  radius: number;
}

/** Weicher Kreis, z. B. Fender eines Nachbarboots */
export interface SoftCircle {
  id: string;
  pos: Vec2;
  r: number;
  k: number;
}

export interface PolygonObstacle {
  id: string;
  kind: 'pier' | 'wall' | 'boat';
  poly: Vec2[];
}

export interface Contact {
  obstacleId: string;
  kind: 'pile' | PolygonObstacle['kind'];
  point: Vec2;
  normal: Vec2; // zeigt vom Hindernis zum Boot
  depth: number;
  /** Annäherungsgeschwindigkeit bei Kontakt [m/s] (>0 = aufeinander zu) */
  approachSpeed: number;
  force: number;
  /** über welchen Körper der Kontakt läuft: Rumpf oder ein Fender */
  via: 'hull' | 'fender';
  fenderId?: string;
}

const STIFFNESS = 1.5e5; // N/m
const FRICTION = 0.3;

function closestOnPolygon(p: Vec2, poly: Vec2[]): { point: Vec2; dist: number; edgeNormal: Vec2 } {
  // ohne Zwischenobjekte (heißer Pfad); dieselbe Rechnung wie closestOnSegment, Ergebnis bitgleich
  let bx = poly[0].x;
  let by = poly[0].y;
  let bd = Infinity;
  let bi = -1;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const l2 = abx * abx + aby * aby;
    let qx: number;
    let qy: number;
    if (l2 < 1e-12) {
      qx = a.x;
      qy = a.y;
    } else {
      const t = clamp(((p.x - a.x) * abx + (p.y - a.y) * aby) / l2, 0, 1);
      qx = a.x + abx * t;
      qy = a.y + aby * t;
    }
    const d = Math.hypot(p.x - qx, p.y - qy);
    if (d < bd) {
      bd = d;
      bx = qx;
      by = qy;
      bi = i;
    }
  }
  if (bi < 0) return { point: poly[0], dist: Infinity, edgeNormal: { x: 0, y: 0 } };
  const a = poly[bi];
  const b = poly[(bi + 1) % n];
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  const l = Math.hypot(ex, ey) || 1;
  return { point: l2Point(bx, by, a, b), dist: bd, edgeNormal: { x: ey / l, y: -ex / l } };
}

/** Wie closestOnSegment: bei entarteter Kante ist der Punkt die Ecke selbst (gleiches Objekt). */
function l2Point(x: number, y: number, a: Vec2, b: Vec2): Vec2 {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  return abx * abx + aby * aby < 1e-12 ? a : { x, y };
}

function bbox(poly: Vec2[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

export class CollisionSystem {
  circles: CircleObstacle[] = [];
  /** Fender der Nachbarboote: Kontakt zählt wie über einen Fender */
  soft: SoftCircle[] = [];
  polygons: PolygonObstacle[] = [];
  contacts: Contact[] = [];
  private polyBoxes: ReturnType<typeof bbox>[] = [];

  setObstacles(circles: CircleObstacle[], polygons: PolygonObstacle[]): void {
    this.circles = circles;
    this.polygons = polygons;
    this.polyBoxes = polygons.map((p) => bbox(p.poly));
  }

  update(yacht: Yacht, fenders: FenderCollider[] = []): ExternalForce[] {
    const hull = yacht.outlineWorld(true);
    const hb = bbox(hull);
    const center = yacht.state.pos;
    const forces: ExternalForce[] = [];
    this.contacts = [];
    const m = yacht.model.mass;
    const dampingFor = (k: number) => 2 * 0.6 * Math.sqrt(k * m * 0.3);
    const hullDamping = dampingFor(STIFFNESS);

    const addContact = (
      id: string,
      kind: Contact['kind'],
      point: Vec2,
      normal: Vec2,
      depth: number,
      k = STIFFNESS,
      damping = hullDamping,
      fender?: FenderCollider,
    ) => {
      const vel = yacht.pointVelocity({
        // Punkt relativ zum Schwerpunkt im Body-System
        ...worldToBodyRel(point, center, yacht.state.psi),
      });
      const vn = dot(vel, normal); // > 0 = Boot entfernt sich
      const fn = Math.max(0, k * depth - damping * vn);
      const vt = { x: vel.x - normal.x * vn, y: vel.y - normal.y * vn };
      const vtl = Math.hypot(vt.x, vt.y);
      const ff = vtl > 1e-6 ? (FRICTION * fn * Math.tanh(vtl / 0.05)) / vtl : 0;
      forces.push({
        point,
        force: { x: normal.x * fn - vt.x * ff, y: normal.y * fn - vt.y * ff },
      });
      this.contacts.push({
        obstacleId: id,
        kind,
        point,
        normal,
        depth,
        approachSpeed: Math.max(0, -vn),
        force: fn,
        via: fender ? 'fender' : 'hull',
        fenderId: fender?.id,
      });
    };

    // Fender: Kreis um den Fendermittelpunkt gegen Dalben und Polygone
    // nur Dalben in der Nähe der Fender prüfen (Rechteck um alle Fender plus Reichweite) – Ergebnis unverändert
    let nearPiles: CircleObstacle[] = [];
    if (fenders.length) {
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      let rMax = 0;
      for (const f of fenders) {
        const c = yacht.toWorld(f.pos);
        if (c.x < x0) x0 = c.x;
        if (c.y < y0) y0 = c.y;
        if (c.x > x1) x1 = c.x;
        if (c.y > y1) y1 = c.y;
        if (f.r > rMax) rMax = f.r;
      }
      nearPiles = this.circles.filter((pl) => {
        const m = rMax + pl.radius;
        return pl.pos.x >= x0 - m && pl.pos.x <= x1 + m && pl.pos.y >= y0 - m && pl.pos.y <= y1 + m;
      });
    }
    for (const f of fenders) {
      const c = yacht.toWorld(f.pos);
      const damping = dampingFor(f.k);
      for (const pile of nearPiles) {
        const dx = c.x - pile.pos.x;
        const dy = c.y - pile.pos.y;
        // schneller Ausschluss (rechteckig), bevor die Wurzel gezogen wird – Ergebnis unverändert
        const rr = f.r + pile.radius;
        if (dx > rr || dx < -rr || dy > rr || dy < -rr) continue;
        const d = Math.hypot(dx, dy);
        const reach = f.r + pile.radius;
        if (d >= reach || d < 1e-9) continue;
        const n = { x: dx / d, y: dy / d };
        addContact(pile.id, 'pile', { x: pile.pos.x + n.x * pile.radius, y: pile.pos.y + n.y * pile.radius }, n, reach - d, f.k, damping, f);
      }
      for (let i = 0; i < this.polygons.length; i++) {
        const b = this.polyBoxes[i];
        if (c.x < b.minX - f.r || c.x > b.maxX + f.r || c.y < b.minY - f.r || c.y > b.maxY + f.r) continue;
        const ob = this.polygons[i];
        const inside = pointInPolygon(c, ob.poly);
        const cp = closestOnPolygon(c, ob.poly);
        if (!inside && cp.dist >= f.r) continue;
        let n = inside ? sub(cp.point, c) : sub(c, cp.point);
        const l = Math.hypot(n.x, n.y) || 1;
        n = { x: n.x / l, y: n.y / l };
        addContact(ob.id, ob.kind, cp.point, n, inside ? f.r + cp.dist : f.r - cp.dist, f.k, damping, f);
      }
    }

    // eigene Fender gegen Fender der Nachbarn (Reihenschaltung der Federn)
    for (const f of fenders) {
      const c = yacht.toWorld(f.pos);
      for (const nf of this.soft) {
        const dx = c.x - nf.pos.x;
        const dy = c.y - nf.pos.y;
        const d = Math.hypot(dx, dy);
        const reach = f.r + nf.r;
        if (d >= reach || d < 1e-9) continue;
        const n = { x: dx / d, y: dy / d };
        const k = (f.k * nf.k) / (f.k + nf.k);
        addContact(nf.id, 'boat', { x: nf.pos.x + n.x * nf.r, y: nf.pos.y + n.y * nf.r }, n, reach - d, k, dampingFor(k), f);
      }
    }

    // Fender der Nachbarn gegen den Rumpf
    for (const nf of this.soft) {
      const c = nf.pos;
      if (c.x < hb.minX - nf.r || c.x > hb.maxX + nf.r || c.y < hb.minY - nf.r || c.y > hb.maxY + nf.r) continue;
      const inside = pointInPolygon(c, hull);
      const cp = closestOnPolygon(c, hull);
      if (!inside && cp.dist >= nf.r) continue;
      let n = sub(cp.point, c);
      const l = Math.hypot(n.x, n.y);
      n = l < 1e-6 ? { x: -cp.edgeNormal.x, y: -cp.edgeNormal.y } : inside ? { x: -n.x / l, y: -n.y / l } : { x: n.x / l, y: n.y / l };
      const soft = { id: nf.id, kind: 'std' as const, pos: { x: 0, y: 0 }, r: nf.r, k: nf.k };
      addContact(nf.id, 'boat', cp.point, n, inside ? nf.r + cp.dist : nf.r - cp.dist, nf.k, dampingFor(nf.k), soft);
    }

    // Dalben
    const hr = hullRadius(yacht, center, hull);
    for (const c of this.circles) {
      if (c.pos.x < hb.minX - c.radius || c.pos.x > hb.maxX + c.radius) continue;
      if (c.pos.y < hb.minY - c.radius || c.pos.y > hb.maxY + c.radius) continue;
      // außerhalb des Umkreises um den Rumpf: kein Kontakt möglich (spart die teure Konturprüfung)
      const ddx = c.pos.x - center.x;
      const ddy = c.pos.y - center.y;
      if (ddx * ddx + ddy * ddy > (hr + c.radius) * (hr + c.radius)) continue;
      const inside = pointInPolygon(c.pos, hull);
      const cp = closestOnPolygon(c.pos, hull);
      if (!inside && cp.dist >= c.radius) continue;
      const depth = inside ? c.radius + cp.dist : c.radius - cp.dist;
      // Normale: vom Dalben zum Boot
      let n = sub(cp.point, c.pos);
      let l = Math.hypot(n.x, n.y);
      if (inside) {
        n = { x: -n.x, y: -n.y };
      }
      if (l < 1e-6) {
        n = { x: -cp.edgeNormal.x, y: -cp.edgeNormal.y };
        l = 1;
      }
      addContact(c.id, 'pile', cp.point, { x: n.x / l, y: n.y / l }, depth);
    }

    // Polygone
    for (let i = 0; i < this.polygons.length; i++) {
      const ob = this.polygons[i];
      const b = this.polyBoxes[i];
      if (b.maxX < hb.minX || b.minX > hb.maxX || b.maxY < hb.minY || b.minY > hb.maxY) continue;
      // Rumpfpunkte im Hindernis
      for (const p of hull) {
        if (p.x < b.minX || p.x > b.maxX || p.y < b.minY || p.y > b.maxY) continue;
        if (!pointInPolygon(p, ob.poly)) continue;
        const cp = closestOnPolygon(p, ob.poly);
        const n = sub(cp.point, p);
        const l = Math.hypot(n.x, n.y) || 1;
        addContact(ob.id, ob.kind, p, { x: n.x / l, y: n.y / l }, cp.dist);
      }
      // Hindernis-Ecken im Rumpf
      for (const p of ob.poly) {
        if (p.x < hb.minX || p.x > hb.maxX || p.y < hb.minY || p.y > hb.maxY) continue;
        if (!pointInPolygon(p, hull)) continue;
        const cp = closestOnPolygon(p, hull);
        const n = sub(p, cp.point);
        const l = Math.hypot(n.x, n.y) || 1;
        addContact(ob.id, ob.kind, p, { x: n.x / l, y: n.y / l }, cp.dist);
      }
    }
    return forces;
  }
}

/** Radius eines Kreises um `center`, der die Rumpfkontur sicher enthält (großzügig gerundet). */
function hullRadius(_yacht: Yacht, center: Vec2, hull: Vec2[]): number {
  let r2 = 0;
  for (const p of hull) {
    const dx = p.x - center.x;
    const dy = p.y - center.y;
    const d = dx * dx + dy * dy;
    if (d > r2) r2 = d;
  }
  return Math.sqrt(r2) + 1e-6;
}

function worldToBodyRel(p: Vec2, center: Vec2, psi: number): Vec2 {
  const wx = p.x - center.x;
  const wy = p.y - center.y;
  const s = Math.sin(psi);
  const c = Math.cos(psi);
  return { x: wx * s + wy * c, y: wx * c - wy * s };
}
