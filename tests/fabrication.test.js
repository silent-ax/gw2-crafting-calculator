import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateMaterials } from '../js/core/material-calculator.js';
import { resolveRecipeGraph } from '../js/core/recipe-resolver.js';
import { createGw2Api } from '../js/services/gw2-api.js';

const ingredient = (id, count, type = 'Item') => ({ id, count, type });
const recipe = (id, outputItemId, outputCount, ...ingredients) => ({ id, outputItemId, outputCount, ingredients });
const item = (id, quantity) => ({ id, quantity });
const craft = recipe => ({ kind: 'craft', recipe });
const base = { kind: 'base' };

test('consolida diamantes de dependencias, redondea por lote y reutiliza la producción entre artículos', () => {
  const graph = new Map([
    [100, craft(recipe(1, 100, 1, ingredient(300, 2), ingredient(410, 1)))],
    [200, craft(recipe(2, 200, 1, ingredient(300, 2), ingredient(400, 3)))],
    [300, craft(recipe(3, 300, 5, ingredient(410, 2)))],
    [410, craft(recipe(4, 410, 2, ingredient(400, 4)))],
    [400, base],
  ]);
  const result = calculateMaterials([item(100, 1), item(200, 1)], graph);
  assert.deepEqual(result.materials, [{ type: 'Item', id: 400, quantity: 11 }]);
  assert.deepEqual(result.unresolved, []);
  const component = result.manufacturing.find(step => step.id === 300);
  assert.deepEqual([component.quantity, component.batches, component.produced, component.surplus], [4, 1, 5, 1]);
  assert.deepEqual(calculateMaterials([item(200, 1), item(100, 1)], graph).materials, result.materials);
});

test('una salida solicitada para entregar y usada como componente comparte la misma producción', () => {
  const graph = new Map([
    [100, craft(recipe(1, 100, 5, ingredient(300, 1)))],
    [200, craft(recipe(2, 200, 1, ingredient(100, 2), ingredient(300, 2, 'Currency')))],
    [300, base],
  ]);
  const result = calculateMaterials([item(100, 2), item(200, 1), item(999, 0)], graph);
  const step = result.manufacturing.find(step => step.id === 100);
  assert.deepEqual([step.requested, step.quantity, step.produced, step.surplus], [2, 4, 5, 1]);
  assert.deepEqual(result.materials, [
    { type: 'Currency', id: 300, quantity: 2 },
    { type: 'Item', id: 300, quantity: 1 },
  ]);
  assert.deepEqual(result.unresolved, []);
});

test('detiene un ciclo y conserva los requisitos de ramas independientes', () => {
  const graph = new Map([
    [100, craft(recipe(1, 100, 1, ingredient(200, 2), ingredient(300, 4), ingredient(400, 2)))],
    [200, craft(recipe(2, 200, 1, ingredient(250, 2)))],
    [250, craft(recipe(3, 250, 1, ingredient(200, 1)))],
    [300, base],
    [400, { kind: 'unresolved', reason: 'lookup' }],
  ]);
  const result = calculateMaterials([item(100, 1)], graph);
  assert.deepEqual(result.materials, [{ type: 'Item', id: 300, quantity: 4 }]);
  assert.deepEqual(result.unresolved, [
    { id: 400, quantity: 2, reason: 'lookup' },
    { id: 200, quantity: 2, reason: 'cycle', path: [200, 250, 200] },
  ]);
});

test('marca datos ausentes y rechaza cantidades inválidas o fuera del rango seguro', () => {
  const graph = new Map([
    [100, craft(recipe(1, 100, 1, ingredient(300, 1)))],
    [200, craft(recipe(2, 200, 1))],
  ]);
  assert.deepEqual(calculateMaterials([item(100, 1), item(200, 1)], graph).unresolved, [
    { id: 200, quantity: 1, reason: 'missing-recipe' },
    { id: 300, quantity: 1, reason: 'missing-recipe' },
  ]);
  assert.throws(() => calculateMaterials([item(100, -1)], graph), RangeError);
  assert.throws(() => calculateMaterials([item(100, 1.5)], graph), RangeError);
  assert.throws(() => calculateMaterials([item(100, 10001)], graph), RangeError);
  graph.set(100, craft(recipe(1, 100, 1, ingredient(300, Number.MAX_SAFE_INTEGER))));
  assert.throws(() => calculateMaterials([item(100, 2)], graph), RangeError);
});

