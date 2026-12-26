import assert from 'node:assert/strict';
import test from 'node:test';
import { optimizeAcquisition, reachableItems } from '../js/core/acquisition-optimizer.js';
import { calculateProfit } from '../js/core/profit-calculator.js';
import { resolveRecipeGraph } from '../js/core/recipe-resolver.js';

const input = (id, count = 1) => ({ type: 'Item', id, count });
const craft = (id, count, ...ingredients) => ({
  kind: 'craft', recipe: { id: id + 1000, outputItemId: id, outputCount: count, ingredients },
});
const base = { kind: 'base' };
const article = (id, quantity = 1) => ({ id, quantity, flags: [] });
const quote = (buy, sell) => ({
  buys: { unitPrice: buy, quantity: buy ? 100 : 0 }, sells: { unitPrice: sell, quantity: sell ? 100 : 0 },
});
const acquired = plan => plan.materials.filter(material => material.acquisition).sort((a, b) => a.id - b.id);

test('compra o pide un artículo principal al precio de su modo, sin añadir sus ingredientes al plan', () => {
  const articles = [{ ...article(1, 2), method: 'instant' }, { ...article(2, 3), method: 'order' }];
  const graph = new Map([[1, craft(1, 1, input(100))]]);
  const prices = new Map([[1, quote(30, 50)], [2, quote(10, 20)]]);
  assert.deepEqual([...reachableItems(articles, graph)], [1, 2]);
  const { plan } = optimizeAcquisition(articles, graph, prices, 'auto');
  assert.deepEqual(plan.materials, []);
  assert.deepEqual(plan.manufacturing, []);
  assert.deepEqual(plan.unresolved, []);
  const result = calculateProfit(plan, articles, prices, { acquisition: 'instant', sale: 'listing' });
  assert.deepEqual(result.materials.map(({ id, cost, principal }) => [id, cost, principal]), [
    [1, 100n, true], [2, 30n, true],
  ]);
  assert.equal(result.articles.get(1).profit, -15n);
  assert.equal(result.articles.get(2).profit, 21n);
  assert.equal(result.summary.cost, 130n);
  assert.equal(result.summary.profit, 6n);
});

test('atribuye la compra directa y la demanda del mismo ID como ingrediente a artículos distintos', () => {
  const articles = [{ ...article(1, 2), method: 'instant' }, article(2)];
  const graph = new Map([
    [1, craft(1, 2, input(100))], [2, craft(2, 1, input(1, 2))], [100, base],
  ]);
  const prices = new Map([[1, quote(20, 50)], [2, quote(30, 60)], [100, quote(4, 5)]]);
  const { plan } = optimizeAcquisition(articles, graph, prices, 'auto');
  assert.equal(plan.manufacturing.find(step => step.id === 1).produced, 2);
  const result = calculateProfit(plan, articles, prices, { acquisition: 'auto', sale: 'listing' });
  assert.equal(result.articles.get(1).produced, null);
  assert.equal(result.articles.get(1).cost, 100n);
  assert.equal(result.articles.get(2).cost, 4n);
  assert.equal(result.summary.cost, 104n);
});

test('una orden principal sin cotización y un artículo ligado conservan costes desconocidos', () => {
  const articles = [
    { ...article(1), method: 'order' },
    { ...article(2), flags: ['AccountBound'], method: 'instant' },
  ];
  const prices = new Map([[1, quote(0, 50)], [2, quote(10, 20)]]);
  const { plan } = optimizeAcquisition(articles, new Map(), prices, 'auto');
  const result = calculateProfit(plan, articles, prices);
  assert.equal(result.articles.get(1).cost, null);
  assert.equal(result.articles.get(1).profit, null);
  assert.equal(result.articles.get(2).cost, null);
  assert.equal(result.articles.get(2).profit, null);
  assert.equal(result.summary.cost, null);
});

test('la resolución ignora una receta de compra directa hasta que el objeto se necesita como componente', async () => {
  const items = [
    { item: { id: 1 }, method: 'instant', recipes: [craft(1, 1, input(100)).recipe] },
    { item: { id: 2 }, method: 'craft', recipes: [craft(2, 1, input(1)).recipe] },
  ];
  const requests = [];
  const fetchOptions = async ids => {
    requests.push(ids);
    return new Map(ids.map(id => [id, { recipes: [], missingRecipes: false }]));
  };
  assert.equal((await resolveRecipeGraph(items.slice(0, 1), new Map(), fetchOptions)).size, 0);
  assert.deepEqual(requests, []);
  const graph = await resolveRecipeGraph(items, new Map(), fetchOptions);
  assert.deepEqual(requests, [[100]]);
  assert.equal(graph.get(1).kind, 'craft');
});

