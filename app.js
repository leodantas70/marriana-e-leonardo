const config = window.WEDDING_CONFIG;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const configuredApi = window.WEDDING_DEPLOYMENT?.googleApiUrl || config.googleApiUrl;
const googleApiUrl = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(configuredApi) ? configuredApi : '';

function openFormDialog(dialog) {
  if (window.WEDDING_DEPLOYMENT?.static && !googleApiUrl) {
    $('form', dialog).hidden = true;
    $('.steps', dialog)?.setAttribute('hidden', '');
    if (!$('[data-form-unavailable]', dialog)) {
      const notice = element('p', 'form-help', 'O envio online será disponibilizado em breve. Entre em contato com os noivos.');
      notice.dataset.formUnavailable = '';
      $('h2', dialog).after(notice);
    }
  }
  dialog.showModal();
  dialog.scrollTop = 0;
}

$$('[data-close-dialog]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
$$('dialog').forEach(dialog => dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
}));

async function requestApi(url, options = {}) {
  try {
    const response = await fetch(url, {
      credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(20000), ...options,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) {
      const error = new Error(data?.error || 'O serviço está indisponível no momento. Tente novamente em instantes.');
      error.code = data?.code;
      throw error;
    }
    return data;
  } catch (error) {
    if (['TypeError', 'TimeoutError'].includes(error.name)) throw new Error('Não conseguimos obter uma resposta. Verifique sua conexão e tente novamente.');
    throw error;
  }
}

function postGoogle(action, data, timeout = 20000) {
  return requestApi(googleApiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ action, data }),
    signal: AbortSignal.timeout(timeout),
  });
}

function submitForm(action, data) {
  if (googleApiUrl) return postGoogle(action, data);
  if (window.WEDDING_DEPLOYMENT?.static) throw new Error('O envio online será disponibilizado em breve.');
  return requestApi(action === 'rsvp' ? '/api/rsvp' : '/api/messages', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatMobilePhone(value) {
  let digits = value.replace(/\D/g, '');
  if (digits.length > 11 && digits.startsWith('55')) digits = digits.slice(2);
  digits = digits.slice(0, 11);
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function maskMobilePhone(input) {
  const raw = input.value;
  let digitPosition = raw.slice(0, input.selectionStart ?? raw.length).replace(/\D/g, '').length;
  if (raw.replace(/\D/g, '').length > 11 && raw.replace(/\D/g, '').startsWith('55')) digitPosition -= 2;
  input.value = formatMobilePhone(raw);
  let cursor = 0;
  let digits = 0;
  while (cursor < input.value.length && digits < Math.max(0, digitPosition)) {
    if (/\d/.test(input.value[cursor])) digits++;
    cursor++;
  }
  input.setSelectionRange(cursor, cursor);
}

function validateText(input) {
  let error = '';
  if (input.required && !input.value.trim()) error = 'Preencha este campo.';
  else if (input.type === 'tel' && !/^\([1-9]{2}\) 9\d{4}-\d{4}$/.test(input.value)) error = 'Informe um celular com DDD no formato (38) 99999-9999.';
  else if (input.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim())) error = 'Informe um e-mail válido.';
  input.setCustomValidity(error);
}
document.addEventListener('input', event => {
  if (event.target.matches('input[type=tel]')) maskMobilePhone(event.target);
  if (event.target.matches('input:is([type=text], [type=tel], [type=email], :not([type])), textarea')) validateText(event.target);
});
