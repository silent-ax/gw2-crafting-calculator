import { ARTICLE_METHODS } from './article-method.js';

export const MAX_ARTICLE_QUANTITY = 10_000;

function isPositiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function isValidRecipe(id, recipe) {
  return recipe?.outputItemId === id && !recipe.outputUpgradeId
    && isPositiveInteger(recipe.id) && isPositiveInteger(recipe.outputCount)
    && Array.isArray(recipe.ingredients) && recipe.ingredients.length > 0
    && recipe.ingredients.every(ingredient => ingredient && typeof ingredient.type === 'string'
      && ingredient.type.length > 0 && isPositiveInteger(ingredient.id) && isPositiveInteger(ingredient.count));
}

function requireSafe(value) {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError('El plan supera el rango seguro de cantidades. Reduce las cantidades solicitadas.');
  }
  return value;
}

function addDemand(demand, id, quantity) {
  demand.set(id, requireSafe((demand.get(id) ?? 0) + quantity));
}

function addMaterial(materials, type, id, quantity, acquisition) {
  const key = `${type}:${id}`;
  const total = requireSafe((materials.get(key)?.quantity ?? 0) + quantity);
  materials.set(key, { type, id, quantity: total, ...(acquisition && { acquisition }) });
}

function dependencyOrder(graph, roots, purchases) {
  const ordered = [];
  const visiting = new Map();
  const visited = new Set();
  const path = [];
  const cycles = new Map();

  function visit(id) {
    if (visiting.has(id)) {
      const cycle = [...path.slice(visiting.get(id)), id];
      for (const member of cycle) cycles.set(member, cycle);
      return;
    }
    if (visited.has(id)) return;
    visiting.set(id, path.length);
    path.push(id);
    const entry = graph.get(id);
    if ((!purchases.has(id) || roots.has(id)) && entry?.kind === 'craft' && isValidRecipe(id, entry.recipe)) {
      for (const ingredient of entry.recipe.ingredients) {
        if (ingredient.type === 'Item') visit(ingredient.id);
      }
    }
    path.pop();
    visiting.delete(id);
    visited.add(id);
    ordered.push(id);
  }

  for (const id of roots.keys()) visit(id);
  return { ordered: ordered.reverse(), cycles };
}

export function calculateMaterials(articles, graph, purchases = new Map()) {
  const requested = new Map();
  const acquisitions = [];
  for (const { id, quantity, method = 'craft' } of articles) {
    if (!isPositiveInteger(id) || !Number.isSafeInteger(quantity) || quantity < 0 || quantity > MAX_ARTICLE_QUANTITY
      || !Object.hasOwn(ARTICLE_METHODS, method)) {
      throw new RangeError('El plan contiene un artículo o una cantidad inválidos.');
    }
    if (!quantity) continue;
    if (method === 'craft') addDemand(requested, id, quantity);
    else acquisitions.push({ type: 'Item', id, quantity, acquisition: method, principal: true });
  }

  const demand = new Map(requested);
  const materials = new Map();
  const manufacturing = [];
  const unresolved = [];
  const { ordered, cycles } = dependencyOrder(graph, requested, purchases);

  // A component is processed only after its consumers have contributed their demand.
  for (const id of ordered) {
    const quantity = demand.get(id);
    if (quantity === undefined) continue;
    const entry = graph.get(id);
    if (cycles.has(id)) {
      unresolved.push({ id, quantity, reason: 'cycle', path: cycles.get(id) });
      continue;
    }
    const acquisition = purchases.get(id);
    if (!requested.has(id) && (acquisition || entry?.kind === 'base')) {
      addMaterial(materials, 'Item', id, quantity, acquisition);
      continue;
    }
    if (entry?.kind !== 'craft' || !isValidRecipe(id, entry.recipe)) {
      unresolved.push({ id, quantity, reason: entry?.reason ?? 'missing-recipe' });
      continue;
    }

    const { recipe } = entry;
    const batches = Math.floor((quantity - 1) / recipe.outputCount) + 1;
    const produced = requireSafe(batches * recipe.outputCount);
    manufacturing.push({
      id, recipe, quantity, requested: requested.get(id) ?? 0, batches, produced, surplus: produced - quantity,
    });
    for (const ingredient of recipe.ingredients) {
      const required = requireSafe(batches * ingredient.count);
      if (ingredient.type === 'Item') addDemand(demand, ingredient.id, required);
      else addMaterial(materials, ingredient.type, ingredient.id, required);
    }
  }

  return { materials: [...materials.values()], manufacturing, unresolved, acquisitions };
}