test('selecciona compra inmediata, orden y fabricación en un mismo plan y calcula el beneficio real estimado', () => {
  const articles = [article(1)];
  const graph = new Map([
    [1, craft(1, 1, input(10), input(20), input(30))],
    [10, craft(10, 1, input(100, 3))],
    [20, craft(20, 1, input(100, 4))],
    [30, craft(30, 3, input(100))],
    [100, base],
  ]);
  const prices = new Map([[1, quote(50, 100)], [10, quote(0, 9)], [20, quote(7, 12)],
    [30, quote(25, 30)], [100, quote(5, 6)]]);
  const { plan, exhaustive } = optimizeAcquisition(articles, graph, prices, 'auto');
  assert.equal(exhaustive, true);
  assert.deepEqual(acquired(plan), [
    { type: 'Item', id: 10, quantity: 1, acquisition: 'instant' },
    { type: 'Item', id: 20, quantity: 1, acquisition: 'order' },
  ]);
  assert.deepEqual(plan.manufacturing.map(step => [step.id, step.surplus]), [[1, 0], [30, 2]]);
  assert.deepEqual([...reachableItems(articles, graph)].sort((a, b) => a - b), [1, 10, 20, 30, 100]);
  const result = calculateProfit(plan, articles, prices, { acquisition: 'auto', sale: 'listing' });
  assert.equal(result.summary.cost, 21n);
  assert.equal(result.summary.profit, 64n);
  assert.equal(result.articles.get(1).cost, 21n);
  const immediate = optimizeAcquisition(articles, graph, prices, 'instant').plan;
  assert.ok(acquired(immediate).every(material => material.acquisition === 'instant'));
  const orders = optimizeAcquisition(articles, graph, prices, 'order').plan;
  assert.ok(acquired(orders).every(material => material.acquisition === 'order'));
  assert.ok(orders.manufacturing.some(step => step.id === 10));
});

test('compara compras coordinadas cuando comprar un solo componente no elimina el lote compartido', () => {
  const articles = [article(1), article(2)];
  const graph = new Map([
    [1, craft(1, 1, input(10))], [2, craft(2, 1, input(20))],
    [10, craft(10, 1, input(30))], [20, craft(20, 1, input(30))],
    [30, craft(30, 5, input(100))], [100, base],
  ]);
  const prices = new Map([[10, quote(9, 10)], [20, quote(9, 10)], [100, quote(20, 22)]]);
  const { plan } = optimizeAcquisition(articles, graph, prices, 'auto');
  assert.deepEqual(acquired(plan).map(material => material.id), [10, 20]);
  assert.ok(!plan.materials.some(material => material.id === 100));
  const result = calculateProfit(plan, articles, prices, { acquisition: 'auto', sale: 'listing' });
  assert.equal(result.summary.cost, 18n);
  assert.equal(result.articles.get(1).cost + result.articles.get(2).cost, result.summary.cost);
});

test('conserva la fabricación cuando un lote compartido reduce el coste de ambos artículos', () => {
  const articles = [article(1), article(2)];
  const graph = new Map([
    [1, craft(1, 1, input(10, 2))], [2, craft(2, 1, input(10, 2))],
    [10, craft(10, 5, input(100))], [100, base],
  ]);
  const prices = new Map([[10, quote(4, 6)], [100, quote(13, 20)]]);
  const { plan } = optimizeAcquisition(articles, graph, prices, 'auto');
  assert.deepEqual(acquired(plan), []);
  assert.equal(plan.manufacturing.find(step => step.id === 10).surplus, 1);
  const result = calculateProfit(plan, articles, prices, { acquisition: 'auto', sale: 'listing' });
  assert.equal(result.summary.cost, 13n);
  assert.equal(result.articles.get(1).cost, 7n);
  assert.equal(result.articles.get(2).cost, 6n);
});

test('compra para resolver un ciclo o datos incompletos, pero siempre fabrica los artículos pedidos', () => {
  const articles = [article(1), article(2)];
  const graph = new Map([
    [1, craft(1, 1, input(10), input(2))], [2, craft(2, 1, input(20))],
    [10, craft(10, 1, input(11))], [11, craft(11, 1, input(10))],
    [20, { kind: 'unresolved', reason: 'lookup' }],
  ]);
  const prices = new Map([[2, quote(1, 1)], [11, quote(3, 4)], [20, quote(4, 5)]]);
  const { plan } = optimizeAcquisition(articles, graph, prices, 'auto');
  assert.deepEqual(acquired(plan).map(material => [material.id, material.quantity]), [[11, 1], [20, 2]]);
  assert.deepEqual(plan.unresolved, []);
  assert.equal(plan.manufacturing.find(step => step.id === 2).produced, 2);
});

test('marca la búsqueda limitada en planes grandes y sigue comparando planes completos', () => {
  const articles = [article(1)];
  const components = Array.from({ length: 11 }, (_, index) => index + 10);
  const graph = new Map([[1, craft(1, 1, ...components.map(id => input(id)))], [100, base]]);
  const prices = new Map([[100, quote(3, 4)]]);
  for (const id of components) {
    graph.set(id, craft(id, 1, input(100, 2)));
    prices.set(id, quote(id === 10 ? 8 : 1, 10));
  }
  const { plan, exhaustive } = optimizeAcquisition(articles, graph, prices, 'auto');
  assert.equal(exhaustive, false);
  assert.equal(acquired(plan).length, 10);
  assert.ok(plan.manufacturing.some(step => step.id === 10));
});
