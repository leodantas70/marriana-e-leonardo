import http from 'node:http';
import { readFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { HttpError, validateRsvp, validateMessage } from './lib/validation.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/presentes.html', ['presentes.html', 'text/html; charset=utf-8']],
  ['/fotos.html', ['fotos.html', 'text/html; charset=utf-8']],
  ['/recados.html', ['recados.html', 'text/html; charset=utf-8']],
  ['/privacidade.html', ['privacidade.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/convite.js', ['convite.js', 'text/javascript; charset=utf-8']],
  ['/presentes.js', ['presentes.js', 'text/javascript; charset=utf-8']],
  ['/pix.js', ['pix.js', 'text/javascript; charset=utf-8']],
  ['/assets/qrcode.js', ['assets/qrcode.js', 'text/javascript; charset=utf-8']],
  ...readdirSync(join(root, 'assets', 'presentes'))
    .filter(name => /^[a-z0-9-]+\.jpg$/.test(name))
    .map(name => [`/assets/presentes/${name}`, [`assets/presentes/${name}`, 'image/jpeg']]),
  ['/fotos.js', ['fotos.js', 'text/javascript; charset=utf-8']],
  ['/recados.js', ['recados.js', 'text/javascript; charset=utf-8']],
  ['/apresentacao.js', ['apresentacao.js', 'text/javascript; charset=utf-8']],
  ['/config.js', ['config.js', 'text/javascript; charset=utf-8']],
  ['/assets/monogram.svg', ['assets/monogram.svg', 'image/svg+xml']],
  ['/assets/botanical.svg', ['assets/botanical.svg', 'image/svg+xml']],
  ['/casamento.ics', ['casamento.ics', 'text/calendar; charset=utf-8']],
]);

export function createWeddingServer({ dbPath = process.env.DATA_FILE || join(root, 'data', 'wedding.sqlite'), rateLimit = 60 } = {}) {
  if (dbPath !== ':memory:') mkdirSync(dirname(resolve(dbPath)), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('rsvp', 'message')),
      payload TEXT NOT NULL, created_at TEXT NOT NULL
    );`);
  db.exec("UPDATE submissions SET payload = json_remove(payload, '$.adults[0].email') WHERE kind = 'rsvp' AND json_type(payload, '$.adults[0].email') IS NOT NULL");
  const lookup = db.prepare('SELECT kind, payload FROM submissions WHERE id = ?');
  const insert = db.prepare('INSERT INTO submissions (id, kind, payload, created_at) VALUES (?, ?, ?, ?)');
  const publicMessages = db.prepare(`
    SELECT json_extract(payload, '$.name') AS name, json_extract(payload, '$.message') AS message
    FROM submissions
    WHERE kind = 'message' AND json_type(payload, '$.siteConsent') = 'true'
    ORDER BY created_at DESC, rowid DESC
  `);
  const rates = new Map();
  const securityHeaders = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://*.googleusercontent.com; connect-src 'self' https://script.google.com https://script.googleusercontent.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  };
  function json(res, status, body, headers = {}) {
    res.writeHead(status, { ...securityHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(JSON.stringify(body));
  }
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const isApi = url.pathname.startsWith('/api/');
      if (!isApi) {
        if (!['GET', 'HEAD'].includes(req.method)) return json(res, 405, { ok: false, error: 'Método não permitido.' }, { Allow: 'GET, HEAD' });
        const file = staticFiles.get(url.pathname);
        if (!file) return json(res, 404, { ok: false, error: 'Página não encontrada.' });
        const body = readFileSync(join(root, file[0]));
        res.writeHead(200, { ...securityHeaders, 'Content-Type': file[1], 'Content-Length': body.length, 'Cache-Control': 'no-cache' });
        return res.end(req.method === 'HEAD' ? undefined : body);
      }
      if (url.pathname === '/api/recados') {
        if (req.method !== 'GET') return json(res, 405, { ok: false, error: 'Método não permitido.' }, { Allow: 'GET' });
        return json(res, 200, { ok: true, messages: publicMessages.all() });
      }
      if (!['/api/rsvp', '/api/messages'].includes(url.pathname)) return json(res, 404, { ok: false, error: 'Página não encontrada.' });
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Método não permitido.' }, { Allow: 'POST' });
      if (req.headers['sec-fetch-site'] === 'cross-site') throw new HttpError(403, 'Envie pelo site do convite.');
      if (req.headers.origin) {
        let origin;
        try { origin = new URL(req.headers.origin); } catch { throw new HttpError(403, 'Origem inválida.'); }
        if (!['http:', 'https:'].includes(origin.protocol) || origin.host !== req.headers.host) throw new HttpError(403, 'Envie pelo site do convite.');
      }
      if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'Formato de envio inválido.');
      const now = Date.now();
      for (const [key, entry] of rates) if (now - entry.start > 600000) rates.delete(key);
      // Uses the direct peer address; untrusted X-Forwarded-For is deliberately ignored.
      const ip = req.socket.remoteAddress;
      const entry = rates.get(ip) || { start: now, count: 0 };
      entry.count++;
      rates.set(ip, entry);
      if (entry.count > rateLimit) return json(res, 429, { ok: false, error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }, { 'Retry-After': '600' });
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 32768) throw new HttpError(413, 'O envio ultrapassou o tamanho permitido.');
        chunks.push(chunk);
      }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'Dados inválidos.'); }
      const kind = url.pathname === '/api/rsvp' ? 'rsvp' : 'message';
      const data = kind === 'rsvp' ? validateRsvp(body) : validateMessage(body);
      const payload = JSON.stringify(data);
      const previous = lookup.get(data.id);
      if (previous) {
        const previousPayload = previous.kind === 'rsvp' ? JSON.stringify(validateRsvp(JSON.parse(previous.payload))) : previous.payload;
        if (previous.kind !== kind || previousPayload !== payload) throw new HttpError(409, 'Este envio já foi registrado com outros dados. Recarregue a página antes de enviar novamente.');
        return json(res, 200, { ok: true, id: data.id });
      }
      insert.run(data.id, kind, payload, new Date().toISOString());
      return json(res, 201, { ok: true, id: data.id });
    } catch (error) {
      if (!res.headersSent) json(res, error.status || 500, { ok: false, error: error.status ? error.message : 'Não foi possível salvar agora. Tente novamente em instantes.' });
      // Do not write submitted names, contact details or messages to logs.
      if (!error.status) console.error('Falha interna no recebimento:', error.code || error.name);
    }
  });
  server.requestTimeout = 30000;
  server.headersTimeout = 15000;
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const server = createWeddingServer();
  server.listen(port, host, () => console.log(`Convite disponível em http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));
  server.on('error', error => { console.error(`Não foi possível iniciar o convite: ${error.code || error.message}`); process.exitCode = 1; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close());
}
