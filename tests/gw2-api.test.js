import assert from 'node:assert/strict';
import test from 'node:test';
import { createGw2Api, parseItemId } from '../js/services/gw2-api.js';

const item = id => ({ id, name: `Item ${id}`, flags: [] });
const recipe = {
  id: 13598,
  output_item_id: 96315,
  output_item_count: 2,
  min_rating: 400,
  disciplines: ['Tailor'],
  flags: ['LearnedFromItem'],
  ingredients: [
    { item_id: 19721, count: 5 },
    { type: 'Currency', id: 61, count: 150 },
  ],
  guild_ingredients: [{ upgrade_id: 42, count: 2 }],
};

test('permite consultar los datos comerciales de un objeto sin receta o con un fallo de recetas', async () => {
  const api = createGw2Api({ fetcher: async url => {
    if (url.pathname.endsWith('/items')) return Response.json([item(1), item(2)]);
    return url.searchParams.get('output') === '1' ? Response.json([]) : Response.json({}, { status: 403 });
  } });
  const results = await api.getCraftingItems([1, 2], { allowWithoutRecipe: true });
  assert.equal(results.get(1).item.id, 1);
  assert.deepEqual(results.get(1).recipes, []);
  assert.equal(results.get(1).missingRecipes, false);
  assert.equal(results.get(2).item.id, 2);
  assert.equal(results.get(2).recipeError.code, 'http');
});

test('restaura artículos por lote y mantiene separado un artículo que ya no existe', async () => {
  const calls = [];
  const api = createGw2Api({ fetcher: async url => {
    calls.push([url.pathname, url.searchParams.get('ids') ?? url.searchParams.get('output')]);
    if (url.pathname.endsWith('/items')) {
      assert.equal(url.searchParams.get('lang'), 'es');
      return Response.json([{ ...item(96315), name: 'Anillo de oricalco' }, item(96316)], { status: 206 });
    }
    if (url.pathname.endsWith('/search')) return Response.json(url.searchParams.get('output') === '96315' ? [13598] : []);
    return Response.json([recipe]);
  } });
  const restored = await api.getCraftingItems([96315, 96316, 96317]);
  assert.equal(restored.get(96315).item.name, 'Anillo de oricalco');
  assert.equal(restored.get(96315).recipes[0].id, 13598);
  assert.equal(restored.get(96316).error.code, 'no-recipe');
  assert.equal(restored.get(96317).error.code, 'not-found');
  assert.deepEqual(calls, [
    ['/v2/items', '96315,96316,96317'],
    ['/v2/recipes/search', '96315'],
    ['/v2/recipes/search', '96316'],
    ['/v2/recipes', '13598'],
  ]);
});

test('valida el Item ID como un entero positivo y seguro', () => {
  assert.equal(parseItemId(' 096315 '), 96315);
  for (const input of ['', '0', '-1', '1.2', '1e4', '+2', '9007199254740992']) {
    assert.throws(() => parseItemId(input), { code: 'invalid-id' });
  }
});

test('consulta alternativas en un lote, normaliza ingredientes y excluye las salidas de clan', async () => {
  const requests = [];
  const api = createGw2Api({ fetcher: async url => {
    requests.push(url);
    if (url.pathname === '/v2/items') return Response.json([item(96315)]);
    if (url.pathname === '/v2/recipes/search') return Response.json([13598, 13599, 13600, 13601]);
    return Response.json([
      { ...recipe, id: 13600, output_upgrade_id: 25 },
      { ...recipe, id: 13599 },
      recipe,
    ], { status: 206 });
  } });
  const result = await api.getCraftingItem(96315);
  assert.deepEqual(requests.map(url => url.pathname), ['/v2/items', '/v2/recipes/search', '/v2/recipes']);
  assert.equal(requests[1].searchParams.get('output'), '96315');
  assert.equal(requests[2].searchParams.get('ids'), '13598,13599,13600,13601');
  assert.equal(requests[2].searchParams.get('v'), '2022-03-09T02:00:00.000Z');
  assert.deepEqual(result.recipes.map(entry => entry.id), [13598, 13599]);
  assert.equal(result.recipes[0].outputCount, 2);
  assert.equal(result.missingRecipes, true);
  assert.deepEqual(result.recipes[0].ingredients, [
    { type: 'Item', id: 19721, count: 5 },
    { type: 'Currency', id: 61, count: 150 },
    { type: 'GuildUpgrade', id: 42, count: 2 },
  ]);
  await api.getCraftingItem(96315);
  assert.equal(requests.length, 3);
});

