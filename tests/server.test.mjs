import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { createWeddingServer } from '../server.mjs';

async function start(options = {}) {
  const server = createWeddingServer({ dbPath: ':memory:', ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    post: (path, data, headers = {}) => fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data) }),
    close: () => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())),
  };
}
const rsvp = () => ({ id: randomUUID(), adults: [{ name: 'Convidado Teste', phone: '(38) 99999-0000' }, { name: 'Outra Pessoa' }], olderChildren: ['Criança Teste'], youngerChildren: 2 });
const message = (displayConsent = false) => ({ id: randomUUID(), name: 'Pessoa Teste', message: 'Muitas felicidades aos noivos!', displayConsent });

test('o carrossel lista apenas nome e mensagem dos recados autorizados para o site', async () => {
  const app = await start();
  try {
    const past = { ...message(true), name: 'Somente no casamento' };
    const privateNote = { ...message(), name: 'Recado privado', siteConsent: false };
    const publicNote = { ...message(), name: 'Recado público', siteConsent: true };
    assert.equal((await app.post('/api/messages', past)).status, 201);
    assert.equal((await app.post('/api/messages', { ...past, siteConsent: false })).status, 200);
    assert.equal((await app.post('/api/messages', privateNote)).status, 201);
    assert.equal((await app.post('/api/messages', publicNote)).status, 201);
    assert.equal((await app.post('/api/messages', { ...message(), siteConsent: 'true' })).status, 400);
    const response = await fetch(app.url + '/api/recados');
    assert.deepEqual(await response.json(), {
      ok: true,
      messages: [{ name: publicNote.name, message: publicNote.message }],
    });
  } finally {
    await app.close();
  }
});

