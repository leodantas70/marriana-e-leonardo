const MAX_PHOTO_BYTES = 12000000;
const MAX_UPLOAD_BODY = 4 * Math.ceil(MAX_PHOTO_BYTES / 3) + 1024;
const GUEST_COLUMNS = ['Confirmação', 'Recebido em', 'Grupo', 'Nome', 'Responsável', 'Telefone', 'Quantidade', 'Verificação do envio'];
const MESSAGE_COLUMNS = ['Envio', 'Recebido em', 'Nome', 'Mensagem', 'Pode exibir no casamento', 'Verificação do envio', 'Pode exibir no site'];

class RequestError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

function doGet(event) {
  return respond_(() => {
    if (event.parameter.action === 'photos') return listPhotos_(event.parameter.pageToken);
    if (event.parameter.action === 'messages') return listPublicMessages_();
    throw new RequestError('Operação inválida.');
  });
}

function doPost(event) {
  return respond_(() => {
    const body = event.postData?.contents;
    if (!body || body.length > MAX_UPLOAD_BODY) throw new RequestError('Envio vazio ou acima do limite permitido.');
    let request;
    try {
      request = JSON.parse(body);
    } catch {
      throw new RequestError('Dados inválidos.');
    }
    if (request?.action === 'uploadPhoto') return uploadPhoto_(request.data);
    if (body.length > 32768) throw new RequestError('Dados acima do limite permitido.');
    if (request?.action === 'rsvp') return saveSubmission_('rsvp', validateRsvp_(request.data));
    if (request?.action === 'message') {
      const data = validateMessage_(request.data);
      requireApprovedMessage_(data);
      return saveSubmission_('message', data);
    }
    throw new RequestError('Operação inválida.');
  });
}

function respond_(processRequest) {
  let result;
  try {
    result = { ok: true, ...processRequest() };
  } catch (error) {
    if (!(error instanceof RequestError)) console.error('Falha no processamento do site do casamento.');
    result = error instanceof RequestError
      ? { ok: false, error: error.message, code: error.code }
      : { ok: false, error: 'Não foi possível concluir agora. Tente novamente em instantes.' };
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function withLock_(operation) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(12000)) throw new RequestError('O serviço está ocupado. Aguarde alguns instantes e tente novamente.');
  try {
    return operation();
  } finally {
    lock.releaseLock();
  }
}

function settings_() {
  return PropertiesService.getScriptProperties();
}

function validatedText_(value, label, max) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(value)) {
    throw new RequestError(`${label}: preencha corretamente (máximo de ${max} caracteres).`);
  }
  return value.trim();
}

function submissionId_(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new RequestError('Identificador inválido. Recarregue a página e tente novamente.');
  }
  return value.toLowerCase();
}

function validateRsvp_(data) {
  const { adults, olderChildren, youngerChildren } = data || {};
  if (!Array.isArray(adults) || adults.length < 1 || adults.length > 30) throw new RequestError('Informe de 1 a 30 adultos.');
  if (!Array.isArray(olderChildren) || olderChildren.length > 30) throw new RequestError('Informe até 30 crianças com 9 anos ou mais.');
  if (!Number.isInteger(youngerChildren) || youngerChildren < 0 || youngerChildren > 30) throw new RequestError('Quantidade de crianças menores de 9 anos inválida.');
  return {
    id: submissionId_(data.id),
    adults: adults.map((adult, index) => {
      const name = validatedText_(adult?.name, 'Nome', 120);
      if (index) return { name };
      const phone = validatedText_(adult.phone, 'Telefone', 30);
      if (!/^\+?[\d\s().-]+$/.test(phone) || !/^\d{8,15}$/.test(phone.replace(/\D/g, ''))) {
        throw new RequestError('Informe um telefone válido com DDD para o primeiro adulto.');
      }
      return { name, phone };
    }),
    olderChildren: olderChildren.map(name => validatedText_(name, 'Nome da criança', 120)),
    youngerChildren,
  };
}

