import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateMaterials } from '../js/core/material-calculator.js';
import { calculateProfit } from '../js/core/profit-calculator.js';
import { breakEvenPrice, saleProceeds } from '../js/core/trading-post.js';
import { createGw2Api } from '../js/services/gw2-api.js';
import { moneyParts } from '../js/ui/money.js';

const article = (id, quantity = 1, flags = []) => ({ id, quantity, flags });
const input = (id, count, type = 'Item') => ({ id, count, type });
const recipe = (outputItemId, outputCount, ...ingredients) => ({
  kind: 'craft', recipe: { id: outputItemId + 1000, outputItemId, outputCount, ingredients },
});
const quote = (buys, sells) => ({
  buys: { unitPrice: buys, quantity: buys > 0 ? 1_000 : 0 },
  sells: { unitPrice: sells, quantity: sells > 0 ? 1_000 : 0 },
});

test('calcula por separado las comisiones mínimas y el redondeo de cada lote', () => {
  assert.deepEqual(saleProceeds(300n, 1), { gross: 300n, listing: 15n, exchange: 30n, net: 255n });
  assert.deepEqual(saleProceeds(2n, 1), { gross: 2n, listing: 1n, exchange: 1n, net: 0n });
  assert.equal(saleProceeds(29n, 1).listing, 1n);
  assert.equal(saleProceeds(30n, 1).listing, 2n);
  assert.equal(saleProceeds(25n, 1).exchange, 3n);
  assert.deepEqual(saleProceeds(2n, 251), { gross: 502n, listing: 26n, exchange: 51n, net: 425n });
});

test('encuentra el menor precio entero que cubre el coste con el mismo modelo de comisiones', () => {
  for (const quantity of [1, 5, 250, 251, 502]) {
    for (const cost of [0n, 1n, 25n, 100n, 204n, 9_500_000_000_000_001n]) {
      const price = breakEvenPrice(cost, quantity);
      assert.ok(saleProceeds(price, quantity).net >= cost);
      if (price > 1n) assert.ok(saleProceeds(price - 1n, quantity).net < cost);
    }
  }
  assert.equal(breakEvenPrice(204n, 1), 240n);
  assert.equal(breakEvenPrice(null, 1), null);
});

test('reparte el lote compartido al cobre, evita duplicar componentes y estima ambas estrategias', () => {
  const graph = new Map([
    [100, recipe(100, 1, input(300, 1))],
    [200, recipe(200, 1, input(300, 1))],
    [300, recipe(300, 5, input(400, 3))],
    [400, { kind: 'base' }],
  ]);
  const articles = [article(200), article(100)];
  const plan = calculateMaterials(articles, graph);
  const prices = new Map([[100, quote(80, 101)], [200, quote(100, 120)], [300, quote(2_000, 3_000)], [400, quote(6, 11)]]);
  const result = calculateProfit(plan, articles, prices);
  assert.deepEqual(result.materials, [{ type: 'Item', id: 400, quantity: 3, unitCost: 11n, cost: 33n }]);
  assert.equal(result.articles.get(100).cost, 17n);
  assert.equal(result.articles.get(200).cost, 16n);
  assert.deepEqual(result.summary, { cost: 33n, gross: 221n, fees: 33n, net: 188n, profit: 155n, roi: 46970n });
  const reversed = calculateProfit(calculateMaterials(articles.toReversed(), graph), articles.toReversed(), prices);
  assert.equal(reversed.articles.get(100).cost, 17n);
  assert.equal(reversed.articles.get(200).cost, 16n);
  const orders = calculateProfit(plan, articles, prices, { acquisition: 'order', sale: 'instant' });
  assert.deepEqual(orders.summary, { cost: 18n, gross: 180n, fees: 27n, net: 153n, profit: 135n, roi: 75000n });
});

test('comparte costes cuando un artículo se destina tanto a la venta como a otra receta', () => {
  const graph = new Map([
    [100, recipe(100, 5, input(300, 1), input(300, 1))],
    [200, recipe(200, 1, input(100, 2))],
    [300, { kind: 'base' }],
  ]);
  const articles = [article(100, 1), article(200)];
  const prices = new Map([[100, quote(21, 30)], [200, quote(50, 60)], [300, quote(1, 2)]]);
  const result = calculateProfit(calculateMaterials(articles, graph), articles, prices);
  assert.equal(result.articles.get(100).cost, 1n);
  assert.equal(result.articles.get(200).cost, 3n);
  assert.equal(result.articles.get(100).produced, 5);
  assert.equal(result.articles.get(100).surplus, 2);
  assert.equal(result.articles.get(100).gross, 30n);
  assert.equal(result.summary.cost, 4n);
});

