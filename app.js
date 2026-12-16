const config = window.WEDDING_CONFIG;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const rsvpDialog = $('#rsvp-dialog');
const messageDialog = $('#message-dialog');
let step = 0;
let sendingRsvp = false;
let sendingMessage = false;
const rsvpId = crypto.randomUUID();
const messageId = crypto.randomUUID();
const adultDrafts = [];
const childDrafts = [];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function openDialog(dialog) {
  if (window.WEDDING_STATIC_PREVIEW) {
    const form = $('form', dialog);
    if (form) form.hidden = true;
    if (!$('[data-static-notice]', dialog)) {
      const notice = element('p', 'form-help', 'O envio online ainda não está disponível. Entre em contato com os noivos para confirmar presença ou deixar sua mensagem.');
      notice.dataset.staticNotice = '';
      $('h2', dialog).after(notice);
    }
  }
  dialog.showModal();
  dialog.scrollTop = 0;
}
$$('[data-open-rsvp]').forEach(button => button.addEventListener('click', () => openDialog(rsvpDialog)));
$$('[data-open-message]').forEach(button => button.addEventListener('click', () => openDialog(messageDialog)));
$$('[data-close-dialog]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
$('#success-gift-link').addEventListener('click', () => rsvpDialog.close());
$$('dialog').forEach(dialog => dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
}));

const age = config.namedChildrenFromAge;
$('#older-label').textContent = `Crianças com ${age} anos ou mais`;
$('#younger-label').textContent = `Crianças menores de ${age} anos`;

function counts() {
  return {
    adults: Number($('#adult-count').value),
    older: $('#older-toggle').checked ? Number($('#older-count').value) : 0,
    younger: $('#younger-toggle').checked ? Number($('#younger-count').value) : 0,
  };
}

for (const group of ['older', 'younger']) {
  $(`#${group}-toggle`).addEventListener('change', event => {
    $(`#${group}-counter`).hidden = !event.target.checked;
    const input = $(`#${group}-count`);
    input.disabled = !event.target.checked;
    input.required = event.target.checked;
    input.min = '1';
    if (event.target.checked && Number(input.value) < 1) input.value = '1';
  });
}
$$('[data-counter]').forEach(button => button.addEventListener('click', () => {
  const input = document.getElementById(button.dataset.counter);
  input.value = Math.min(Number(input.max), Math.max(Number(input.min), Number(input.value || input.min) + Number(button.dataset.delta)));
  input.dispatchEvent(new Event('input', { bubbles: true }));
}));

function saveGuestDrafts() {
  $$('.adult-fields').forEach((fieldset, index) => {
    adultDrafts[index] = Object.fromEntries($$('input', fieldset).map(input => [input.dataset.field, input.value]));
  });
  $$('.child-name').forEach((input, index) => { childDrafts[index] = input.value; });
}

function field(labelText, name, type, value = '', autocomplete = '') {
  const label = element('label', 'field', labelText);
  const input = element('input');
  input.name = name;
  input.type = type;
  input.required = true;
  input.value = value;
  input.maxLength = type === 'email' ? 254 : type === 'tel' ? 30 : 120;
  input.dataset.field = name.split('-')[0];
  if (autocomplete) input.autocomplete = autocomplete;
  if (type === 'tel') input.inputMode = 'tel';
  label.append(input);
  return label;
}

function renderGuestFields() {
  saveGuestDrafts();
  const count = counts();
  const container = $('#guest-fields');
  container.replaceChildren();
  for (let i = 0; i < count.adults; i++) {
    const draft = adultDrafts[i] || {};
    const fieldset = element('fieldset', 'guest-fieldset adult-fields');
    fieldset.append(element('legend', '', `Adulto ${i + 1}${i === 0 ? ' · você' : ''}`));
    fieldset.append(field('Nome completo', `name-${i}`, 'text', draft.name, `section-adult${i} name`));
    if (i === 0) {
      const pair = element('div', 'field-pair');
      pair.append(field('E-mail', `email-${i}`, 'email', draft.email, `section-adult${i} email`));
      pair.append(field('Telefone com DDD', `phone-${i}`, 'tel', draft.phone, `section-adult${i} tel`));
      fieldset.append(pair);
    }
    container.append(fieldset);
  }
  for (let i = 0; i < count.older; i++) {
    const label = field(`Nome da criança ${i + 1} · ${age} anos ou mais`, `child-${i}`, 'text', childDrafts[i]);
    $('input', label).className = 'child-name';
    container.append(label);
  }
  if (count.younger) container.append(element('p', 'privacy-note', `${count.younger} ${count.younger === 1 ? 'criança menor' : 'crianças menores'} de ${age} anos. Não é necessário informar nomes.`));
}

