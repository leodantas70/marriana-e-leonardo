function pixChecksum(value) {
  let checksum = 0xffff;
  for (const character of value) {
    checksum ^= character.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit++) {
      checksum = checksum & 0x8000 ? (checksum << 1) ^ 0x1021 : checksum << 1;
      checksum &= 0xffff;
    }
  }
  return checksum.toString(16).toUpperCase().padStart(4, '0');
}

function pixField(id, value) {
  return id + String(value.length).padStart(2, '0') + value;
}

function pixReceiverText(value, maximum) {
  return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/[^A-Z0-9 $%*+./:\-]/g, '').trim().slice(0, maximum);
}

function createPixCode({ key, holder, city, amountCents, reference = '***' }) {
  if (typeof key !== 'string' || !/^[\x21-\x7e]{1,77}$/.test(key)) {
    throw new Error('A chave Pix precisa ser configurada pelos noivos.');
  }
  const name = pixReceiverText(holder || '', 25);
  const location = pixReceiverText(city || '', 15);
  if (!name || !location || !Number.isSafeInteger(amountCents) || amountCents < 1 || amountCents > 99999999999) {
    throw new Error('Informe um valor válido para o presente.');
  }
  if (!/^(?:[A-Za-z0-9]{1,25}|\*{3})$/.test(reference)) {
    throw new Error('Identificação do presente inválida.');
  }
  const receiver = pixField('00', 'br.gov.bcb.pix') + pixField('01', key);
  const code = pixField('00', '01') + pixField('26', receiver) + pixField('52', '0000') +
    pixField('53', '986') + pixField('54', (amountCents / 100).toFixed(2)) +
    pixField('58', 'BR') + pixField('59', name) + pixField('60', location) +
    pixField('62', pixField('05', reference)) + '6304';
  return code + pixChecksum(code);
}
