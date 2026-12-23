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

function readPixFields(code) {
  if (typeof code !== 'string' || !code || !/^[\x20-\x7e]+$/.test(code)) {
    throw new Error('O código Pix precisa ser conferido pelos noivos.');
  }
  const fields = [];
  const seen = new Set();
  let offset = 0;
  while (offset < code.length) {
    const header = code.slice(offset, offset + 4);
    const id = header.slice(0, 2);
    const length = Number(header.slice(2));
    const value = code.slice(offset + 4, offset + 4 + length);
    if (!/^\d{4}$/.test(header) || seen.has(id) || value.length !== length) {
      throw new Error('O código Pix precisa ser conferido pelos noivos.');
    }
    fields.push([id, value]);
    seen.add(id);
    offset += 4 + length;
  }
  return fields;
}

function createGiftPix(baseCode, amountCents) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 1 || amountCents > 99999999999) {
    throw new Error('O valor do presente está inválido.');
  }
  const original = readPixFields(baseCode);
  const fields = new Map(original);
  const account = new Map(readPixFields(fields.get('26')));
  if (fields.get('00') !== '01' || (fields.has('01') && fields.get('01') !== '11') || fields.get('53') !== '986' ||
      account.get('00') !== 'br.gov.bcb.pix' || !account.get('01') ||
      original.at(-1)[0] !== '63' || fields.get('63') !== pixChecksum(baseCode.slice(0, -4))) {
    throw new Error('O código Pix precisa ser conferido pelos noivos.');
  }
  const output = original.filter(([id]) => id !== '54' && id !== '63');
  const amountIndex = output.findIndex(([id]) => Number(id) > 54);
  output.splice(amountIndex < 0 ? output.length : amountIndex, 0, ['54', (amountCents / 100).toFixed(2)]);
  const code = output.map(([id, value]) => id + String(value.length).padStart(2, '0') + value).join('') + '6304';
  return code + pixChecksum(code);
}