test('reutiliza consultas solapadas y vuelve a consultar tras vencer la caché', async () => {
  let time = 0;
  const requests = [];
  const api = createGw2Api({ now: () => time, cacheMs: 100, fetcher: async url => {
    const ids = url.searchParams.get('ids').split(',').map(Number);
    requests.push(ids);
    return Response.json(ids.map(item).reverse());
  } });
  const [first, second] = await Promise.all([api.getItems([1, 2, 2]), api.getItems([2, 3])]);
  assert.deepEqual(first.map(value => value.id), [1, 2]);
  assert.deepEqual(second.map(value => value.id), [2, 3]);
  assert.deepEqual(requests, [[1, 2], [3]]);
  time = 100;
  await api.getItems([2]);
  assert.deepEqual(requests.at(-1), [2]);
});

test('divide grupos grandes y limita las consultas concurrentes', async () => {
  let running = 0;
  let peak = 0;
  const batchSizes = [];
  const api = createGw2Api({ fetcher: async url => {
    const ids = url.searchParams.get('ids').split(',').map(Number);
    batchSizes.push(ids.length);
    running += 1;
    peak = Math.max(running, peak);
    await new Promise(resolve => setImmediate(resolve));
    running -= 1;
    return Response.json(ids.map(item));
  } });
  const results = await api.getItems(Array.from({ length: 1001 }, (_, index) => index + 1));
  assert.equal(results.length, 1001);
  assert.deepEqual(batchSizes, [200, 200, 200, 200, 200, 1]);
  assert.equal(peak, 4);
});

test('distingue un artículo inexistente, una búsqueda vacía y recetas anunciadas ausentes', async () => {
  const missing = createGw2Api({ fetcher: async () => Response.json({}, { status: 404 }) });
  await assert.rejects(missing.getCraftingItem(1), { code: 'not-found' });
  for (const [ids, code] of [[[], 'no-recipe'], [[13598], 'incomplete']]) {
    const api = createGw2Api({ fetcher: async url => {
      if (url.pathname === '/v2/items') return Response.json([item(96315)]);
      if (url.pathname === '/v2/recipes/search') return Response.json(ids);
      return Response.json({}, { status: 404 });
    } });
    await assert.rejects(api.getCraftingItem(96315), { code });
  }
});

test('rechaza una respuesta inválida y permite volver a consultar', async () => {
  let calls = 0;
  const api = createGw2Api({ fetcher: async () => {
    calls += 1;
    if (calls === 1) return new Response('<html>');
    return Response.json([{ ...item(1), icon: 'https://example.org/icon.png' }]);
  } });
  await assert.rejects(api.getItems([1]), { code: 'invalid-response' });
  assert.deepEqual(await api.getItems([1]), [{ ...item(1), icon: null }]);
});

test('reintenta un 429 con Retry-After y comparte la espera para el resto de las consultas', async () => {
  let time = 0;
  let calls = 0;
  const waits = [];
  const api = createGw2Api({
    now: () => time,
    sleep: async ms => { waits.push(ms); time += ms; },
    fetcher: async () => {
      calls += 1;
      if (calls === 1) return Response.json({}, { status: 429, headers: { 'Retry-After': '2' } });
      return Response.json([item(1)]);
    },
  });
  assert.equal((await api.getItems([1]))[0].id, 1);
  assert.deepEqual(waits, [2_000]);
  assert.equal(calls, 2);
});

test('respeta un Retry-After largo sin acumular reintentos', async () => {
  let calls = 0;
  const api = createGw2Api({ fetcher: async () => {
    calls += 1;
    return Response.json({}, { status: 429, headers: { 'Retry-After': '60' } });
  } });
  await assert.rejects(api.getItems([1]), { code: 'rate-limit' });
  await assert.rejects(api.getItems([2]), { code: 'rate-limit' });
  assert.equal(calls, 1);
});

test('detiene una consulta agotada tras dos intentos', async () => {
  let calls = 0;
  const api = createGw2Api({
    timeoutMs: 10,
    sleep: async () => {},
    fetcher: async (_, { signal }) => {
      calls += 1;
      await new Promise((resolve, reject) => {
        const keepAlive = setTimeout(resolve, 1000);
        signal.addEventListener('abort', () => {
          clearTimeout(keepAlive);
          reject(signal.reason);
        }, { once: true });
      });
    },
  });
  await assert.rejects(api.getItems([1]), { code: 'timeout' });
  assert.equal(calls, 2);
});
