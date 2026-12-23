const gifts = [
  { id: 'cafes', name: 'Dois cafés e uma boa conversa', value: 50, image: 'cafe' },
  { id: 'flor', name: 'Uma flor para a nossa casa', value: 50, image: 'flores' },
  { id: 'temperos', name: 'Temperinhos para cozinhar a dois', value: 50, image: 'temperos' },
  { id: 'canecas', name: 'Canecas para as nossas manhãs', value: 50, image: 'canecas' },
  { id: 'cafe-manha', name: 'Um café da manhã caprichado', value: 100, image: 'cafe-manha' },
  { id: 'vaso', name: 'Um vasinho cheio de vida', value: 100, image: 'vaso' },
  { id: 'utensilios', name: 'Utensílios para a cozinha', value: 100, image: 'utensilios' },
  { id: 'sobremesa', name: 'Uma sobremesa no domingo', value: 100, image: 'sobremesa' },
  { id: 'mesa', name: 'Uma mesa posta com carinho', value: 100, image: 'mesa' },
  { id: 'almofadas', name: 'Almofadas para ficar juntinho', value: 100, image: 'almofadas' },
  { id: 'jantar', name: 'Nosso primeiro jantar de casados', value: 150, image: 'jantar' },
  { id: 'lencois', name: 'Lençóis para bons sonhos', value: 150, image: 'lencois' },
  { id: 'cafe-especial', name: 'Um cantinho do café', value: 200, image: 'cafe-especial' },
  { id: 'decoracao', name: 'Um detalhe para decorar o lar', value: 200, image: 'decoracao' },
  { id: 'roupa-cama', name: 'Conforto para o nosso quarto', value: 200, image: 'roupa-cama' },
  { id: 'panelas', name: 'Panelas para novas receitas', value: 250, image: 'panelas' },
  { id: 'fim-semana', name: 'Um fim de semana a dois', value: 250, image: 'fim-semana' },
  { id: 'enxoval', name: 'Um carinho para o enxoval', value: 300, image: 'enxoval' },
  { id: 'casa', name: 'Mais aconchego para a nossa casa', value: 300, image: 'casa' },
  { id: 'cozinha', name: 'Um sonho para a cozinha', value: 300, image: 'cozinha' },
  { id: 'cafe-completo', name: 'Café da manhã sem pressa', value: 300, image: 'cafe-completo' },
  { id: 'quarto', name: 'Noites tranquilas, sonhos a dois', value: 500, image: 'quarto' },
  { id: 'cantinho', name: 'Nosso cantinho de descanso', value: 500, image: 'cantinho' },
  { id: 'receitas', name: 'Equipando a nossa cozinha', value: 500, image: 'receitas' },
  { id: 'viagem', name: 'Uma lembrança da lua de mel', value: 500, image: 'viagem' },
  { id: 'sala', name: 'Uma sala para receber quem amamos', value: 500, image: 'sala' },
  { id: 'lua-mel', name: 'Dias especiais na lua de mel', value: 500, image: 'lua-mel' },
  { id: 'lar', name: 'Um pedacinho do nosso novo lar', value: 1000, image: 'lar' },
  { id: 'casa-nova', name: 'Mais um sonho para a casa nova', value: 1000, image: 'casa-nova' },
  { id: 'grande-sonho', name: 'Um grande sonho para o nosso lar', value: 1000, image: 'grande-sonho' },
  { id: 'viagem-especial', name: 'Uma viagem para guardar no coração', value: 1000, image: 'viagem-especial' },
  { id: 'novos-momentos', name: 'Novos momentos na nossa casa', value: 1000, image: 'novos-momentos' },
  { id: 'construindo-lar', name: 'Construindo o nosso lar', value: 1500, image: 'construindo-lar' },
  { id: 'lua-mel-sonhos', name: 'Uma lua de mel dos sonhos', value: 1500, image: 'lua-mel-sonhos' },
  { id: 'novo-capitulo', name: 'Um presente para o nosso novo capítulo', value: 2000, image: 'novo-capitulo' },
];

const giftMoney = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const paymentDialog = $('#gift-payment');
const pixPanel = $('#gift-pix-panel');
const cardPanel = $('#gift-card-panel');
const pixCodeInput = $('#gift-pix-code');
const pixFeedback = $('#gift-pix-feedback');
let selectedGift;

