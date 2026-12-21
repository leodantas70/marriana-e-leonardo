const messageDialog = $('#message-dialog');
let sendingMessage = false;
const messageId = crypto.randomUUID();

$$('[data-open-message]').forEach(button => button.addEventListener('click', () => openFormDialog(messageDialog)));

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
    await submitForm('message', data);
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
