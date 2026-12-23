import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

test('cada presente mantém o Pix e abre a cobrança do C6 com o total correspondente', () => {
  const nodes = new Map();
  const node = () => ({
    children: [], listeners: {}, attributes: {}, value: '', textContent: '', hidden: false,
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; delete this[name]; },
    addEventListener(name, listener) { this.listeners[name] = listener; },
    showModal() { this.open = true; },
  });
  const query = selector => {
    if (!nodes.has(selector)) nodes.set(selector, node());
    return nodes.get(selector);
  };
  query('#gift-filter').value = 'all';
  const context = createContext({
    window: {}, URL,
    $: query,
    element: (tag, className, textContent = '') => ({ ...node(), tag, className, textContent }),
  });
  runInContext(readFileSync(new URL('../config.js', import.meta.url), 'utf8'), context);
  context.config = context.window.WEDDING_CONFIG;
  runInContext(readFileSync(new URL('../presentes.js', import.meta.url), 'utf8'), context);
  const expectedTotals = new Map([
    [50, 5000], [100, 10437], [150, 15706], [200, 20940], [250, 26176],
    [300, 31410], [500, 52351], [1000, 104700], [1500, 157052], [2000, 209404],
  ]);
  const cards = query('#gift-list').children;
  assert.equal(cards.length, 35);
  for (const card of cards) {
    const content = card.children[1];
    const button = content.children.at(-1);
    button.listeners.click();
    const priceText = query('#gift-payment-amount').textContent;
    const amount = Number(priceText.replace(/[^\d,]/g, '').replace(',', '.'));
    assert.ok(expectedTotals.has(amount));
    assert.equal(query('#gift-pix-bank-link').href, context.config.pixPaymentUrl);
    assert.ok(query('#gift-pix-bank-help').textContent.includes(priceText.replace(' no Pix', '')));
    query('#choose-card').listeners.click();
    const link = context.config.giftCardLinks[amount];
    assert.equal(link.totalCents, expectedTotals.get(amount));
    assert.equal(query('#gift-card-checkout').href, link.url);
    assert.equal(query('#gift-card-checkout').hidden, false);
    const total = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(link.totalCents / 100);
    assert.equal(query('#gift-payment-amount').textContent, `${total} no cartão`);
    query('#choose-pix').listeners.click();
    assert.equal(query('#gift-pix-panel').hidden, false);
    assert.equal(query('#gift-payment-amount').textContent, priceText);
  }
  assert.equal(query('#free-gift').href, context.config.pixPaymentUrl);
  assert.equal(query('#gift-pix-bank-link').href, context.config.pixPaymentUrl);
});
