export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function invalid(message) { throw new HttpError(400, message); }
function text(value, label, max) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(value)) invalid(`${label}: preencha corretamente (máximo de ${max} caracteres).`);
  return value.trim();
}
function id(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) invalid('Identificador inválido. Recarregue a página e tente novamente.');
  return value.toLowerCase();
}
function object(value) { if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Dados inválidos.'); }
export function validateRsvp(value) {
  object(value);
  if (!Array.isArray(value.adults) || value.adults.length < 1 || value.adults.length > 30) invalid('Informe de 1 a 30 adultos.');
  if (!Array.isArray(value.olderChildren) || value.olderChildren.length > 30) invalid('Informe até 30 crianças com 9 anos ou mais.');
  if (!Number.isInteger(value.youngerChildren) || value.youngerChildren < 0 || value.youngerChildren > 30) invalid('Quantidade de crianças menores de 9 anos inválida.');
  const adults = value.adults.map((adult, index) => {
    object(adult);
    const name = text(adult.name, 'Nome', 120);
    if (index > 0) return { name };
    const email = text(adult.email, 'E-mail', 254);
    const phone = text(adult.phone, 'Telefone', 30);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('Informe um e-mail válido para o primeiro adulto.');
    if (!/^\+?[\d\s().-]+$/.test(phone) || !/^\d{8,15}$/.test(phone.replace(/\D/g, ''))) invalid('Informe um telefone válido com DDD para o primeiro adulto.');
    return { name, email, phone };
  });
  return { id: id(value.id), adults, olderChildren: value.olderChildren.map(name => text(name, 'Nome da criança', 120)), youngerChildren: value.youngerChildren };
}
export function validateMessage(value) {
  object(value);
  if (typeof value.displayConsent !== 'boolean') invalid('A autorização de exibição deve ser marcada ou desmarcada.');
  if (value.siteConsent !== undefined && typeof value.siteConsent !== 'boolean') invalid('A autorização de publicação deve ser marcada ou desmarcada.');
  return {
    id: id(value.id),
    name: text(value.name, 'Nome', 120),
    message: text(value.message, 'Mensagem', 2000),
    displayConsent: value.displayConsent,
    ...(value.siteConsent === true ? { siteConsent: true } : {}),
  };
}