test('preserva costes comprobados y marca cotizaciones nulas, requisitos especiales y artículos ligados', () => {
  const graph = new Map([
    [100, recipe(100, 1, input(300, 1), input(300, 1, 'Currency'))],
    [200, recipe(200, 1, input(300, 1))],
    [210, recipe(210, 1, input(500, 1))],
    [220, recipe(220, 1, input(300, 1))],
    [300, { kind: 'base' }],
    [500, { kind: 'unresolved', reason: 'lookup' }],
  ]);
  const articles = [article(100), article(200, 1, ['AccountBound']), article(210), article(220)];
  const prices = new Map([[100, quote(40, 60)], [200, quote(10, 20)], [210, quote(50, 60)], [220, quote(12, 0)], [300, quote(5, 7)]]);
  const result = calculateProfit(calculateMaterials(articles, graph), articles, prices);
  assert.equal(result.articles.get(100).cost, null);
  assert.equal(result.articles.get(100).knownCost, 7n);
  assert.equal(result.articles.get(100).net, 51n);
  assert.equal(result.articles.get(200).cost, 7n);
  assert.equal(result.articles.get(200).profit, null);
  assert.equal(result.articles.get(200).breakEven, null);
  assert.equal(result.articles.get(210).cost, null);
  assert.equal(result.articles.get(220).cost, 7n);
  assert.equal(result.articles.get(220).unitPrice, null);
  assert.equal(result.articles.get(220).breakEven, 9n);
  assert.equal(result.summary.cost, null);
  assert.equal(result.summary.profit, null);
});

test('expresa pérdidas y beneficio cero sin perder precisión monetaria', () => {
  const graph = new Map([[1, recipe(1, 1, input(2, 1))], [2, { kind: 'base' }]]);
  const articles = [article(1)];
  const plan = calculateMaterials(articles, graph);
  const losing = calculateProfit(plan, articles, new Map([[1, quote(9, 10)], [2, quote(10, 18)]]));
  assert.equal(losing.summary.profit, -10n);
  assert.equal(losing.summary.roi, -5556n);
  const even = calculateProfit(plan, articles, new Map([[1, quote(9, 10)], [2, quote(5, 8)]]));
  assert.equal(even.summary.profit, 0n);
  assert.equal(even.summary.roi, 0n);
});

test('desglosa los importes en monedas con signo y omite solo las denominaciones superiores vacías', () => {
  const loss = moneyParts(-123580n, true);
  assert.deepEqual(loss, {
    sign: '−',
    denominations: [
      { label: 'oro', file: 'gold-coin.png', quantity: 12n },
      { label: 'plata', file: 'silver-coin.png', quantity: 35n },
      { label: 'cobre', file: 'copper-coin.png', quantity: 80n },
    ],
  });
  assert.equal(moneyParts(100n, true).sign, '+');
  assert.deepEqual(moneyParts(100n).denominations.map(coin => coin.quantity), [1n, 0n]);
  assert.deepEqual(moneyParts(0n).denominations.map(coin => coin.quantity), [0n]);
  assert.equal(moneyParts(null), null);
});

test('agrupa y cachea cotizaciones con caducidad independiente y admite un lote parcial', async () => {
  const calls = [];
  let now = 0;
  const api = createGw2Api({ now: () => now, fetcher: async url => {
    calls.push([url.pathname, url.searchParams.get('ids')]);
    return Response.json([{ id: 11, buys: { unit_price: 0, quantity: 0 }, sells: { unit_price: 21, quantity: 2 } }],
      { status: 206 });
  } });
  const prices = await api.getPrices([11, 22, 11]);
  assert.deepEqual(prices, [{ id: 11, buys: { unitPrice: 0, quantity: 0 }, sells: { unitPrice: 21, quantity: 2 } }, null]);
  now = 179_999;
  await api.getPrices([11, 22]);
  assert.equal(calls.length, 1);
  now = 180_000;
  await api.getPrices([11, 22]);
  assert.deepEqual(calls, [['/v2/commerce/prices', '11,22'], ['/v2/commerce/prices', '11,22']]);
});

test('una actualización manual evita ambas cachés y conserva la fecha real por cotización', async () => {
  let now = 10;
  const calls = [];
  const api = createGw2Api({ now: () => now, fetcher: async (_, options) => {
    calls.push(options.cache);
    return Response.json([{ id: 11, buys: { unit_price: 3, quantity: 1 }, sells: { unit_price: now, quantity: 1 } }]);
  } });
  const first = await api.getPriceSnapshot([11]);
  now = 12;
  assert.deepEqual(await api.getPriceSnapshot([11]), first);
  const fresh = await api.getPriceSnapshot([11], { force: true });
  assert.equal(fresh[0].fetchedAt, 12);
  assert.equal(fresh[0].quote.sells.unitPrice, 12);
  assert.deepEqual(await api.getPriceSnapshot([11]), fresh);
  assert.deepEqual(calls, [undefined, 'no-store']);
});

test('un fallo al forzar precios deja la cotización anterior y su fecha en caché', async () => {
  let now = 10;
  let available = true;
  const api = createGw2Api({ now: () => now, fetcher: async () => available
    ? Response.json([{ id: 11, buys: { unit_price: 3, quantity: 1 }, sells: { unit_price: 4, quantity: 1 } }])
    : Response.json({}, { status: 403 }),
  });
  const first = await api.getPriceSnapshot([11]);
  now = 12;
  available = false;
  await assert.rejects(api.getPriceSnapshot([11], { force: true }), { code: 'http' });
  assert.deepEqual(await api.getPriceSnapshot([11]), first);
});
