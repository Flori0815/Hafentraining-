/**
 * Prüft alle gespeicherten Musterlösungen gegen die aktuelle Physik: Jede
 * Aufzeichnung wird ohne Nachführen abgespielt und muss ihre Aufgabe lösen.
 * Schlägt das fehl (z. B. nach einer Änderung an der Physik), die Lösungen
 * mit `npm run solutions` neu erzeugen.
 */
import { describe, expect, it } from 'vitest';
import { TASKS } from '../tasks/catalog';
import { physicsId, verifySolution } from '../autopilot/solve';
import type { Recording } from '../sim/recording';
import { ghostPose, type SolutionIndex } from './library';

const HINT = 'Physik oder Aufgabe geändert? Musterlösungen neu erzeugen: npm run solutions';
const all = import.meta.glob<unknown>('../../public/solutions/*.json', { eager: true, import: 'default' });
const name = (path: string) => path.replace(/^.*\//, '').replace(/\.json$/, '');
const index = (Object.entries(all).find(([p]) => name(p) === 'index')?.[1] ?? null) as SolutionIndex | null;
const recordings = Object.entries(all)
  .filter(([p]) => name(p) !== 'index')
  .map(([p, rec]) => [name(p), rec as Recording] as const);

describe('Musterlösungen', () => {
  it('Übersicht passt zur aktuellen Physik und zu den Dateien', () => {
    expect(index, HINT).not.toBeNull();
    expect(index!.physics, HINT).toBe(physicsId());
    expect(Object.keys(index!.solutions).sort()).toEqual(recordings.map(([id]) => id).sort());
    for (const [id, rec] of recordings) expect(index!.solutions[id].solved, id).toBe(!rec.failure);
  });

  for (const [id, rec] of recordings) {
    // Fehlversuche des Autopiloten werden nur angezeigt, nicht geprüft
    if (rec.failure) continue;
    it(`${id} löst die Aufgabe beim Abspielen`, () => {
      const t = TASKS.find((x) => x.id === id);
      expect(t, `Aufgabe ${id} gibt es nicht mehr – ${HINT}`).toBeDefined();
      const r = verifySolution(t!, rec);
      expect(r.ok, `${id}: ${r.reason} – ${HINT}`).toBe(true);
    });
  }
});

describe('Geisterboot', () => {
  const rec = { checkpoints: [[0, 0, 0, 0, 0, 0, 0], [120, 10, 0, Math.PI - 0.1, 0, 0, 0], [240, 10, 10, -Math.PI + 0.1, 0, 0, 0]] } as unknown as Recording;
  it('interpoliert Lage und Kurs zwischen den Stützpunkten', () => {
    expect(ghostPose(rec, 60)).toEqual({ x: 5, y: 0, psi: (Math.PI - 0.1) / 2 });
    const p = ghostPose(rec, 180)!;
    expect(p.x).toBe(10);
    expect(p.y).toBe(5);
    // über ±180° hinweg auf dem kurzen Weg
    expect(Math.abs(Math.abs(p.psi) - Math.PI)).toBeLessThan(1e-9);
  });
  it('bleibt vor dem Anfang und nach dem Ende stehen', () => {
    expect(ghostPose(rec, -5)).toEqual({ x: 0, y: 0, psi: 0 });
    expect(ghostPose(rec, 999)!.y).toBe(10);
  });
});

describe('Eigene Fahrten', () => {
  const run = (stars: number, hardContacts: number, contacts: number, time: number) => ({ result: { stars, hardContacts, contacts, time } }) as unknown as Recording;
  it('ordnet nach Sternen, harten und leichten Kontakten, dann Zeit', async () => {
    const { runRank } = await import('./myRuns');
    const list = [run(2, 0, 1, 90), run(3, 0, 0, 150), run(3, 0, 0, 120), run(1, 1, 1, 60)].sort(runRank);
    expect(list.map((r) => [r.result!.stars, r.result!.time])).toEqual([[3, 120], [3, 150], [2, 90], [1, 60]]);
  });
});