test('elige subrecetas de forma determinista y solo consulta los ingredientes de la alternativa elegida', async () => {
  const root = { item: { id: 100 }, recipes: [recipe(1, 100, 1, ingredient(200, 2))], selectedRecipeId: 1 };
  const first = recipe(20, 200, 1, ingredient(300, 5));
  const second = recipe(21, 200, 2, ingredient(400, 3));
  const requests = [];
  const search = async ids => {
    requests.push(ids);
    return new Map(ids.map(id => [id, { recipes: id === 200 ? [second, first] : [], missingRecipes: false }]));
  };
  let graph = await resolveRecipeGraph([root], new Map(), search);
  assert.equal(graph.get(200).recipe.id, 20);
  assert.deepEqual(requests.splice(0), [[200], [300]]);
  graph = await resolveRecipeGraph([root], new Map([[200, 21]]), search);
  assert.deepEqual(requests.splice(0), [[200], [400]]);
  assert.deepEqual(calculateMaterials([item(100, 1)], graph).materials, [{ type: 'Item', id: 400, quantity: 3 }]);
  graph = await resolveRecipeGraph([root], new Map([[200, 99]]), search);
  assert.equal(graph.get(200).reason, 'missing-recipe');
});

test('agrupa las recetas de una capa y diferencia búsquedas vacías, fallidas y datos parciales', async () => {
  const requests = [];
  const api = createGw2Api({ fetcher: async url => {
    if (url.pathname.endsWith('/search')) {
      const id = Number(url.searchParams.get('output'));
      if (id === 500) return Response.json({}, { status: 403 });
      return Response.json(({ 200: [20], 300: [30], 400: [], 600: [60] })[id]);
    }
    requests.push(url.searchParams.get('ids'));
    return Response.json([20, 30].map(id => ({
      id, output_item_id: id * 10, output_item_count: 1, flags: [],
      disciplines: ['Tailor'], min_rating: 400, ingredients: [{ type: 'Currency', id: 7, count: 6 }],
    })), { status: 206 });
  } });
  const root = { item: { id: 100 }, recipes: [recipe(1, 100, 1,
    ...[200, 300, 400, 500, 600].map(id => ingredient(id, 1)))] };
  const graph = await resolveRecipeGraph([root], new Map(), api.getRecipeOptionsFor);
  assert.deepEqual(requests, ['20,30,60']);
  const plan = calculateMaterials([item(100, 1)], graph);
  assert.ok(plan.materials.some(entry => entry.type === 'Currency' && entry.quantity === 12));
  assert.equal(graph.get(400).kind, 'base');
  assert.equal(graph.get(500).reason, 'lookup');
  assert.equal(graph.get(600).reason, 'missing-recipe');
});

test('reintenta una receta ausente sin volver a descargar las recetas válidas', async () => {
  const batches = [];
  const api = createGw2Api({ fetcher: async url => {
    if (url.pathname.endsWith('/search')) return Response.json([20, 21]);
    const ids = url.searchParams.get('ids');
    batches.push(ids);
    const id = batches.length === 1 ? 20 : 21;
    return Response.json([{
      id, output_item_id: 200, output_item_count: 1, flags: [], disciplines: [], min_rating: 0,
      ingredients: [{ type: 'Item', id: 300, count: 1 }],
    }], { status: batches.length === 1 ? 206 : 200 });
  } });
  assert.equal((await api.getRecipeOptionsFor([200])).get(200).missingRecipes, true);
  const result = (await api.getRecipeOptionsFor([200], { retryMissing: true })).get(200);
  assert.equal(result.missingRecipes, false);
  assert.deepEqual(result.recipes.map(recipe => recipe.id), [20, 21]);
  assert.deepEqual(batches, ['20,21', '21']);
});
