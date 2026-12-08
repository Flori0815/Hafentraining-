/**
 * Echte Häfen aus dem Hafen-Editor: Geometrie plausibel (nichts liegt im Land),
 * Start frei, Ziel frei, und ein Musterskipper kann in passende Boxen festmachen.
 */
import { describe, expect, it } from 'vitest';
import { pointInPolygon } from '../physics/vec';
import { SAILING_YACHT_36, cloneConfig } from '../physics/yachtConfig';
import { DEFAULT_ENV } from '../physics/environment';
import { mooringPlan, placeMoored } from '../sim/mooring';
import { orientationOk } from '../sim/evaluation';
import { Simulation } from '../sim/simulation';
import { boatOutline, buildScenario } from './harbor';
import { slug } from './realHarbor';

const CALM = { ...DEFAULT_ENV, windSpeedKn: 0, gustiness: 0, windShiftDeg: 0, currentSpeedKn: 0, seed: 1 };

describe('Lemkenhafen (echter Hafen)', () => {
  const h = buildScenario('lemkenhafen');
  const walls = h.solids.filter((s) => s.kind === 'wall');
  const piers = h.solids.filter((s) => s.kind === 'pier');

  it('wird aus der Editor-Datei gebaut: 8 Boxenreihen, 112 Boxen, Dalben und Klampen', () => {
    expect(h.id).toBe('lemkenhafen');
    expect(h.berths).toHaveLength(112);
    expect(new Set(h.berths.map((b) => b.id)).size).toBe(112);
    expect(h.piles.length).toBe(112 + 8);
    for (const b of h.berths) for (const r of b.requirements) for (const a of r.anchors) expect(h.anchors.some((x) => x.id === a)).toBe(true);
    expect(slug('Kai Süd')).toBe('kai-sued');
  });

  it('Dalben und fremde Boote liegen im Wasser, nicht im Land oder auf dem Steg', () => {
    for (const p of h.piles) expect([...walls, ...piers].some((s) => pointInPolygon(p.pos, s.poly)), p.id).toBe(false);
    for (const b of h.boats) {
      const inLand = boatOutline(b).filter((q) => walls.some((s) => pointInPolygon(q, s.poly))).length;
      expect(inLand, `Boot bei ${b.pos.x.toFixed(1)}, ${b.pos.y.toFixed(1)}`).toBe(0);
    }
  });

  it('Start frei im Hafenbereich, Standardziel frei', () => {
    const sim = new Simulation(h, cloneConfig(SAILING_YACHT_36), CALM);
    const p = sim.yacht.state.pos;
    expect(p.x > h.bounds.minX && p.x < h.bounds.maxX && p.y > h.bounds.minY && p.y < h.bounds.maxY).toBe(true);
    sim.collisions.update(sim.yacht);
    expect(sim.collisions.contacts.filter((c) => c.via === 'hull')).toHaveLength(0);
    expect(h.berths.find((b) => b.id === h.defaultTarget)?.occupied).toBe(false);
  });

  it.each(['box-mittelmole-ost-4', 'box-ostmole-9', 'box-kai-nordwest-5'])('Musterskipper macht in %s fest', (id) => {
    const sim = new Simulation(buildScenario('lemkenhafen'), cloneConfig(SAILING_YACHT_36), CALM);
    sim.setHarbor(buildScenario('lemkenhafen'), id);
    const berth = sim.targetBerth!;
    expect(berth.occupied).toBe(false);
    placeMoored(sim.yacht, berth, 'bowToPier');
    expect(orientationOk('bowToPier', berth, sim.yacht)).toBe(true);
    const ids = mooringPlan(sim.yacht, sim.harbor, berth, 'bowToPier').map(([cleat, anchorId]) => {
      const l = sim.lines.attach(sim.yacht, cleat, sim.harbor.anchors.find((a) => a.id === anchorId)!);
      expect(l, `${cleat} → ${anchorId}`).not.toBeNull();
      return l!.id;
    });
    ids.forEach((i) => sim.lines.setMode(i, 'heave'));
    for (let i = 0; i < 4 * 240; i++) sim.stepOnce();
    ids.forEach((i) => sim.lines.setMode(i, 'cleated'));
    for (let i = 0; i < 14 * 240; i++) sim.stepOnce();
    expect(sim.status.completed, `offen: ${sim.status.message}`).toBe(true);
  });
});
