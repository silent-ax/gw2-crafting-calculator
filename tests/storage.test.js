import assert from 'node:assert/strict';
import test from 'node:test';
import { createStorage } from '../js/services/storage.js';

function memoryStorage(initial = null) {
  let value = initial;
  const storage = createStorage(() => ({
    getItem: () => value,
    setItem: (_key, data) => { value = data; },
  }));
  return { storage, stored: () => value };
}

test('guarda y recupera un esquema versionado, incluidas cantidades cero y recetas elegidas', () => {
  const { storage, stored } = memoryStorage();
  const snapshot = {
    articles: [
      { id: 50065, quantity: 0, recipeId: 8459, method: 'order' },
      { id: 45, quantity: 12, recipeId: null, method: 'instant' },
    ],
    components: [{ id: 14, recipeId: 120 }],
    preferences: { sale: 'instant', filter: 'craft' },
  };
  assert.equal(storage.save({ ...snapshot, prices: ['datos de mercado'], marketDate: 'no persistir' }), true);
  assert.deepEqual(JSON.parse(stored()), { version: 1, ...snapshot });
  assert.deepEqual(storage.load(), { state: { version: 1, ...snapshot } });
});

test('descarta filas inválidas y duplicadas y recupera preferencias permitidas', () => {
  const { storage } = memoryStorage(JSON.stringify({
    version: 1,
    articles: [
      { id: 5, quantity: 2, recipeId: '12' },
      { id: 5, quantity: 9, recipeId: 8 },
      { id: 6, quantity: 10_001 },
      { id: 7, quantity: -1 },
      { id: 8, quantity: 1.5 },
      { id: '9', quantity: 1 },
      null,
    ],
    components: [{ id: 4, recipeId: 90 }, { id: 3, recipeId: -2 }],
    preferences: { acquisition: 'order', sale: 'other', filter: 'instant' },
  }));
  const { state, issue } = storage.load();
  assert.deepEqual(state.articles, [{ id: 5, quantity: 2, recipeId: null, method: 'craft' }]);
  assert.deepEqual(state.components, [{ id: 4, recipeId: 90 }]);
  assert.deepEqual(state.preferences, { sale: 'listing', filter: 'instant' });
  assert.equal(issue, 'invalid');
});

test('maneja un almacenamiento corrupto, bloqueado o de una versión posterior', () => {
  const invalid = memoryStorage('{');
  assert.equal(invalid.storage.load().issue, 'invalid');

  const blocked = createStorage(() => { throw new Error('storage unavailable'); });
  assert.equal(blocked.load().issue, 'unavailable');
  assert.equal(blocked.save({}), false);

  const data = JSON.stringify({ version: 2, articles: [123] });
  const future = memoryStorage(data);
  assert.equal(future.storage.load().issue, 'unsupported');
  assert.equal(future.storage.save({}), false);
  assert.equal(future.stored(), data);
});
