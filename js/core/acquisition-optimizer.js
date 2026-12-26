import { calculateMaterials } from './material-calculator.js';
import { valueMaterial } from './profit-calculator.js';
import { acquisitionQuote } from './trading-post.js';
import { usesRecipe } from './article-method.js';

const EXACT_LIMIT = 10;

function reachableIngredients(articles, graph) {
  const pending = articles.filter(article => article.quantity > 0 && usesRecipe(article)).map(article => article.id);
  const reachable = new Set();
  while (pending.length) {
    const id = pending.pop();
    if (reachable.has(id)) continue;
    reachable.add(id);
    for (const ingredient of graph.get(id)?.recipe?.ingredients ?? []) {
      if (ingredient.type === 'Item') pending.push(ingredient.id);
    }
  }
  return reachable;
}

export function reachableItems(articles, graph) {
  const reachable = reachableIngredients(articles, graph);
  for (const article of articles) {
    if (article.quantity > 0) reachable.add(article.id);
  }
  return reachable;
}

function evaluate(articles, graph, prices, strategy, purchases) {
  const plan = calculateMaterials(articles, graph, purchases);
  let unknown = plan.unresolved.length;
  let cost = 0n;
  let purchasedComponents = 0;
  for (const material of plan.materials) {
    const price = valueMaterial(material, prices, strategy).cost;
    if (price === null) unknown += 1;
    else cost += price;
    if (material.acquisition) purchasedComponents += 1;
  }
  return { plan, unknown, cost, purchasedComponents };
}

function isBetter(candidate, incumbent) {
  if (!candidate) return false;
  if (!incumbent) return true;
  if (candidate.unknown !== incumbent.unknown) return candidate.unknown < incumbent.unknown;
  if (candidate.cost !== incumbent.cost) return candidate.cost < incumbent.cost;
  return candidate.purchasedComponents < incumbent.purchasedComponents;
}

export function optimizeAcquisition(articles, graph, prices, strategy) {
  const roots = new Set(articles.filter(article => article.quantity > 0 && usesRecipe(article)).map(article => article.id));
  const candidates = [...reachableIngredients(articles, graph)]
    .filter(id => !roots.has(id) && graph.get(id)?.kind !== 'base')
    .sort((left, right) => left - right)
    .flatMap(id => {
      const quote = acquisitionQuote(prices.get(id), strategy);
      return quote ? [[id, quote.method]] : [];
    });

  let best;
  let overflow;
  const purchases = new Map();
  function consider() {
    let result;
    try {
      result = evaluate(articles, graph, prices, strategy, purchases);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      overflow ??= error;
      return false;
    }
    if (!isBetter(result, best)) return false;
    best = result;
    return true;
  }

  const exhaustive = candidates.length <= EXACT_LIMIT;
  if (exhaustive) {
    function visit(index) {
      if (index === candidates.length) {
        consider();
        return;
      }
      const [id, method] = candidates[index];
      visit(index + 1);
      purchases.set(id, method);
      visit(index + 1);
      purchases.delete(id);
    }
    visit(0);
  } else {
    consider();
    for (const [id, method] of candidates) purchases.set(id, method);
    if (!consider()) purchases.clear();

    // Try coordinated endpoints first, then improve the better plan in both ID orders.
    for (const order of [candidates, candidates.toReversed()]) {
      for (const [id, method] of order) {
        const wasPurchased = purchases.delete(id);
        if (!wasPurchased) purchases.set(id, method);
        if (!consider()) {
          if (wasPurchased) purchases.set(id, method);
          else purchases.delete(id);
        }
      }
    }
  }
  if (!best) throw overflow;
  return { plan: best.plan, exhaustive };
}
