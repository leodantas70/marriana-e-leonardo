import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';

test('exportação para exibição inclui somente mensagens autorizadas e neutraliza fórmulas em CSV', () => {
  const directory = mkdtempSync(join(tmpdir(), 'casamento-export-test-'));
  const dbPath = join(directory, 'test.sqlite');
  const exportDir = join(directory, 'exports');
  try {
    const db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE submissions (id TEXT PRIMARY KEY, kind TEXT, payload TEXT, created_at TEXT)');
    const insert = db.prepare('INSERT INTO submissions VALUES (?, ?, ?, ?)');
    const privateMessage = { id: randomUUID(), name: 'Pessoa Privada', message: 'APENAS PARA OS NOIVOS', displayConsent: false };
    const publicMessage = { id: randomUUID(), name: '=TESTE()', message: 'AUTORIZADA PARA A FESTA', displayConsent: true };
    for (const message of [privateMessage, publicMessage]) insert.run(message.id, 'message', JSON.stringify(message), new Date().toISOString());
    const rsvp = { id: randomUUID(), adults: [{ name: 'Responsável Teste', phone: '38999990000', email: 'antigo@example.com' }, { name: 'Convidado Teste' }], olderChildren: ['Criança Teste'], youngerChildren: 2 };
    insert.run(rsvp.id, 'rsvp', JSON.stringify(rsvp), new Date().toISOString());
    db.close();
    const root = dirname(dirname(fileURLToPath(import.meta.url)));
    execFileSync(process.execPath, [join(root, 'scripts', 'export.mjs')], { env: { ...process.env, DATA_FILE: dbPath, EXPORT_DIR: exportDir } });
    const output = join(exportDir, readdirSync(exportDir)[0]);
    const publicCsv = readFileSync(join(output, 'mensagens-autorizadas-para-exibicao.csv'), 'utf8');
    const privateCsv = readFileSync(join(output, 'mensagens-privadas-dos-noivos.csv'), 'utf8');
    assert.ok(publicCsv.includes('AUTORIZADA PARA A FESTA'));
    assert.ok(!publicCsv.includes('APENAS PARA OS NOIVOS'));
    assert.ok(!publicCsv.includes('Pessoa Privada'));
    assert.ok(privateCsv.includes('APENAS PARA OS NOIVOS'));
    assert.ok(publicCsv.includes("'=TESTE()"));
    const backup = JSON.parse(readFileSync(join(output, 'backup-respostas.json'), 'utf8'));
    assert.equal(backup.messages.length, 2);
    assert.equal(backup.rsvps[0].adults[0].email, undefined);
    const guests = readFileSync(join(output, 'convidados.csv'), 'utf8');
    assert.ok(guests.includes('"Nome";"Responsável";"Telefone"'));
    assert.equal(guests.includes('E-mail'), false);
    assert.equal(guests.includes('antigo@example.com'), false);
    assert.equal(guests.split('"Responsável Teste"').length - 1, 5);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