function getRsvp() {
  saveGuestDrafts();
  const count = counts();
  return {
    id: rsvpId,
    adults: adultDrafts.slice(0, count.adults).map((adult, index) => index === 0
      ? { name: adult.name.trim(), email: adult.email.trim(), phone: adult.phone.trim() }
      : { name: adult.name.trim() }),
    olderChildren: childDrafts.slice(0, count.older).map(name => name.trim()),
    youngerChildren: count.younger,
  };
}

function summary(data) {
  const total = data.adults.length + data.olderChildren.length + data.youngerChildren;
  const adults = data.adults.length;
  const children = data.olderChildren.length + data.youngerChildren;
  return `${total} ${total === 1 ? 'convidado' : 'convidados'}: ${adults} ${adults === 1 ? 'adulto' : 'adultos'}${children ? ` e ${children} ${children === 1 ? 'criança' : 'crianças'}` : ''}.`;
}

function renderReview() {
  const data = getRsvp();
  const review = $('#rsvp-review');
  review.replaceChildren(element('p', 'review-total', summary(data)));
  data.adults.forEach(adult => {
    const card = element('div', 'review-card');
    card.append(element('strong', '', adult.name));
    if (adult.email) card.append(element('p', '', adult.email));
    if (adult.phone) card.append(element('p', '', adult.phone));
    review.append(card);
  });
  if (data.olderChildren.length) {
    const card = element('div', 'review-card');
    card.append(element('strong', '', `Crianças com ${age} anos ou mais`));
    data.olderChildren.forEach(name => card.append(element('p', '', name)));
    review.append(card);
  }
  if (data.youngerChildren) review.append(element('p', '', `${data.youngerChildren} ${data.youngerChildren === 1 ? 'criança menor' : 'crianças menores'} de ${age} anos, sem identificação.`));
}

function showStep(next) {
  step = next;
  $$('[data-step]').forEach(section => {
    const active = Number(section.dataset.step) === step;
    section.hidden = !active;
    $$('input', section).forEach(input => { input.disabled = !active; });
  });
  if (step === 0) for (const group of ['older', 'younger']) $(`#${group}-count`).disabled = !$(`#${group}-toggle`).checked;
  $$('.steps li').forEach((item, index) => {
    item.classList.toggle('active', index <= step);
    if (index === step) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  $('#rsvp-back').hidden = step === 0;
  $('#rsvp-next').textContent = step === 2 ? 'Confirmar presença' : 'Continuar';
  $('#rsvp-error').textContent = '';
  rsvpDialog.scrollTop = 0;
  const focusTarget = step === 2 ? $('#invitation-notice') : $(`[data-step="${step}"] h3`);
  focusTarget.tabIndex = -1;
  focusTarget.focus({ preventScroll: true });
}

function validateText(input) {
  let error = '';
  if (input.required && !input.value.trim()) error = 'Preencha este campo.';
  else if (input.type === 'tel' && !/^\+?[\d\s().-]+$/.test(input.value.trim())) error = 'Informe um telefone válido.';
  else if (input.type === 'tel' && !/^\d{8,15}$/.test(input.value.replace(/\D/g, ''))) error = 'Informe um telefone com DDD, entre 8 e 15 dígitos.';
  else if (input.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim())) error = 'Informe um e-mail válido.';
  input.setCustomValidity(error);
}
document.addEventListener('input', event => {
  if (event.target.matches('input:not([type=number]):not([type=checkbox]), textarea')) validateText(event.target);
});

async function post(endpoint, payload) {
  try {
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(20000),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) throw new Error(data?.error || 'Não foi possível enviar agora. Seus dados continuam aqui; tente novamente.');
    return data;
  } catch (error) {
    if (error.name === 'TypeError' || error.name === 'TimeoutError') throw new Error('Não conseguimos confirmar o envio. Verifique sua conexão e tente novamente. Seus dados foram mantidos.');
    throw error;
  }
}

