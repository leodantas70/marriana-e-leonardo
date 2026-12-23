const gifts = [
  { id: 'cafes', name: 'Dois cafés e uma boa conversa', value: 50, image: 'cafe' },
  { id: 'flor', name: 'Uma flor para a nossa casa', value: 50, image: 'flores' },
  { id: 'temperos', name: 'Temperinhos para cozinhar a dois', value: 50, image: 'cozinha' },
  { id: 'canecas', name: 'Canecas para as nossas manhãs', value: 50, image: 'cafe' },
  { id: 'cafe-manha', name: 'Um café da manhã caprichado', value: 80, image: 'cafe' },
  { id: 'vaso', name: 'Um vasinho cheio de vida', value: 80, image: 'flores' },
  { id: 'utensilios', name: 'Utensílios para a cozinha', value: 80, image: 'cozinha' },
  { id: 'sobremesa', name: 'Uma sobremesa no domingo', value: 100, image: 'cafe' },
  { id: 'mesa', name: 'Uma mesa posta com carinho', value: 100, image: 'cozinha' },
  { id: 'almofadas', name: 'Almofadas para ficar juntinho', value: 100, image: 'sala' },
  { id: 'jantar', name: 'Nosso primeiro jantar de casados', value: 150, image: 'cozinha' },
  { id: 'lencois', name: 'Lençóis para bons sonhos', value: 150, image: 'quarto' },
  { id: 'cafe-especial', name: 'Um cantinho do café', value: 180, image: 'cafe' },
  { id: 'decoracao', name: 'Um detalhe para decorar o lar', value: 200, image: 'flores' },
  { id: 'roupa-cama', name: 'Conforto para o nosso quarto', value: 200, image: 'quarto' },
  { id: 'panelas', name: 'Panelas para novas receitas', value: 250, image: 'cozinha' },
  { id: 'fim-semana', name: 'Um fim de semana a dois', value: 250, image: 'quarto' },
  { id: 'enxoval', name: 'Um carinho para o enxoval', value: 300, image: 'quarto' },
  { id: 'casa', name: 'Mais aconchego para a nossa casa', value: 300, image: 'sala' },
  { id: 'cozinha', name: 'Um sonho para a cozinha', value: 350, image: 'cozinha' },
  { id: 'cafe-completo', name: 'Café da manhã sem pressa', value: 350, image: 'cafe' },
  { id: 'quarto', name: 'Noites tranquilas, sonhos a dois', value: 400, image: 'quarto' },
  { id: 'cantinho', name: 'Nosso cantinho de descanso', value: 400, image: 'sala' },
  { id: 'receitas', name: 'Equipando a nossa cozinha', value: 500, image: 'cozinha' },
  { id: 'viagem', name: 'Uma lembrança da lua de mel', value: 500, image: 'quarto' },
  { id: 'sala', name: 'Uma sala para receber quem amamos', value: 600, image: 'sala' },
  { id: 'lua-mel', name: 'Dias especiais na lua de mel', value: 700, image: 'quarto' },
  { id: 'lar', name: 'Um pedacinho do nosso novo lar', value: 800, image: 'sala' },
  { id: 'casa-nova', name: 'Mais um sonho para a casa nova', value: 900, image: 'cozinha' },
  { id: 'grande-sonho', name: 'Um grande sonho para o nosso lar', value: 1000, image: 'sala' },
  { id: 'viagem-especial', name: 'Uma viagem para guardar no coração', value: 1000, image: 'quarto' },
  { id: 'novos-momentos', name: 'Novos momentos na nossa casa', value: 1200, image: 'cozinha' },
  { id: 'construindo-lar', name: 'Construindo o nosso lar', value: 1500, image: 'sala' },
  { id: 'lua-mel-sonhos', name: 'Uma lua de mel dos sonhos', value: 1800, image: 'quarto' },
  { id: 'novo-capitulo', name: 'Um presente para o nosso novo capítulo', value: 2000, image: 'sala' },
];

const giftMoney = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const paymentDialog = $('#gift-payment');
const pixPanel = $('#gift-pix-panel');
const cardPanel = $('#gift-card-panel');
const pixCodeInput = $('#gift-pix-code');
const paymentFeedback = $('#gift-payment-feedback');
const valueForm = $('#gift-value-form');
let selectedGift;

