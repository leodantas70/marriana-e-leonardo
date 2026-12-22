import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const scripts = ['Code', 'Photos', 'Moderation'].map(file =>
  readFileSync(new URL(`../google/${file}.gs`, import.meta.url), 'utf8'));
const jpegBytes = Buffer.from([255, 216, 255, 217]);
const photo = { consent: true, content: jpegBytes.toString('base64') };
const note = { id: randomUUID(), name: 'Convidada', message: 'Felicidades!', displayConsent: false, siteConsent: true };

function createScript({ matches = [], image = {}, failure = null } = {}) {
  const calls = [];
  const writes = [];
  const properties = new Map([
    ['SIGHTENGINE_API_USER', 'test-user'], ['SIGHTENGINE_API_SECRET', 'test-secret'], ['PHOTOS_ALBUM_ID', 'test-album'],
  ]);
  const cache = new Map();
  const nudity = { sexual_activity: 0.01, sexual_display: 0.01, erotica: 0.01, very_suggestive: 0.01, ...image };
  const respond = (body, status = 200) => ({
    getResponseCode: () => status,
    getContentText: () => typeof body === 'string' ? body : JSON.stringify(body),
  });
  const context = createContext({
    console: { error() {} },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: body => ({ setMimeType: () => body }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: key => properties.get(key), setProperty: (...args) => properties.set(...args) }) },
    CacheService: { getScriptCache: () => ({ get: key => cache.get(key), put: (key, value) => cache.set(key, value) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ScriptApp: { getOAuthToken: () => 'test-token' },
    Utilities: {
      base64Decode: content => Buffer.from(content, 'base64'),
      newBlob: (bytes, type, name) => ({ bytes, type, name }),
    },
    UrlFetchApp: {
      fetch(url, options) {
        calls.push({ url, options });
        if (url.startsWith('https://api.sightengine.com/')) {
          if (failure) return respond({ status: 'failure', error: failure.error }, failure.status);
          if (url.endsWith('/text/check.json')) return respond({ status: 'success', profanity: { matches } });
          if (url.endsWith('/check.json')) return respond({ status: 'success', nudity });
        }
        if (url.endsWith('/uploads')) return respond('test-upload-token');
        if (url.endsWith('/mediaItems:batchCreate')) return respond({ newMediaItemResults: [{ mediaItem: { id: 'test-photo' } }] });
        throw new Error('Unexpected URL');
      },
    },
  });
  runInContext(scripts.join('\n'), context);
  context.saveSubmission_ = (kind, data) => {
    writes.push({ kind, data });
    return { id: data.id };
  };
  return {
    calls, properties, writes,
    post: (action, data) => JSON.parse(context.doPost({ postData: { contents: JSON.stringify({ action, data }) } })),
  };
}

test('bloqueia recado ofensivo antes da planilha e envia para análise somente nome e texto', () => {
  const offensive = { ...note, message: 'Seu idiota' };
  const app = createScript({ matches: [{ type: 'insult', match: 'idiota' }] });
  const result = app.post('message', offensive);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'MESSAGE_REJECTED');
  assert.equal(app.writes.length, 0);
  const [request] = app.calls;
  assert.equal(request.url, 'https://api.sightengine.com/1.0/text/check.json');
  const { api_user, api_secret, ...fields } = request.options.payload;
  assert.equal(api_user, 'test-user');
  assert.equal(api_secret, 'test-secret');
  assert.deepEqual(fields, { text: 'Convidada\nSeu idiota', mode: 'rules', categories: 'profanity', lang: 'pt' });
});

test('grava recado aprovado com a autorização original e confirma presença sem análise', () => {
  const app = createScript();
  assert.deepEqual(app.post('message', note), { ok: true, id: note.id });
  assert.equal(app.writes[0].data.siteConsent, true);
  const rsvp = {
    id: randomUUID(), adults: [{ name: 'Convidada', email: 'exemplo@example.com', phone: '38999990000' }],
    olderChildren: [], youngerChildren: 0,
  };
  assert.deepEqual(app.post('rsvp', rsvp), { ok: true, id: rsvp.id });
  assert.equal(app.calls.length, 1);
});

test('reprova fotos com nudez provável ou forte sugestão sexual antes de enviar ao álbum', () => {
  for (const rating of [{ sexual_display: 0.7 }, { erotica: 0.8 }, { very_suggestive: 0.98 }]) {
    const app = createScript({ image: rating });
    const result = app.post('uploadPhoto', photo);
    assert.equal(result.ok, false);
    assert.equal(result.code, 'PHOTO_REJECTED');
    assert.equal(app.calls.length, 1);
    assert.equal(app.calls[0].url, 'https://api.sightengine.com/1.0/check.json');
  }
});

test('envia ao álbum os mesmos bytes aprovados na análise', () => {
  const app = createScript();
  assert.deepEqual(app.post('uploadPhoto', photo), { ok: true, id: 'test-photo' });
  const [screening, upload, create] = app.calls;
  assert.equal(screening.options.payload.models, 'nudity-2.1');
  assert.equal(screening.options.payload.media.type, 'image/jpeg');
  assert.deepEqual(screening.options.payload.media.bytes, jpegBytes);
  assert.deepEqual(upload.options.payload, jpegBytes);
  assert.equal(JSON.parse(create.options.payload).albumId, 'test-album');
});

test('falhas de verificação e respostas incompletas impedem o envio sem indicar reprovação', () => {
  const app = createScript({ failure: { status: 403 } });
  const message = app.post('message', note);
  const image = app.post('uploadPhoto', photo);
  assert.equal(message.ok, false);
  assert.equal(image.ok, false);
  assert.match(message.error, /indisponível/);
  assert.equal(image.code, undefined);
  assert.equal(app.writes.length, 0);
  assert.equal(app.calls.length, 2);
  const unknown = createScript({ image: { sexual_display: null } });
  assert.match(unknown.post('uploadPhoto', photo).error, /indisponível/);
  assert.equal(unknown.calls.length, 1);
});

test('cota diária ou mensal esgotada libera o envio de recados e fotos', () => {
  for (const code of [30, 32]) {
    const app = createScript({ failure: { status: 400, error: { type: 'usage_limit', code } } });
    assert.deepEqual(app.post('message', note), { ok: true, id: note.id });
    assert.equal(app.writes[0].data.siteConsent, true);
    assert.equal(app.post('uploadPhoto', { ...photo, consent: false }).ok, false);
    assert.deepEqual(app.post('uploadPhoto', photo), { ok: true, id: 'test-photo' });
    assert.equal(app.calls.length, 4);
  }
});

test('limite de chamadas por segundo não libera envios sem análise', () => {
  const app = createScript({ failure: { status: 429, error: { type: 'usage_limit', code: 33 } } });
  assert.match(app.post('message', note).error, /indisponível/);
  assert.match(app.post('uploadPhoto', photo).error, /indisponível/);
  assert.equal(app.writes.length, 0);
  assert.equal(app.calls.length, 2);
});
