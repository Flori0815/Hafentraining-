/**
 * Eigene Fahrten: Jede selbst gefahrene Aufgabe wird aufgezeichnet (Hebel,
 * Ruder, Bugstrahl, Leinenregler, Aktionen an Deck, Bahn) und im Browser
 * (IndexedDB) gespeichert – je Aufgabe die beste Fahrt und die letzten
 * davor. Über „⬇ Meine Fahrten“ lassen sie sich als eine JSON-Datei
 * herunterladen; `npm run solutions -- --import <datei>` übernimmt sie als
 * Musterlösung, wenn sie besser sind als die des Autopiloten.
 */
import type { Recording } from '../sim/recording';

export interface RunExport {
  kind: 'hafentraining-runs';
  v: 1;
  exportedAt: string;
  runs: Recording[];
}

const DB = 'hafentraining-runs';
const STORE = 'runs';
/** je Aufgabe: die beste Fahrt plus so viele der letzten */
const KEEP_LAST = 4;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      const s = r.result.createObjectStore(STORE, { keyPath: 'key', autoIncrement: true });
      s.createIndex('taskId', 'taskId');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

interface Row {
  key?: number;
  taskId: string;
  rec: Recording;
}

function all(db: IDBDatabase): Promise<Row[]> {
  return new Promise((resolve, reject) => {
    const r = db.transaction(STORE).objectStore(STORE).getAll();
    r.onsuccess = () => resolve(r.result as Row[]);
    r.onerror = () => reject(r.error);
  });
}

/** Rangfolge einer Fahrt: mehr Sterne, weniger harte/leichte Kontakte, schneller. */
export function runRank(a: Recording, b: Recording): number {
  const ra = a.result!;
  const rb = b.result!;
  return rb.stars - ra.stars || ra.hardContacts - rb.hardContacts || ra.contacts - rb.contacts || ra.time - rb.time;
}

/** Fertige Fahrt speichern; ältere Fahrten derselben Aufgabe ausdünnen. */
export async function saveRun(rec: Recording): Promise<void> {
  if (!rec.taskId || !rec.result) return;
  const db = await open();
  const rows = (await all(db)).filter((r) => r.taskId === rec.taskId);
  const tx = db.transaction(STORE, 'readwrite');
  const st = tx.objectStore(STORE);
  st.add({ taskId: rec.taskId, rec } satisfies Row);
  // behalten: die beste und die letzten KEEP_LAST (inklusive der neuen)
  const best = [...rows.map((r) => r.rec), rec].sort(runRank)[0];
  const recent = rows.slice(-(KEEP_LAST - 1));
  for (const r of rows) if (r.rec !== best && !recent.includes(r)) st.delete(r.key!);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadRuns(): Promise<Recording[]> {
  try {
    const db = await open();
    const rows = await all(db);
    db.close();
    return rows.map((r) => r.rec);
  } catch {
    return [];
  }
}

/** Alle eigenen Fahrten als Datei herunterladen. */
export async function downloadRuns(): Promise<number> {
  const runs = await loadRuns();
  const data: RunExport = { kind: 'hafentraining-runs', v: 1, exportedAt: new Date().toISOString(), runs };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `hafentraining-fahrten-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return runs.length;
}
