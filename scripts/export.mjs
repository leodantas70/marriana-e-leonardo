import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateRsvp } from '../lib/validation.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dbPath = process.env.DATA_FILE || join(root, 'data', 'wedding.sqlite');
if (!existsSync(dbPath)) {
  console.error('Nenhuma resposta recebida ainda. Inicie o site com npm start.');
  process.exitCode = 1;
} else {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const records = db.prepare('SELECT kind, payload, created_at FROM submissions ORDER BY created_at').all();
  db.close();
  const rsvps = records.filter(row => row.kind === 'rsvp').map(row => ({ ...validateRsvp(JSON.parse(row.payload)), createdAt: row.created_at }));
  const messages = records.filter(row => row.kind === 'message').map(row => ({ ...JSON.parse(row.payload), createdAt: row.created_at }));
  const directory = resolve(process.env.EXPORT_DIR || join(root, 'exports'), new Date().toISOString().replace(/[:.]/g, '-'));
  mkdirSync(directory, { recursive: true });
  // Neutralize spreadsheet formula prefixes before producing a CSV.
  const cell = value => {
    const source = String(value ?? '');
    const safe = /^[\s]*[=+@-]/.test(source) ? `'${source}` : source;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const csv = rows => '\uFEFF' + rows.map(row => row.map(cell).join(';')).join('\r\n');
  const guests = [['Confirmação', 'Recebido em', 'Grupo', 'Nome', 'Responsável', 'Telefone', 'Quantidade']];
  for (const rsvp of rsvps) {
    const responsible = rsvp.adults[0].name;
    rsvp.adults.forEach(adult => guests.push([rsvp.id, rsvp.createdAt, 'Adulto', adult.name, responsible, adult.phone, 1]));
    rsvp.olderChildren.forEach(name => guests.push([rsvp.id, rsvp.createdAt, 'Criança com 9 anos ou mais', name, responsible, '', 1]));
    if (rsvp.youngerChildren) guests.push([rsvp.id, rsvp.createdAt, 'Criança menor de 9 anos', '', responsible, '', rsvp.youngerChildren]);
  }
  const messageRows = list => [['Recebido em', 'Nome', 'Mensagem', 'Pode exibir no casamento'], ...list.map(message => [message.createdAt, message.name, message.message, message.displayConsent ? 'Sim' : 'Não'])];
  writeFileSync(join(directory, 'convidados.csv'), csv(guests));
  writeFileSync(join(directory, 'mensagens-privadas-dos-noivos.csv'), csv(messageRows(messages)));
  writeFileSync(join(directory, 'mensagens-autorizadas-para-exibicao.csv'), csv(messageRows(messages.filter(message => message.displayConsent === true))));
  writeFileSync(join(directory, 'backup-respostas.json'), JSON.stringify({ rsvps, messages }, null, 2));
  console.log(`${rsvps.length} confirmação(ões) e ${messages.length} mensagem(ns) exportadas em ${directory}`);
}