function validateMessage_(data) {
  if (typeof data?.displayConsent !== 'boolean') throw new RequestError('Autorização de exibição inválida.');
  if (data.siteConsent !== undefined && typeof data.siteConsent !== 'boolean') throw new RequestError('Autorização de publicação inválida.');
  return {
    id: submissionId_(data.id),
    name: validatedText_(data.name, 'Nome', 120),
    message: validatedText_(data.message, 'Mensagem', 2000),
    displayConsent: data.displayConsent,
    ...(data.siteConsent === true ? { siteConsent: true } : {}),
  };
}

function listPublicMessages_() {
  const spreadsheetId = settings_().getProperty('SPREADSHEET_ID');
  if (!spreadsheetId) return { messages: [] };
  const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName('Mensagens');
  const lastRow = sheet?.getLastRow() || 0;
  if (lastRow < 2 || sheet.getMaxColumns() < MESSAGE_COLUMNS.length) return { messages: [] };
  const [header, ...rows] = sheet.getRange(1, 1, lastRow, MESSAGE_COLUMNS.length).getValues();
  if (!MESSAGE_COLUMNS.every((name, index) => header[index] === name)) return { messages: [] };
  const messages = rows.reverse()
    .filter(row => row[6] === 'Sim' && typeof row[2] === 'string' && typeof row[3] === 'string' && row[2] && row[3])
    .map(row => ({ name: row[2], message: row[3] }));
  return { messages };
}

function spreadsheetText_(value) {
  return value ? "'" + value : '';
}

function guestRows_(data, received, digest) {
  const responsible = data.adults[0].name;
  const row = (group, name, phone, count) => [
    data.id, received, group, spreadsheetText_(name), spreadsheetText_(responsible), spreadsheetText_(phone), count, digest,
  ];
  const rows = [
    ...data.adults.map(adult => row('Adulto', adult.name, adult.phone, 1)),
    ...data.olderChildren.map(name => row('Criança com 9 anos ou mais', name, '', 1)),
  ];
  if (data.youngerChildren) rows.push(row('Criança menor de 9 anos', '', '', data.youngerChildren));
  return rows;
}

function migrateGuestSheet_(sheet) {
  const [columns] = sheet.getRange(1, 1, 1, GUEST_COLUMNS.length).getValues();
  if (GUEST_COLUMNS.every((name, index) => name === columns[index])) return;
  const oldColumns = GUEST_COLUMNS.map((name, index) => index === 4 ? 'E-mail' : name);
  if (!oldColumns.every((name, index) => name === columns[index])) {
    throw new RequestError('A aba de convidados precisa ser configurada pelos noivos.');
  }
  const count = sheet.getLastRow() - 1;
  if (count > 0) {
    const rows = sheet.getRange(2, 1, count, GUEST_COLUMNS.length).getValues();
    const responsible = new Map();
    for (const row of rows) {
      if (row[2] === 'Adulto' && row[3] && (!responsible.has(row[0]) || row[5])) {
        responsible.set(row[0], row[3]);
      }
    }
    if (rows.some(row => row[0] && !responsible.has(row[0]))) {
      throw new RequestError('Há uma confirmação sem adulto responsável na planilha. Confira a aba Convidados.');
    }
    sheet.getRange(2, 5, count, 1).setValues(rows.map(row => [spreadsheetText_(responsible.get(row[0]))]));
    SpreadsheetApp.flush();
  }
  // O cabeçalho só muda após os dados. A atualização pode ser repetida após uma interrupção.
  sheet.getRange(1, 5).setValue(GUEST_COLUMNS[4]);
  SpreadsheetApp.flush();
}

