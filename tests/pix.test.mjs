import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const context = createContext({});
runInContext(readFileSync(new URL('../pix.js', import.meta.url), 'utf8'), context);

function fields(payload) {
  const result = new Map();
  let offset = 0;
  while (offset < payload.length) {
    const id = payload.slice(offset, offset + 2);
    const length = Number(payload.slice(offset + 2, offset + 4));
    assert.ok(Number.isInteger(length));
    const value = payload.slice(offset + 4, offset + 4 + length);
    assert.equal(value.length, length);
    result.set(id, value);
    offset += 4 + length;
  }
  assert.equal(offset, payload.length);
  return result;
}

const receiver = { key: 'presente@example.com', holder: 'José dos Santos', city: 'Montes Claros' };

test('o Pix mantém a chave e o valor exatos de cada presente em reais', () => {
  for (const amountCents of [5000, 8000, 10000, 15000, 18000, 25000, 200000, 12345]) {
    const code = context.createPixCode({ ...receiver, amountCents, reference: 'presente1' });
    const payload = fields(code);
    const merchant = fields(payload.get('26'));
    assert.equal(merchant.get('00'), 'br.gov.bcb.pix');
    assert.equal(merchant.get('01'), receiver.key);
    assert.equal(payload.get('54'), (amountCents / 100).toFixed(2));
    assert.equal(payload.get('53'), '986');
    assert.equal(payload.get('59'), 'JOSE DOS SANTOS');
    assert.equal(payload.get('60'), 'MONTES CLAROS');
    assert.equal(fields(payload.get('62')).get('05'), 'presente1');
    assert.equal(payload.get('63'), context.pixChecksum(code.slice(0, -4)));
  }
});

test('usa CRC16-CCITT-FALSE no código Pix', () => {
  assert.equal(context.pixChecksum('123456789'), '29B1');
});

test('rejeita valores inválidos e dados que não cabem no padrão do Pix', () => {
  for (const amountCents of [0, -1, NaN, Infinity, 50.5, 100000000000]) {
    assert.throws(() => context.createPixCode({ ...receiver, amountCents }));
  }
  for (const invalid of [{ key: '' }, { key: 'x'.repeat(78) }, { holder: '' }, { city: '' }, { reference: 'presente-inválido' }]) {
    assert.throws(() => context.createPixCode({ ...receiver, amountCents: 5000, ...invalid }));
  }
});
