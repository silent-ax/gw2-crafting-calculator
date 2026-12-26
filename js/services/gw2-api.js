const API_URL = 'https://api.guildwars2.com/v2/';
const RECIPE_SCHEMA = '2022-03-09T02:00:00.000Z';
const DAY_MS = 86_400_000;
export const PRICE_CACHE_MS = 180_000;
const BATCH_SIZE = 200;
const CONCURRENCY = 4;
const MAX_RETRY_DELAY_MS = 5_000;

export class Gw2ApiError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'Gw2ApiError';
    this.code = code;
  }
}

function isId(value) {
  return Number.isSafeInteger(value) && value > 0;
}

export function parseItemId(value) {
  if (typeof value === 'string' && /^\d+$/.test(value.trim()) && isId(Number(value))) {
    return Number(value);
  }
  throw new Gw2ApiError('invalid-id', 'Introduce un Item ID entero positivo.');
}

function invalidResponse() {
  return new Gw2ApiError('invalid-response', 'La API devolvió datos inesperados.');
}

function listOf(value, validate) {
  if (!Array.isArray(value) || !value.every(validate)) throw invalidResponse();
  return value;
}

function safeIcon(value) {
  return typeof value === 'string'
    && /^https:\/\/render\.guildwars2\.com\/file\/[A-Fa-f\d]+\/\d+\.(png|jpg)$/.test(value)
    ? value : null;
}

function normalizeItem(item) {
  if (!isId(item?.id) || typeof item.name !== 'string' || !item.name.trim()) {
    throw invalidResponse();
  }
  return {
    id: item.id,
    name: item.name,
    icon: safeIcon(item.icon),
    flags: listOf(item.flags, value => typeof value === 'string'),
  };
}

function normalizePrice(price) {
  if (!isId(price?.id)) throw invalidResponse();
  function side(value) {
    if (!Number.isSafeInteger(value?.unit_price) || value.unit_price < 0
      || !Number.isSafeInteger(value.quantity) || value.quantity < 0) throw invalidResponse();
    return { unitPrice: value.unit_price, quantity: value.quantity };
  }
  return { id: price.id, buys: side(price.buys), sells: side(price.sells) };
}

function normalizeIngredient(type, id, count) {
  if (typeof type !== 'string' || !type || !isId(id) || !isId(count)) {
    throw invalidResponse();
  }
  return { type, id, count };
}

function normalizeRecipe(recipe) {
  const upgradeId = recipe?.output_upgrade_id ?? 0;
  if (!isId(recipe?.id) || (!isId(recipe.output_item_id) && !isId(upgradeId))
    || (upgradeId !== 0 && !isId(upgradeId)) || !isId(recipe.output_item_count)
    || !Number.isSafeInteger(recipe.min_rating) || recipe.min_rating < 0) {
    throw invalidResponse();
  }
  const ingredients = listOf(recipe.ingredients, value => value && typeof value === 'object');
  const guildIngredients = listOf(recipe.guild_ingredients ?? [], value => value && typeof value === 'object');
  return {
    id: recipe.id,
    outputItemId: recipe.output_item_id,
    outputUpgradeId: upgradeId || null,
    outputCount: recipe.output_item_count,
    minRating: recipe.min_rating,
    disciplines: listOf(recipe.disciplines, value => typeof value === 'string'),
    flags: listOf(recipe.flags, value => typeof value === 'string'),
    ingredients: [
      ...ingredients.map(entry => entry.type === undefined
        ? normalizeIngredient('Item', entry.item_id, entry.count)
        : normalizeIngredient(entry.type, entry.id, entry.count)),
      ...guildIngredients.map(entry => normalizeIngredient('GuildUpgrade', entry.upgrade_id, entry.count)),
    ],
  };
}

function retryDelay(header, now) {
  if (!header) return 500;
  if (/^\d+$/.test(header)) return Number(header) * 1_000;
  const date = Date.parse(header);
  return Number.isNaN(date) ? 500 : Math.max(0, date - now);
}