// Execute no editor para atualizar também as confirmações anteriores.
function atualizarResponsaveis() {
  return withLock_(() => {
    const spreadsheet = SpreadsheetApp.openById(settings_().getProperty('SPREADSHEET_ID'));
    const sheet = spreadsheet.getSheetByName('Convidados');
    if (!sheet || !sheet.getLastRow()) return;
    migrateGuestSheet_(sheet);
    console.log('Responsáveis configurados em ' + (sheet.getLastRow() - 1) + ' linhas de convidados.');
  });
}

function sameGuestSubmission_(sheet, data) {
  const previous = sheet.getRange(2, 1, sheet.getLastRow() - 1, GUEST_COLUMNS.length).getValues()
    .filter(row => row[0] === data.id)
    .map(row => [row[2], row[3], row[4], String(row[5] || ''), row[6]]);
  const expected = guestRows_(data, '', '').map(row => [
    row[2], row[3] ? row[3].slice(1) : '', row[4].slice(1), row[5] ? row[5].slice(1) : '', row[6],
  ]);
  return JSON.stringify(previous) === JSON.stringify(expected);
}

function saveSubmission_(kind, data) {
  const spreadsheetId = settings_().getProperty('SPREADSHEET_ID');
  if (!spreadsheetId) throw new RequestError('O recebimento de respostas será disponibilizado em breve.');
  const rsvp = kind === 'rsvp';
  const title = rsvp ? 'Convidados' : 'Mensagens';
  const columns = rsvp ? GUEST_COLUMNS : MESSAGE_COLUMNS;
  const digestColumn = rsvp ? columns.length : 6;
  const digest = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(data), Utilities.Charset.UTF_8));
  return withLock_(() => {
    const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
    const sheet = spreadsheet.getSheetByName(title) || spreadsheet.insertSheet(title);
    if (sheet.getMaxColumns() < columns.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), columns.length - sheet.getMaxColumns());
    }
    const header = sheet.getRange(1, 1, 1, columns.length);
    const existingRows = sheet.getLastRow();
    if (!existingRows) {
      header.setValues([columns]);
      sheet.setFrozenRows(1);
      sheet.hideColumns(digestColumn);
    } else {
      if (rsvp) migrateGuestSheet_(sheet);
      const [currentColumns] = header.getValues();
      if (columns.slice(0, digestColumn).some((name, index) => name !== currentColumns[index])) {
        throw new RequestError('A aba de respostas precisa ser configurada pelos noivos.');
      }
      if (!rsvp && currentColumns[6] !== MESSAGE_COLUMNS[6]) {
        if (currentColumns[6] !== '' || (existingRows > 1 && !sheet.getRange(2, 7, existingRows - 1, 1).isBlank())) {
          throw new RequestError('A coluna de autorização para o site precisa ser configurada pelos noivos.');
        }
        sheet.getRange(1, 7).setValue(MESSAGE_COLUMNS[6]);
        SpreadsheetApp.flush();
      }
    }
    const lastRow = Math.max(1, existingRows);
    if (lastRow > 1) {
      const match = sheet.getRange(2, 1, lastRow - 1, 1).createTextFinder(data.id).matchEntireCell(true).findNext();
      if (match) {
        if (sheet.getRange(match.getRow(), digestColumn).getValue() !== digest && !(rsvp && sameGuestSubmission_(sheet, data))) {
          throw new RequestError('Este envio já foi registrado com outros dados. Recarregue a página antes de enviar novamente.');
        }
        return { id: data.id };
      }
    }
    const received = new Date();
    const rows = rsvp ? guestRows_(data, received, digest) : [[
      data.id, received, spreadsheetText_(data.name), spreadsheetText_(data.message), data.displayConsent ? 'Sim' : 'Não', digest,
      data.siteConsent === true ? 'Sim' : 'Não',
    ]];
    const missingRows = lastRow + rows.length - sheet.getMaxRows();
    if (missingRows > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missingRows);
    sheet.getRange(lastRow + 1, 1, rows.length, columns.length).setValues(rows);
    SpreadsheetApp.flush();
    return { id: data.id };
  });
}
