const messageDialog = $('#message-dialog');
const messageForm = $('#message-form');
const messageContent = $('#message-content');
const messageSuccess = $('#message-success');
const messageName = $('#message-name');
const messageText = $('#message-text');
const messageSubmit = $('#message-submit');
const messageError = $('#message-error');
const retryMessages = $('#retry-messages');
const carouselStatus = $('#carousel-status');
const carouselCard = $('#carousel-card');
const carouselControls = $('#carousel-controls');
let messageId = crypto.randomUUID();
let sendingMessage = false;
let publicMessages = [];
let currentMessage = 0;
let messageLoad = 0;

function showMessage(index) {
  currentMessage = (index + publicMessages.length) % publicMessages.length;
  const { name, message } = publicMessages[currentMessage];
  $('#carousel-message').textContent = message;
  $('#carousel-author').textContent = name;
  $('#carousel-position').textContent = (currentMessage + 1) + ' de ' + publicMessages.length;
}

async function loadMessages() {
  if (!googleApiUrl && window.WEDDING_DEPLOYMENT?.static) return;
  const load = ++messageLoad;
  const url = new URL(googleApiUrl || '/api/recados', location.href);
  if (googleApiUrl) url.searchParams.set('action', 'messages');
  if (carouselCard.hidden) {
    carouselStatus.textContent = 'Carregando recados…';
    carouselStatus.hidden = false;
  }
  retryMessages.hidden = true;
  try {
    const data = await requestApi(url);
    if (load !== messageLoad) return;
    publicMessages = data.messages;
    carouselCard.hidden = !publicMessages.length;
    carouselControls.hidden = publicMessages.length < 2;
    carouselStatus.hidden = publicMessages.length > 0;
    carouselStatus.textContent = 'Os recados autorizados para o site aparecerão aqui.';
    if (publicMessages.length) showMessage(0);
  } catch (error) {
    if (load !== messageLoad) return;
    carouselStatus.hidden = false;
    carouselStatus.textContent = error.message;
    retryMessages.hidden = false;
  }
}

$('#previous-message').addEventListener('click', () => showMessage(currentMessage - 1));
$('#next-message').addEventListener('click', () => showMessage(currentMessage + 1));
retryMessages.addEventListener('click', loadMessages);

$('[data-open-message]').addEventListener('click', () => {
  if (!messageSuccess.hidden) {
    messageContent.hidden = false;
    messageSuccess.hidden = true;
    messageDialog.setAttribute('aria-labelledby', 'message-title');
  }
  openFormDialog(messageDialog);
});

messageText.addEventListener('input', () => {
  $('#message-count').textContent = messageText.value.length.toLocaleString('pt-BR');
});

messageForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (sendingMessage) return;
  [messageName, messageText].forEach(validateText);
  if (!messageForm.reportValidity()) return;

  const data = {
    id: messageId,
    name: messageName.value.trim(),
    message: messageText.value.trim(),
    displayConsent: $('#message-consent').checked,
    siteConsent: $('#site-consent').checked,
  };
  sendingMessage = true;
  messageSubmit.disabled = true;
  messageSubmit.textContent = 'Enviando…';
  messageError.textContent = '';
  try {
    await submitForm('message', data);
    messageId = crypto.randomUUID();
    messageForm.reset();
    $('#message-count').textContent = '0';
    messageContent.hidden = true;
    messageSuccess.hidden = false;
    messageDialog.setAttribute('aria-labelledby', 'message-success-heading');
    if (messageDialog.open) {
      messageSuccess.focus();
      messageDialog.scrollTop = 0;
    }
    if (data.siteConsent) loadMessages();
  } catch (error) {
    messageError.textContent = error.message;
  } finally {
    sendingMessage = false;
    messageSubmit.disabled = false;
    messageSubmit.textContent = 'Enviar recado';
  }
});

loadMessages();