test('grava todos os convidados, contagem dos menores e consentimento; persiste após reinício', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'casamento-test-'));
  const dbPath = join(directory, 'test.sqlite');
  let app = await start({ dbPath });
  try {
    const data = rsvp();
    const privateMessage = message(false);
    const publicMessage = message(true);
    assert.equal((await app.post('/api/rsvp', data)).status, 201);
    assert.equal((await app.post('/api/rsvp', data)).status, 200, 'repetição deve ser idempotente');
    assert.equal((await app.post('/api/messages', privateMessage)).status, 201);
    assert.equal((await app.post('/api/messages', publicMessage)).status, 201);
    assert.equal((await app.post('/api/messages', publicMessage)).status, 200);
    assert.equal((await app.post('/api/rsvp', { ...data, youngerChildren: 3 })).status, 409);
    await app.close();
    app = await start({ dbPath });
    assert.equal((await app.post('/api/rsvp', data)).status, 200);
    const db = new DatabaseSync(dbPath, { readOnly: true });
    const rows = db.prepare('SELECT payload FROM submissions ORDER BY rowid').all().map(row => JSON.parse(row.payload));
    db.close();
    assert.equal(rows.length, 3);
    assert.deepEqual(rows[0], data);
    assert.equal(rows[1].displayConsent, false);
    assert.equal(rows[2].displayConsent, true);
    assert.equal(typeof rows[0].youngerChildren, 'number');
  } finally { await app.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('rejeita dados inválidos em cada adulto, crianças sem nome e quantidades inválidas', async () => {
  const app = await start();
  try {
    for (const bad of [
      { ...rsvp(), adults: [] },
      { ...rsvp(), adults: [{ name: '   ', phone: '38999990000' }] },
      { ...rsvp(), adults: [{ name: 'Pessoa', phone: '123' }] },
      { ...rsvp(), adults: [{ name: 'Pessoa', phone: 'abcdefgh12345678' }] },
      { ...rsvp(), olderChildren: ['   '] },
      { ...rsvp(), youngerChildren: -1 },
      { ...rsvp(), youngerChildren: 1.5 },
      { ...rsvp(), youngerChildren: 31 },
      { ...rsvp(), id: '../../data' },
    ]) assert.equal((await app.post('/api/rsvp', bad)).status, 400);
    const data = rsvp();
    data.adults[1].name = '';
    assert.equal((await app.post('/api/rsvp', data)).status, 400, 'segundo adulto ainda exige nome');
    assert.equal((await app.post('/api/rsvp', rsvp())).status, 201, 'a confirmação dispensa e-mail');
    const missingPhone = rsvp();
    delete missingPhone.adults[0].phone;
    assert.equal((await app.post('/api/rsvp', missingPhone)).status, 400, 'primeiro adulto ainda exige telefone');
    const threeAdults = rsvp();
    threeAdults.adults.push({ name: 'Terceira Pessoa' });
    assert.equal((await app.post('/api/rsvp', threeAdults)).status, 201, 'demais adultos precisam apenas do nome');
  } finally { await app.close(); }
});

test('envios antigos com e-mail continuam idempotentes e o e-mail é removido do armazenamento local', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'casamento-legacy-test-'));
  const dbPath = join(directory, 'test.sqlite');
  let app = await start({ dbPath });
  const data = rsvp();
  await app.close();
  const db = new DatabaseSync(dbPath);
  const oldData = { ...data, adults: [{ ...data.adults[0], email: 'antigo@example.com' }, data.adults[1]] };
  db.prepare('INSERT INTO submissions (id, kind, payload, created_at) VALUES (?, ?, ?, ?)')
    .run(data.id, 'rsvp', JSON.stringify(oldData), new Date().toISOString());
  db.close();
  app = await start({ dbPath });
  try {
    assert.equal((await app.post('/api/rsvp', oldData)).status, 200);
    assert.equal((await app.post('/api/rsvp', data)).status, 200);
    assert.equal((await app.post('/api/rsvp', { ...data, youngerChildren: 3 })).status, 409);
    const stored = new DatabaseSync(dbPath, { readOnly: true });
    const rows = stored.prepare('SELECT payload FROM submissions').all();
    stored.close();
    assert.equal(rows.length, 1);
    assert.equal(JSON.parse(rows[0].payload).adults[0].email, undefined);
  } finally { await app.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('mensagem exige nome, conteúdo e consentimento booleano explícito', async () => {
  const app = await start();
  try {
    for (const bad of [{ ...message(), name: '' }, { ...message(), message: ' ' }, { ...message(), message: 'a'.repeat(2001) }, { ...message(), displayConsent: 'false' }, { ...message(), displayConsent: undefined }]) {
      assert.equal((await app.post('/api/messages', bad)).status, 400);
    }
    assert.equal((await app.post('/api/messages', message(false))).status, 201);
  } finally { await app.close(); }
});

test('dados privados e código do servidor não são publicados; origem e método são validados', async () => {
  const app = await start();
  try {
    for (const path of ['/data/wedding.sqlite', '/exports/backup-respostas.json', '/server.mjs', '/.env', '/lib/validation.mjs', '/api/messages', '/api/rsvp']) {
      assert.ok([404, 405].includes((await fetch(app.url + path)).status), path);
    }
    assert.equal((await app.post('/api/messages', message(), { Origin: 'https://outro-site.example' })).status, 403);
    assert.equal((await app.post('/api/messages', message(), { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
    assert.equal((await app.post('/api/messages', message(), { 'Content-Type': 'text/plain' })).status, 415);
    assert.equal((await app.post('/api/messages', message(), { Origin: app.url })).status, 201);
    const response = await fetch(app.url);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
    assert.match(await response.text(), /Marianna/);
    for (const path of ['/styles.css', '/app.js', '/config.js', '/assets/monogram.svg', '/assets/botanical.svg', '/casamento.ics']) assert.equal((await fetch(app.url + path)).status, 200);
    const malformed = await fetch(app.url + '/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
    assert.equal(malformed.status, 400);
  } finally { await app.close(); }
});

test('limita tentativas em excesso', async () => {
  const app = await start({ rateLimit: 1 });
  try {
    assert.equal((await app.post('/api/messages', message())).status, 201);
    assert.equal((await app.post('/api/messages', message())).status, 429);
  } finally { await app.close(); }
});