export function createGw2Api({
  fetcher = globalThis.fetch,
  now = Date.now,
  sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)),
  timeoutMs = 8_000,
  cacheMs = DAY_MS,
} = {}) {
  const cache = new Map();
  const pending = new Map();
  const queue = [];
  let active = 0;
  let retryAfter = 0;

  function nextRequest() {
    if (active >= CONCURRENCY || !queue.length) return;
    active += 1;
    queue.shift()();
  }

  async function fetchJson(url, allowMissing, force) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const cooldown = retryAfter - now();
      if (cooldown > MAX_RETRY_DELAY_MS) {
        throw new Gw2ApiError('rate-limit', 'La API limitó las consultas. Inténtalo más tarde.');
      }
      if (cooldown > 0) await sleep(cooldown);

      const signal = AbortSignal.timeout(timeoutMs);
      try {
        const response = await fetcher(url, { signal, ...(force && { cache: 'no-store' }) });
        if (response.ok) {
          try {
            return await response.json();
          } catch (error) {
            if (error instanceof SyntaxError) throw invalidResponse();
            throw error;
          }
        }
        if (response.status === 404 && allowMissing) return [];
        if (response.status === 429) {
          const time = now();
          const delay = retryDelay(response.headers.get('Retry-After'), time);
          retryAfter = Math.max(retryAfter, time + delay);
          if (attempt === 0 && delay <= MAX_RETRY_DELAY_MS) continue;
          throw new Gw2ApiError('rate-limit', 'La API limitó las consultas. Inténtalo más tarde.');
        }
        if ([500, 502, 503, 504].includes(response.status) && attempt === 0) {
          await sleep(500);
          continue;
        }
        throw new Gw2ApiError('http', 'La API de Guild Wars 2 no pudo responder a la consulta.');
      } catch (error) {
        if (error instanceof Gw2ApiError) throw error;
        if (attempt === 0) {
          await sleep(500);
          continue;
        }
        const code = signal.aborted ? 'timeout' : 'network';
        const message = signal.aborted ? 'La API tardó demasiado en responder.' : 'No se pudo conectar con la API de Guild Wars 2.';
        throw new Gw2ApiError(code, message, { cause: error });
      }
    }
  }

  function request(path, parameters, allowMissing = false, force = false) {
    const url = new URL(path, API_URL);
    url.search = new URLSearchParams(parameters);
    return new Promise((resolve, reject) => {
      queue.push(() => fetchJson(url, allowMissing, force).then(resolve, reject).finally(() => {
        active -= 1;
        nextRequest();
      }));
      nextRequest();
    });
  }

  function cached(key) {
    const entry = cache.get(key);
    if (entry && entry.expires > now()) return entry;
    cache.delete(key);
    return undefined;
  }

  function remember(key, promise, ttl = cacheMs, withEntry = false) {
    const tracked = promise.then(value => {
      const fetchedAt = now();
      const entry = { value, fetchedAt, expires: fetchedAt + ttl };
      cache.set(key, entry);
      return withEntry ? entry : value;
    }).finally(() => pending.delete(key));
    pending.set(key, tracked);
    return tracked;
  }

  async function loadBatch(path, ids, normalize, parameters, force) {
    const result = await request(path, { ...parameters, ids: ids.join(',') }, true, force);
    const requested = new Set(ids);
    const found = new Map();
    for (const raw of listOf(result, value => value && typeof value === 'object')) {
      const value = normalize(raw);
      if (!requested.has(value.id) || found.has(value.id)) throw invalidResponse();
      found.set(value.id, value);
    }
    return found;
  }

  async function getMany(path, ids, normalize, parameters, ttl, force = false) {
    const unique = [...new Set(listOf(ids, isId))];
    const keyFor = id => `${path}/${id}`;
    const resources = new Map(unique.map(id => {
      const key = keyFor(id);
      const entry = force ? undefined : cached(key);
      return [id, pending.get(key) ?? (entry && Promise.resolve(entry))];
    }));
    const missing = unique.filter(id => !resources.get(id));
    for (let index = 0; index < missing.length; index += BATCH_SIZE) {
      const batch = missing.slice(index, index + BATCH_SIZE);
      const response = loadBatch(path, batch, normalize, parameters, force);
      for (const id of batch) {
        resources.set(id, remember(keyFor(id), response.then(rows => rows.get(id) ?? null), ttl, true));
      }
    }
    return new Map(await Promise.all([...resources].map(async ([id, entry]) => [id, await entry])));
  }

  function searchRecipes(itemId) {
    const key = `recipe-search/${itemId}`;
    return cached(key)?.value ?? pending.get(key) ?? remember(key,
      request('recipes/search', { output: itemId, v: RECIPE_SCHEMA })
        .then(result => [...new Set(listOf(result, isId))]),
    );
  }

  const values = async query => [...(await query).values()].map(entry => entry.value);
  const getItems = ids => values(getMany('items', ids, normalizeItem, { lang: 'es' }));
  const getRecipes = ids => values(getMany('recipes', ids, normalizeRecipe, { v: RECIPE_SCHEMA }));

  async function getPriceSnapshot(ids, { force = false } = {}) {
    const entries = await getMany('commerce/prices', ids, normalizePrice, {}, PRICE_CACHE_MS, force);
    return [...entries].map(([id, { value, fetchedAt }]) => ({ id, quote: value, fetchedAt }));
  }
  const getPrices = async (ids, options) => (await getPriceSnapshot(ids, options)).map(entry => entry.quote);

  async function getRecipeOptionsFor(itemIds, { retryMissing = false } = {}) {
    const ids = [...new Set(listOf(itemIds, isId))];
    const searches = await Promise.allSettled(ids.map(searchRecipes));
    const recipeIds = searches.flatMap(search => search.status === 'fulfilled' ? search.value : []);
    if (retryMissing) {
      for (const id of recipeIds) {
        const key = `recipes/${id}`;
        if (cache.get(key)?.value === null) cache.delete(key);
      }
    }
    let byRecipeId;
    let batchError;
    try {
      byRecipeId = new Map((await getRecipes(recipeIds)).filter(Boolean).map(recipe => [recipe.id, recipe]));
    } catch (error) {
      batchError = error;
    }
    return new Map(ids.map((id, index) => {
      const search = searches[index];
      if (search.status === 'rejected') return [id, { error: search.reason }];
      if (!search.value.length) return [id, { recipes: [], missingRecipes: false }];
      if (batchError) return [id, { error: batchError }];
      const recipes = search.value.map(recipeId => byRecipeId.get(recipeId))
        .filter(recipe => recipe?.outputItemId === id && !recipe.outputUpgradeId);
      return [id, { recipes, missingRecipes: recipes.length !== search.value.length }];
    }));
  }

  function makeCraftingItem(itemId, item, options, allowWithoutRecipe) {
    if (!item) throw new Gw2ApiError('not-found', `No se encontró el objeto #${itemId}.`);
    const { recipes, missingRecipes, error } = options;
    if (allowWithoutRecipe) {
      return { item, recipes: recipes ?? [], missingRecipes: Boolean(missingRecipes || error), recipeError: error };
    }
    if (error) throw error;
    if (!recipes.length) {
      if (missingRecipes) throw new Gw2ApiError('incomplete', 'La API no devolvió las recetas anunciadas para este objeto.');
      throw new Gw2ApiError('no-recipe', `${item.name} no tiene una receta pública compatible.`);
    }
    return { item, recipes, missingRecipes };
  }

  async function getCraftingItems(itemIds, { allowWithoutRecipe = false, retryMissing = false } = {}) {
    const ids = [...new Set(listOf(itemIds, isId))];
    const items = await getItems(ids);
    const options = await getRecipeOptionsFor(items.filter(Boolean).map(item => item.id), { retryMissing });
    return new Map(ids.map((id, index) => {
      try {
        return [id, makeCraftingItem(id, items[index], options.get(id), allowWithoutRecipe)];
      } catch (error) {
        if (!(error instanceof Gw2ApiError)) throw error;
        return [id, { error }];
      }
    }));
  }

  async function getCraftingItem(itemId, options) {
    if (!isId(itemId)) throw new Gw2ApiError('invalid-id', 'Introduce un Item ID entero positivo.');
    const result = (await getCraftingItems([itemId], options)).get(itemId);
    if (result.error) throw result.error;
    return result;
  }

  return { getItems, getRecipes, getRecipeOptionsFor, getCraftingItem, getCraftingItems, getPrices, getPriceSnapshot };
}
