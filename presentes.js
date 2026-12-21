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
