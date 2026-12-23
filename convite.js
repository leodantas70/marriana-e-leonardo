const rsvpDialog = $('#rsvp-dialog');
const messageDialog = $('#message-dialog');
let step = 0;
let sendingRsvp = false;
let sendingMessage = false;
const rsvpId = crypto.randomUUID();
const messageId = crypto.randomUUID();
const adultDrafts = [];
const childDrafts = [];

function weddingCalendarLink(googleUrl, calendarUrl, device) {
  const ios = /iPhone|iPad|iPod/i.test(device.userAgent)
    || (device.platform === 'MacIntel' && device.maxTouchPoints > 1);
  if (ios) {
    return calendarUrl.replace(/^https?:/, 'webcal:');
  }
  if (/Android/i.test(device.userAgent)) {
    const event = new URL(googleUrl).searchParams;
    // Compatible calendar apps can handle this intent; Chrome otherwise opens the fallback.
    return 'intent://com.android.calendar/events#Intent;scheme=content;'
      + 'action=android.intent.action.INSERT;type=vnd.android.cursor.dir/event;'
      + `S.title=${encodeURIComponent(event.get('text'))};`
      + `S.eventLocation=${encodeURIComponent(event.get('location'))};`
      + `S.description=${encodeURIComponent(event.get('details'))};`
      + `l.beginTime=${Date.UTC(2027, 4, 29, 15)};`
      + `S.browser_fallback_url=${encodeURIComponent(googleUrl)};end`;
  }
  return googleUrl;
}

const calendarLink = $('#save-calendar');
const googleCalendarUrl = calendarLink.href;
calendarLink.href = weddingCalendarLink(googleCalendarUrl, new URL('casamento.ics', location.href).href, navigator);
if (calendarLink.href !== googleCalendarUrl) {
  calendarLink.removeAttribute('target');
  const fallback = element('a', 'text-link', 'Usar Google Agenda');
  fallback.href = googleCalendarUrl;
  fallback.target = '_blank';
  fallback.rel = 'noopener noreferrer';
  calendarLink.after(element('br'), fallback);
}

const invitationEntry = $('#invitation-entry');
const envelopeCover = $('.envelope-cover', invitationEntry);

if (location.hash === '#presentes') location.replace('presentes.html');
else if (location.hash) invitationEntry.open = true;

function finishAnimations(element) {
  return Promise.allSettled(element.getAnimations().map(animation => animation.finished));
}

envelopeCover.addEventListener('click', async event => {
  event.preventDefault();
  if (invitationEntry.classList.contains('is-opening')) return;
  const canAnimate = typeof envelopeCover.getAnimations === 'function';

  if (canAnimate) {
    invitationEntry.classList.add('is-opening');
    await finishAnimations($('.envelope-paper', envelopeCover));
    invitationEntry.classList.add('is-revealing');
  }
  invitationEntry.open = true;
  if (canAnimate) {
    await finishAnimations(envelopeCover);
    invitationEntry.classList.remove('is-opening', 'is-revealing');
  }
  $('#couple-names').focus({ preventScroll: true });
});

function openRsvp() {
  openFormDialog(rsvpDialog);
}
$$('[data-open-rsvp]').forEach(button => button.addEventListener('click', openRsvp));
if (location.hash === '#confirmar-presenca') openRsvp();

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
  input.maxLength = type === 'tel' ? 15 : 120;
  input.dataset.field = name.split('-')[0];
  if (autocomplete) input.autocomplete = autocomplete;
  if (type === 'tel') {
    input.inputMode = 'numeric';
    input.placeholder = '(38) 99999-9999';
    input.pattern = '\\([1-9]{2}\\) 9[0-9]{4}-[0-9]{4}';
    input.value = formatMobilePhone(value);
    input.addEventListener('paste', event => {
      event.preventDefault();
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? start;
      const pasted = event.clipboardData.getData('text');
      input.value = input.value.slice(0, start) + pasted + input.value.slice(end);
      input.setSelectionRange(start + pasted.length, start + pasted.length);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    input.addEventListener('beforeinput', event => {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      if (start !== end) return;
      if (event.inputType === 'deleteContentBackward' && start > 0 && /\D/.test(input.value[start - 1])) {
        let previous = start - 1;
        while (previous > 0 && /\D/.test(input.value[previous])) previous--;
        input.setSelectionRange(previous, start);
      } else if (event.inputType === 'deleteContentForward' && /\D/.test(input.value[start] || '')) {
        let next = start;
        while (next < input.value.length && /\D/.test(input.value[next])) next++;
        input.setSelectionRange(start, Math.min(input.value.length, next + 1));
      }
    });
  }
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
    fieldset.append(element('legend', '', `Adulto ${i + 1}${i === 0 ? ' · responsável' : ''}`));
    fieldset.append(field('Nome completo', `name-${i}`, 'text', draft.name, `section-adult${i} name`));
    if (i === 0) {
      fieldset.append(field('Celular com DDD', `phone-${i}`, 'tel', draft.phone, `section-adult${i} tel-national`));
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
      ? { name: adult.name.trim(), phone: adult.phone.trim() }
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
  data.adults.forEach((adult, index) => {
    const card = element('div', 'review-card');
    card.append(element('strong', '', adult.name));
    if (index === 0) card.append(element('p', '', 'Responsável pela confirmação'));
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
      await submitForm('rsvp', data);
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