function renderGifts() {
  const range = $('#gift-filter').value;
  const selected = gifts.filter(gift => {
    if (range === '100') return gift.value <= 100;
    if (range === '300') return gift.value >= 150 && gift.value <= 300;
    if (range === '500') return gift.value === 500;
    if (range === '2000') return gift.value >= 1000;
    return true;
  });
  const cards = selected.map(gift => {
    const card = element('article', 'gift-list-item');
    const image = element('img', 'gift-list-image');
    image.src = `assets/presentes/${gift.image}.jpg`;
    image.alt = '';
    image.loading = 'lazy';
    image.width = 800;
    image.height = 600;
    const content = element('div', 'gift-list-item-content');
    const button = element('button', 'button button-outline', 'Presentear');
    button.type = 'button';
    button.setAttribute('aria-label', `Presentear com ${gift.name}, ${giftMoney.format(gift.value)}`);
    button.addEventListener('click', () => openGift(gift));
    const cardTotal = config.giftCardLinks?.[gift.value]?.totalCents;
    content.append(element('h2', '', gift.name), element('p', 'gift-list-price', `Pix ${giftMoney.format(gift.value)}`));
    if (Number.isSafeInteger(cardTotal)) {
      content.append(element('p', 'gift-list-card-price', `Cartão ${giftMoney.format(cardTotal / 100)}`));
    }
    content.append(button);
    card.append(image, content);
    return card;
  });
  $('#gift-list').replaceChildren(...cards);
  $('#gift-count').textContent = `${selected.length} presentes para escolher com carinho`;
}

function chooseGiftMethod(method) {
  const isPix = method === 'pix';
  pixPanel.hidden = !isPix;
  cardPanel.hidden = isPix;
  $('#choose-pix').setAttribute('aria-pressed', String(isPix));
  $('#choose-card').setAttribute('aria-pressed', String(!isPix));
  const amountCents = isPix ? selectedGift.value * 100 : config.giftCardLinks?.[selectedGift.value]?.totalCents;
  $('#gift-payment-amount').textContent = Number.isSafeInteger(amountCents)
    ? `${giftMoney.format(amountCents / 100)} ${isPix ? 'no Pix' : 'no cartão'}` : '';
}

function setGiftCard() {
  const checkout = $('#gift-card-checkout');
  const help = $('#gift-card-help');
  const link = config.giftCardLinks?.[selectedGift.value];
  checkout.hidden = true;
  checkout.removeAttribute('href');
  help.textContent = 'O cartão estará disponível assim que os noivos adicionarem o link deste presente. Você já pode presentear por Pix.';
  if (!link?.url || !Number.isSafeInteger(link.totalCents) || link.totalCents < 1) return;
  try {
    const url = new URL(link.url);
    if (url.protocol !== 'https:' || url.username || url.password) return;
    if (link.expiresAt && (!Number.isFinite(Date.parse(link.expiresAt)) || Date.parse(link.expiresAt) <= Date.now())) {
      help.textContent = 'O link de cartão deste presente expirou. Você pode presentear por Pix ou entrar em contato com os noivos.';
      return;
    }
    checkout.href = url.href;
    checkout.hidden = false;
    help.textContent = `Total no cartão ${giftMoney.format(link.totalCents / 100)}, conforme o link do C6. Confira o valor, o recebedor e as condições antes de concluir.`;
  } catch {
    help.textContent = 'O link de cartão precisa ser atualizado pelos noivos. Você já pode presentear por Pix.';
  }
}

function setGiftPix() {
  pixCodeInput.value = '';
  pixFeedback.textContent = '';
  $('#gift-pix-qr').hidden = true;
  $('#copy-gift-pix').disabled = true;
  try {
    const code = createGiftPix(config.pixBaseCode, selectedGift.value * 100);
    const qr = qrcode(0, 'M');
    qr.addData(code);
    qr.make();
    pixCodeInput.value = code;
    $('#gift-pix-qr').src = qr.createDataURL(5, 20);
    $('#gift-pix-qr').hidden = false;
    $('#copy-gift-pix').disabled = false;
  } catch (error) {
    pixFeedback.textContent = 'Não foi possível gerar o Pix deste presente. Você pode usar o Pix de valor livre no C6.';
  }
}

function openGift(gift) {
  selectedGift = gift;
  $('#gift-payment-title').textContent = gift.name;
  chooseGiftMethod('pix');
  setGiftCard();
  setGiftPix();
  $('#gift-receiver').textContent = `Ao pagar, confira o recebedor ${config.pixHolder} no seu banco.`;
  paymentDialog.showModal();
  paymentDialog.scrollTop = 0;
}

$('#gift-filter').addEventListener('change', renderGifts);
$('#choose-pix').addEventListener('click', () => chooseGiftMethod('pix'));
$('#choose-card').addEventListener('click', () => chooseGiftMethod('card'));
$('#copy-gift-pix').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(pixCodeInput.value);
    pixFeedback.textContent = 'Código copiado! Cole em Pix Copia e Cola no aplicativo do seu banco.';
  } catch {
    pixCodeInput.focus();
    pixCodeInput.select();
    pixFeedback.textContent = 'Selecione e copie o código acima para pagar no aplicativo do seu banco.';
  }
});
$('#free-gift').href = config.pixPaymentUrl;
$('#gift-pix-bank-link').href = config.pixPaymentUrl;
renderGifts();
