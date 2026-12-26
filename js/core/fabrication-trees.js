import { usesRecipe } from './article-method.js';
import { isBound } from './profit-calculator.js';
import { acquisitionQuote, marketPrice } from './trading-post.js';

function safe(value) {
  if (!Number.isSafeInteger(value)) throw new RangeError('El plan supera el rango seguro de cantidades.');
  return value;
}

const batchesFor = (quantity, output) => Math.ceil(quantity / output);

export function consolidateAcquiredMaterials(materials) {
  const grouped = new Map();
  for (const row of materials) {
    const key = `${row.type}:${row.id}:${row.action}`;
    const previous = grouped.get(key);
    if (!previous) {
      grouped.set(key, { ...row });
      continue;
    }
    previous.quantity = safe(previous.quantity + row.quantity);
    previous.cost = previous.cost === null || row.cost === null ? null : previous.cost + row.cost;
    previous.principal = previous.principal && row.principal;
  }
  return [...grouped.values()];
}

export function calculateFabricationTrees(articles, graph, prices, strategy, defaults, itemFor) {
  const groups = new Map();
  const bySignature = new Map();
  const trees = new Map();
  const roots = new Map();
  const acquisitions = [];
  let remainingBranches = 10_000;

  function build(article, { type, id, count }, path, ancestors, root = false) {
    const entry = type === 'Item' ? graph.get(id) : undefined;
    const choice = article.branches?.get(path);
    const quote = prices.get(id);
    const linked = isBound(itemFor(id)?.flags ?? []);
    const cycle = ancestors.includes(id);
    const limited = remainingBranches-- <= 0 || ancestors.length >= 60;
    const recipes = cycle || limited ? [] : (entry?.options?.recipes ?? (entry?.recipe ? [entry.recipe] : []))
      .filter(recipe => recipe.ingredients.length > 0);
    const recipe = root ? entry?.recipe
      : (choice?.recipeId && recipes.find(option => option.id === choice.recipeId)) || entry?.recipe || recipes[0];
    const methods = [];
    if (type === 'Item' && !linked) {
      if (marketPrice(quote, 'sells') !== null) methods.push('instant');
      if (marketPrice(quote, 'buys') !== null) methods.push('order');
    }
    if (recipes.length) methods.push('craft');
    const market = type === 'Item' && !linked ? acquisitionQuote(quote, strategy) : null;
    const defaultMethod = defaults.get(id);
    const method = root ? 'craft' : type !== 'Item' ? 'special' : choice?.method
      ?? (methods.includes(defaultMethod) ? defaultMethod : undefined)
      ?? market?.method ?? (methods.includes('craft') ? 'craft' : 'unpriced');
    const crafting = method === 'craft' && !cycle && recipes.some(option => option.id === recipe?.id);
    const children = crafting ? recipe.ingredients.map((ingredient, index) =>
      build(article, ingredient, `${path}/${recipe.id}:${index}:${ingredient.id}`, [...ancestors, id])) : [];
    const reason = method === 'craft' && !crafting
      ? (cycle ? 'cycle' : limited ? 'limit' : entry?.reason ?? 'missing-recipe') : undefined;
    const signature = JSON.stringify([type, id, method, crafting ? recipe.id : null, reason, children.map(node => node.key)]);
    let group = bySignature.get(signature);
    if (!group) {
      group = {
        key: groups.size, type, id, method, recipe: crafting ? recipe : null, reason,
        path: cycle ? [...ancestors, id] : undefined, occurrences: [], quantity: 0, batches: 0,
        inputs: children.map(child => ({ key: child.key, count: child.count })),
      };
      bySignature.set(signature, group);
      groups.set(group.key, group);
    }
    const node = { key: group.key, type, id, count, path, methods, method, recipes, recipe, children, quantity: 0, batches: 0 };
    group.occurrences.push(node);
    return node;
  }

  for (const article of [...articles].sort((a, b) => a.id - b.id)) {
    if (!usesRecipe(article)) {
      if (article.quantity) acquisitions.push({
        type: 'Item', id: article.id, quantity: article.quantity, acquisition: article.method, principal: true,
      });
      continue;
    }
    const root = build(article, { type: 'Item', id: article.id, count: 1 }, 'root', [], true);
    root.quantity = article.quantity;
    trees.set(article.id, root);
    if (article.quantity) roots.set(article.id, root.key);
  }

  const manufacturing = [];
  const unresolved = [];
  for (const group of [...groups.values()].reverse()) {
    let covered = 0;
    for (const node of group.occurrences) {
      const total = safe(covered + node.quantity);
      if (group.recipe) {
        node.batches = batchesFor(total, group.recipe.outputCount) - batchesFor(covered, group.recipe.outputCount);
        for (const child of node.children) child.quantity = safe(node.batches * child.count);
      }
      covered = total;
    }
    group.quantity = covered;
    if (!covered) continue;
    if (group.recipe) {
      group.batches = batchesFor(covered, group.recipe.outputCount);
      const produced = safe(group.batches * group.recipe.outputCount);
      manufacturing.push({ id: group.id, recipe: group.recipe, batches: group.batches, produced, surplus: produced - covered });
    } else if (group.reason) {
      unresolved.push({ id: group.id, quantity: covered, reason: group.reason, path: group.path });
    }
  }
  return { trees, plan: { groups, roots, manufacturing, unresolved, acquisitions } };
}
