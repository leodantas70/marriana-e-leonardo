import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const oldHeader = ['Confirmação', 'Recebido em', 'Grupo', 'Nome', 'E-mail', 'Telefone', 'Quantidade', 'Verificação do envio'];
const newHeader = oldHeader.map(name => name === 'E-mail' ? 'Responsável' : name);
const received = '2026-12-21';

function sheetWith(rows, { interruptHeaderOnce = false } = {}) {
  const values = rows.map(row => [...row]);
  const sheet = {
    values,
    getLastRow: () => values.length,
    getMaxRows: () => 1000,
    getMaxColumns: () => 8,
    setFrozenRows() {}, hideColumns() {}, insertRowsAfter() {},
    getRange(row, column, height = 1, width = 1) {
      const range = {
        getValues: () => Array.from({ length: height }, (_, i) =>
          Array.from({ length: width }, (_, j) => values[row - 1 + i]?.[column - 1 + j] ?? '')),
        getValue: () => range.getValues()[0][0],
        setValues(data) {
          if (row === 1 && column === 5 && interruptHeaderOnce) {
            interruptHeaderOnce = false;
            throw new Error('Interrupção simulada antes do cabeçalho');
          }
          data.forEach((line, i) => line.forEach((value, j) => {
            values[row - 1 + i] ||= [];
            values[row - 1 + i][column - 1 + j] = typeof value === 'string' && value.startsWith("'") ? value.slice(1) : value;
          }));
          return range;
        },
        setValue: value => range.setValues([[value]]),
        createTextFinder(text) {
          const finder = {
            matchEntireCell: () => finder,
            findNext() {
              const index = values.findIndex((line, i) => i >= row - 1 && line[column - 1] === text);
              return index < 0 ? null : { getRow: () => index + 1 };
            },
          };
          return finder;
        },
      };
      return range;
    },
  };
  return sheet;
}

function appsScript(sheet) {
  const context = createContext({
    console: { log() {}, error() {} },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ setMimeType: () => text }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'test-spreadsheet' }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet }), flush() {} },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (algorithm, input) => createHash(algorithm).update(input).digest(),
      base64EncodeWebSafe: data => Buffer.from(data).toString('base64url'),
    },
  });
  runInContext(readFileSync(new URL('../google/Code.gs', import.meta.url), 'utf8'), context);
  return {
    migrate: () => context.atualizarResponsaveis(),
    post: data => JSON.parse(context.doPost({ postData: { contents: JSON.stringify({ action: 'rsvp', data }) } })),
  };
}

test('atualiza todos os responsáveis por confirmação e preserva as outras colunas', () => {
  const first = randomUUID();
  const second = randomUUID();
  const original = [
    oldHeader,
    [first, received, 'Adulto', 'Convidado A', '', '', 1, 'old-digest'],
    [first, received, 'Adulto', 'Responsável A', 'a@example.com', '38999990000', 1, 'old-digest'],
    [first, received, 'Criança com 9 anos ou mais', 'Criança A', '', '', 1, 'old-digest'],
    [first, received, 'Criança menor de 9 anos', '', '', '', 4, 'old-digest'],
    [second, received, 'Adulto', 'Responsável B', 'b@example.com', '38999990001', 1, 'other-digest'],
    [second, received, 'Adulto', 'Responsável B', '', '', 1, 'other-digest'],
  ];
  const sheet = sheetWith(original);
  const script = appsScript(sheet);
  script.migrate();
  assert.deepEqual(sheet.values[0], newHeader);
  assert.deepEqual(sheet.values.slice(1).map(row => row[4]), [
    'Responsável A', 'Responsável A', 'Responsável A', 'Responsável A', 'Responsável B', 'Responsável B',
  ]);
  const withoutResponsible = rows => rows.slice(1).map(row => row.filter((_, index) => index !== 4));
  assert.deepEqual(withoutResponsible(sheet.values), withoutResponsible(original));
  const migrated = JSON.stringify(sheet.values);
  script.migrate();
  assert.equal(JSON.stringify(sheet.values), migrated);
});

test('uma atualização interrompida pode ser repetida sem perder convidados', () => {
  const id = randomUUID();
  const sheet = sheetWith([oldHeader, [id, received, 'Adulto', 'Pessoa Teste', 'a@example.com', '38999990000', 1, 'old']], { interruptHeaderOnce: true });
  const script = appsScript(sheet);
  assert.throws(() => script.migrate());
  script.migrate();
  assert.deepEqual(sheet.values[0], newHeader);
  assert.equal(sheet.values[1][4], 'Pessoa Teste');
  assert.equal(sheet.values.length, 2);
});

test('reenvia cadastro antigo sem duplicar e grava novos grupos sem e-mail', () => {
  const id = randomUUID();
  const data = { id, adults: [{ name: 'Responsável', email: 'antigo@example.com', phone: '38999990000' }, { name: 'Convidada' }], olderChildren: ['Criança'], youngerChildren: 2 };
  const sheet = sheetWith([
    oldHeader,
    [id, received, 'Adulto', 'Responsável', 'antigo@example.com', '38999990000', 1, 'old'],
    [id, received, 'Adulto', 'Convidada', '', '', 1, 'old'],
    [id, received, 'Criança com 9 anos ou mais', 'Criança', '', '', 1, 'old'],
    [id, received, 'Criança menor de 9 anos', '', '', '', 2, 'old'],
  ]);
  const script = appsScript(sheet);
  assert.deepEqual(script.post(data), { ok: true, id });
  assert.equal(sheet.values.length, 5);
  assert.equal(script.post({ ...data, youngerChildren: 3 }).ok, false);
  const next = { ...data, id: randomUUID(), adults: [{ name: '=Nome literal', phone: '38999990001' }] };
  assert.equal(script.post(next).ok, true);
  assert.equal(script.post(next).ok, true);
  assert.equal(sheet.values.length, 8);
  assert.deepEqual(sheet.values.slice(5).map(row => row[4]), ['=Nome literal', '=Nome literal', '=Nome literal']);
  assert.equal(JSON.stringify(sheet.values).includes('example.com'), false);
});

test('cadastro sem adulto responsável não sofre atualização parcial', () => {
  const sheet = sheetWith([oldHeader, [randomUUID(), received, 'Criança menor de 9 anos', '', '', '', 2, 'old']]);
  const before = JSON.stringify(sheet.values);
  assert.throws(() => appsScript(sheet).migrate());
  assert.equal(JSON.stringify(sheet.values), before);
});