$('#rsvp-back').addEventListener('click', () => { saveGuestDrafts(); showStep(step - 1); });
$('#rsvp-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (sendingRsvp) return;
  if (step === 0) {
    const count = counts();
    if (Object.values(count).some(value => !Number.isInteger(value) || value < 0 || value > 30) || count.adults < 1) {
      $('#rsvp-error').textContent = 'Informe de 1 a 30 adultos e de 0 a 30 crianças em cada faixa.';
      return;
    }
    renderGuestFields();
    showStep(1);
  } else if (step === 1) {
    $$('input', $('#guest-fields')).forEach(validateText);
    if (!event.target.reportValidity()) return;
    renderReview();
    showStep(2);
  } else {
    const data = getRsvp();
    sendingRsvp = true;
    $('#rsvp-next').disabled = true;
    $('#rsvp-back').disabled = true;
    $('#rsvp-next').textContent = 'Confirmando…';
    $('#rsvp-error').textContent = '';
    try {
      await post('/api/rsvp', data);
      $('#rsvp-content').hidden = true;
      $('#rsvp-success').hidden = false;
      $('#confirmation-summary').textContent = summary(data);
      rsvpDialog.setAttribute('aria-labelledby', 'confirmation-heading');
      $('#rsvp-success h2').id = 'confirmation-heading';
      $('#rsvp-success').focus();
      rsvpDialog.scrollTop = 0;
    } catch (error) {
      $('#rsvp-error').textContent = error.message;
    } finally {
      sendingRsvp = false;
      $('#rsvp-next').disabled = false;
      $('#rsvp-back').disabled = false;
      $('#rsvp-next').textContent = 'Confirmar presença';
    }
  }
});

const pix = $('#pix-details');
if (config.pixKey) {
  pix.replaceChildren(element('span', 'pix-key-label', 'CHAVE PIX · E-MAIL'));
  const key = element('span', 'pix-key', config.pixKey);
  key.id = 'pix-key';
  pix.append(key);
  const holder = element('p', 'pix-holder', config.pixHolder);
  if (config.pixBank) holder.append(element('span', '', config.pixBank));
  pix.append(holder);
  const button = element('button', 'button', 'Copiar chave Pix');
  button.type = 'button';
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(config.pixKey);
      $('#pix-feedback').textContent = 'Chave copiada! Cole no aplicativo do seu banco.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(key);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      $('#pix-feedback').textContent = 'Selecione e copie a chave acima para usar no aplicativo do seu banco.';
    }
  });
  pix.append(button);
}

$('#message-text').addEventListener('input', event => { $('#message-count').textContent = event.target.value.length.toLocaleString('pt-BR'); });
$('#message-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (sendingMessage) return;
  [$('#message-name'), $('#message-text')].forEach(validateText);
  if (!event.target.reportValidity()) return;
  sendingMessage = true;
  $('#message-submit').disabled = true;
  $('#message-submit').textContent = 'Enviando seu carinho…';
  $('#message-error').textContent = '';
  const data = { id: messageId, name: $('#message-name').value.trim(), message: $('#message-text').value.trim(), displayConsent: $('#message-consent').checked };
  try {
    await post('/api/messages', data);
    $('#message-content').hidden = true;
    $('#message-success').hidden = false;
    messageDialog.setAttribute('aria-labelledby', 'message-success-heading');
    $('#message-success h2').id = 'message-success-heading';
    $('#message-success').focus();
    messageDialog.scrollTop = 0;
  } catch (error) {
    $('#message-error').textContent = error.message;
  } finally {
    sendingMessage = false;
    $('#message-submit').disabled = false;
    $('#message-submit').textContent = 'Enviar meu carinho';
  }
});
