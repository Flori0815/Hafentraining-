// Hafentraining – Server für Cloud Run.
//
// Liefert die gebaute App (dist/) aus und stellt unter /api/ eine Schnittstelle
// bereit. Heute ohne Anmeldung; die Stelle für Konten ist vorbereitet:
// `authenticate()` prüft später ein Token (z. B. Google Identity Platform /
// Firebase Auth) und `requireUser()` schützt Routen wie Musterlösungen oder
// Aufgabenpakete. Keine Abhängigkeiten – nur Node.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';

const PORT = Number(process.env.PORT) || 8080;
const ROOT = resolve(process.env.STATIC_DIR || join(import.meta.dirname, '..', 'dist'));
const VERSION = process.env.APP_VERSION || 'dev';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

// ---------------------------------------------------------------------------
// Konten (vorbereitet)
// ---------------------------------------------------------------------------
/**
 * Angemeldeten Nutzer aus der Anfrage ermitteln. Heute immer `null`.
 * Später: `Authorization: Bearer <ID-Token>` prüfen (Identity Platform /
 * Firebase Auth) und { id, email, plan } zurückgeben.
 */
async function authenticate(_req) {
  return null;
}

/** Route nur für angemeldete Nutzer (heute: immer abgelehnt). */
async function requireUser(req, res) {
  const user = await authenticate(req);
  if (!user) {
    sendJson(res, 401, { error: 'Anmeldung erforderlich' });
    return null;
  }
  return user;
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------
const api = {
  'GET /api/health': async (_req, res) => sendJson(res, 200, { ok: true, version: VERSION }),
  /** wer bin ich – die App kann später Anmeldestatus und Plan anzeigen */
  'GET /api/me': async (req, res) => sendJson(res, 200, { user: await authenticate(req) }),
  /** Beispiel für eine geschützte Route (Platzhalter) */
  'GET /api/account': async (req, res) => {
    const user = await requireUser(req, res);
    if (user) sendJson(res, 200, { user });
  },
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
  res.end(JSON.stringify(body));
}

// ---------------------------------------------------------------------------
// Statische Dateien
// ---------------------------------------------------------------------------
async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = normalize(join(ROOT, rel));
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return sendJson(res, 400, { error: 'ungültiger Pfad' });
  let info;
  try {
    info = await stat(file);
  } catch {
    return sendJson(res, 404, { error: 'nicht gefunden' });
  }
  if (info.isDirectory()) return serveStatic(req, res, `${pathname.replace(/\/?$/, '/')}`);
  const ext = extname(file);
  // Dateien mit Hash im Namen (Vite-Assets) dürfen lange gecacht werden, der Rest nicht
  const hashed = /[-.][A-Za-z0-9_-]{8,}\.(js|css|wasm)$/.test(file);
  const headers = {
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'public, max-age=60',
    ...SECURITY_HEADERS,
  };
  if (req.method === 'HEAD') {
    res.writeHead(200, { ...headers, 'Content-Length': info.size });
    return res.end();
  }
  const body = await readFile(file);
  res.writeHead(200, { ...headers, 'Content-Length': body.length });
  res.end(body);
}

export const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const route = api[`${req.method} ${url.pathname}`];
    if (route) return await route(req, res);
    if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'unbekannte API' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'nicht erlaubt' });
    await serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) sendJson(res, 500, { error: 'Serverfehler' });
  }
});

if (process.argv[1] === import.meta.filename) {
  server.listen(PORT, () => console.log(`Hafentraining ${VERSION} auf Port ${PORT}, Dateien aus ${ROOT}`));
}