function renderGifts() {
  const range = $('#gift-filter').value;
  const selected = gifts.filter(gift => {
    if (range === '100') return gift.value <= 100;
    if (range === '300') return gift.value >= 150 && gift.value <= 300;
    if (range === '700') return gift.value >= 350 && gift.value <= 700;
    if (range === '2000') return gift.value >= 800;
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
    content.append(element('h2', '', gift.name), element('p', 'gift-list-price', giftMoney.format(gift.value)), button);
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
  paymentFeedback.textContent = '';
}

function setGiftPix(amountCents) {
  const code = createPixCode({
    key: config.pixKey,
    holder: config.pixHolder,
    city: config.pixCity,
    amountCents,
    reference: selectedGift.id.replace(/[^a-z0-9]/gi, '').slice(0, 25),
  });
  pixCodeInput.value = code;
  const qr = qrcode(0, 'M');
  qr.addData(code);
  qr.make();
  const image = $('#gift-pix-qr');
  image.src = qr.createDataURL(5, 20);
  image.hidden = false;
  $('#gift-payment-amount').textContent = giftMoney.format(amountCents / 100);
  $('#gift-receiver').textContent = `Ao pagar, confira o recebedor ${config.pixHolder} no seu banco.`;
}

function setGiftCard() {
  const checkout = $('#gift-card-checkout');
  const help = $('#gift-card-help');
  const link = config.giftCardLinks?.[selectedGift.id];
  checkout.hidden = true;
  checkout.removeAttribute('href');
  help.textContent = 'O cartão estará disponível assim que os noivos adicionarem o link deste presente. Você já pode presentear por Pix.';
  if (!link?.url) return;
  try {
    const url = new URL(link.url);
    if (url.protocol !== 'https:' || url.username || url.password) return;
    const expiration = Date.parse(link.expiresAt);
    if (!Number.isFinite(expiration) || expiration <= Date.now()) {
      help.textContent = 'O link de cartão deste presente expirou. Você pode presentear por Pix ou entrar em contato com os noivos.';
      return;
    }
    checkout.href = url.href;
    checkout.hidden = false;
    help.textContent = `Você será direcionado ao C6 para pagar ${giftMoney.format(selectedGift.value)}. Confira o valor, o recebedor e as condições antes de concluir.`;
  } catch {
    help.textContent = 'O link de cartão precisa ser atualizado pelos noivos. Você já pode presentear por Pix.';
  }
}

function openGift(gift) {
  selectedGift = gift;
  $('#gift-payment-title').textContent = gift.name;
  $('#gift-methods').hidden = gift.id === 'pixlivre';
  valueForm.hidden = gift.id !== 'pixlivre';
  chooseGiftMethod('pix');
  setGiftCard();
  try {
    setGiftPix(Math.round(gift.value * 100));
    $('#copy-gift-pix').disabled = false;
  } catch (error) {
    pixCodeInput.value = '';
    $('#gift-pix-qr').hidden = true;
    $('#copy-gift-pix').disabled = true;
    paymentFeedback.textContent = error.message;
  }
  paymentDialog.showModal();
  paymentDialog.scrollTop = 0;
}

$('#free-gift').addEventListener('click', () => {
  $('#gift-value').value = '50';
  openGift({ id: 'pixlivre', name: 'Um Pix de presente', value: 50 });
});
$('#gift-filter').addEventListener('change', renderGifts);
$('#choose-pix').addEventListener('click', () => chooseGiftMethod('pix'));
$('#choose-card').addEventListener('click', () => chooseGiftMethod('card'));
valueForm.addEventListener('submit', event => {
  event.preventDefault();
  try {
    setGiftPix(Math.round($('#gift-value').valueAsNumber * 100));
    $('#copy-gift-pix').disabled = false;
    paymentFeedback.textContent = 'Pix atualizado com o valor do seu presente.';
  } catch (error) {
    paymentFeedback.textContent = error.message;
  }
});
$('#gift-value').addEventListener('input', () => {
  $('#gift-pix-qr').hidden = true;
  pixCodeInput.value = '';
  $('#copy-gift-pix').disabled = true;
  $('#gift-payment-amount').textContent = '';
  paymentFeedback.textContent = 'Gere o Pix com o novo valor antes de pagar.';
});
$('#copy-gift-pix').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(pixCodeInput.value);
    paymentFeedback.textContent = 'Código copiado! Cole em Pix Copia e Cola no aplicativo do seu banco.';
  } catch {
    pixCodeInput.focus();
    pixCodeInput.select();
    paymentFeedback.textContent = 'Selecione e copie o código acima para usar no aplicativo do seu banco.';
  }
});

renderGifts();
