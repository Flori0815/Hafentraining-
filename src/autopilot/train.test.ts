import { describe, expect, it } from 'vitest';
import { SPACE, mutateParams, reward, rngFrom, sampleParams } from './train';
import type { Attempt } from './solve';
import { DEFAULT_PARAMS } from './plans';

describe('Training', () => {
  it('Zufall ist je Startwert reproduzierbar', () => {
    const a = rngFrom('box-flaute');
    const b = rngFrom('box-flaute');
    const c = rngFrom('box-eng');
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect(c()).not.toBe(xs[0]);
  });

  it('Stichproben und Abwandlungen bleiben im Suchraum', () => {
    const rng = rngFrom('x');
    for (let i = 0; i < 200; i++) {
      const p = i % 2 ? sampleParams(rng) : mutateParams(DEFAULT_PARAMS, rng, 0.5);
      for (const d of SPACE) {
        const v = (p as unknown as Record<string, unknown>)[d.key];
        if (d.kind === 'num' && v !== undefined && d.key in p) {
          if (i % 2 || v !== (DEFAULT_PARAMS as unknown as Record<string, unknown>)[d.key]) {
            expect(v as number).toBeGreaterThanOrEqual(d.min);
            expect(v as number).toBeLessThanOrEqual(d.max);
          }
        }
      }
    }
  });

  it('Belohnung: gelöst schlägt Fortschritt, Sterne vor Kontakten vor Zeit', () => {
    const a = (ok: boolean, stars: number, contacts: number, hard: number, time: number, progress = 0) =>
      ({ ok, contacts, hardContacts: hard, time, progress, recording: ok ? { result: { stars } } : undefined }) as unknown as Attempt;
    const order = [a(true, 3, 0, 0, 200), a(true, 3, 0, 0, 300), a(true, 2, 1, 0, 100), a(true, 1, 1, 1, 100), a(false, 0, 0, 0, 100, 0.9), a(false, 0, 2, 1, 100, 0.5)];
    const rs = order.map(reward);
    for (let i = 1; i < rs.length; i++) expect(rs[i - 1]).toBeGreaterThan(rs[i]);
  });
});
