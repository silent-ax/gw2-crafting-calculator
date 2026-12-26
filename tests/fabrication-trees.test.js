import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFabricationTrees, consolidateAcquiredMaterials } from '../js/core/fabrication-trees.js';
import { calculateProfit } from '../js/core/profit-calculator.js';
import { createStorage } from '../js/services/storage.js';

const ingredient = (id, count) => ({ type: 'Item', id, count });
const craft = (id, count, ...ingredients) => ({
  kind: 'craft', recipe: { id, outputItemId: id, outputCount: count, ingredients },
});
const quote = (buys, sells) => ({
  buys: { unitPrice: buys, quantity: buys ? 100 : 0 },
  sells: { unitPrice: sells, quantity: sells ? 100 : 0 },
});
const choice = (path, id, method) => [path, { path, id, method }];
const article = (id, choices) => ({ id, quantity: 1, flags: [], branches: new Map(choices) });
const graph = new Map([
  [1, craft(1, 1, ingredient(10, 2))], [2, craft(2, 1, ingredient(10, 3))],
  [3, craft(3, 1, ingredient(10, 4))], [10, craft(10, 5, ingredient(20, 2))],
  [20, { kind: 'base' }],
]);
const prices = new Map([[1, quote(40, 50)], [2, quote(60, 70)], [3, quote(80, 90)],
  [10, quote(5, 10)], [20, quote(2, 3)]]);
const options = { acquisition: 'auto', sale: 'listing' };
function calculate(articles, ownGraph = graph, ownPrices = prices) {
  return calculateFabricationTrees(articles, ownGraph, ownPrices, 'auto', new Map(), () => undefined);
}

test('consolida por método y mantiene el coste de las compras y órdenes en su propio artículo', () => {
  const articles = [
    article(1, [choice('root/1:0:10', 10, 'instant')]),
    article(2, [choice('root/2:0:10', 10, 'instant')]),
    article(3, [choice('root/3:0:10', 10, 'order')]),
  ];
  const { plan, trees } = calculate(articles);
  const result = calculateProfit(plan, articles, prices, options);
  const materials = consolidateAcquiredMaterials(result.materials.map(row => ({ ...row, action: row.acquisition })));
  assert.deepEqual(materials.map(row => [row.id, row.action, row.quantity, row.cost]), [
    [10, 'instant', 5, 50n], [10, 'order', 4, 20n],
  ]);
  assert.deepEqual([...result.articles.values()].map(row => row.cost), [20n, 30n, 20n]);
  assert.equal(result.summary.cost, 70n);
  assert.equal(trees.get(3).children[0].method, 'order');
});

test('comparte lotes con decisiones iguales y separa los lotes al personalizar un ingrediente', () => {
  const first = article(1, [choice('root/1:0:10', 10, 'craft')]);
  const second = article(2, [choice('root/2:0:10', 10, 'craft')]);
  let result = calculate([first, second]);
  assert.equal(result.plan.manufacturing.filter(row => row.id === 10).length, 1);
  assert.equal(result.trees.get(1).children[0].children[0].quantity, 2);
  assert.equal(result.trees.get(2).children[0].children[0].quantity, 0);
  assert.equal(calculateProfit(result.plan, [first, second], prices, options).summary.cost, 4n);

  const path = 'root/2:0:10/10:0:20';
  second.branches.set(path, { path, id: 20, method: 'instant' });
  result = calculate([first, second]);
  assert.equal(result.plan.manufacturing.filter(row => row.id === 10).length, 2);
  const economics = calculateProfit(result.plan, [first, second], prices, options);
  assert.deepEqual([...economics.articles.values()].map(row => row.cost), [4n, 6n]);
  assert.equal(economics.summary.cost, 10n);
  assert.equal(result.trees.get(1).children[0].children[0].method, 'order');
  assert.equal(result.trees.get(2).children[0].children[0].method, 'instant');
});

test('solo ofrece cotizaciones disponibles y conserva una elección sin precio como N/D', () => {
  const item = article(1, [choice('root/1:0:10', 10, 'craft'), choice('root/1:0:10/10:0:20', 20, 'order')]);
  const quotes = new Map(prices);
  quotes.set(20, quote(0, 3));
  const { plan, trees } = calculate([item], graph, quotes);
  const material = trees.get(1).children[0].children[0];
  assert.deepEqual(material.methods, ['instant']);
  assert.equal(material.method, 'order');
  assert.equal(calculateProfit(plan, [item], quotes, options).summary.cost, null);
});

test('las elecciones del mismo componente se guardan por ruta y por artículo', () => {
  let raw = null;
  const storage = createStorage(() => ({ getItem: () => raw, setItem: (_, value) => { raw = value; } }));
  const first = choice('root/1:0:10', 10, 'craft')[1];
  const second = choice('root/2:0:10', 10, 'instant')[1];
  storage.save({ articles: [{ id: 1, quantity: 1, branches: [first] }, { id: 2, quantity: 1, branches: [second] }] });
  assert.deepEqual(storage.load().state.articles.map(({ branches }) => branches), [[first], [second]]);
});
