import { acquisitionQuote, breakEvenPrice, marketPrice, saleProceeds } from './trading-post.js';
import { usesRecipe } from './article-method.js';

export const DEFAULT_STRATEGIES = { acquisition: 'instant', sale: 'listing' };
const key = (type, id) => `${type}:${id}`;
const emptyCost = () => ({ known: 0n, complete: true });

export function isBound(flags) {
  return flags.includes('AccountBound') || flags.includes('SoulbindOnAcquire');
}

function spreadCost(cost, consumers) {
  if (!consumers?.length) return;
  const demand = consumers.reduce((total, consumer) => total + consumer.units, 0n);
  const shares = consumers.map(consumer => {
    const weighted = cost.known * consumer.units;
    return { ...consumer, share: weighted / demand, remainder: weighted % demand };
  });
  let remaining = cost.known - shares.reduce((total, consumer) => total + consumer.share, 0n);
  shares.sort((left, right) => left.remainder === right.remainder
    ? left.id - right.id || Number(left.sale) - Number(right.sale)
    : left.remainder > right.remainder ? -1 : 1);
  for (const { target, share } of shares) {
    target.known += share;
    if (remaining > 0n) {
      target.known += 1n;
      remaining -= 1n;
    }
    target.complete &&= cost.complete;
  }
}

export function valueMaterial(material, prices, strategy) {
  const quote = material.type === 'Item'
    ? acquisitionQuote(prices.get(material.id), material.acquisition ?? strategy) : null;
  const unitCost = quote?.unitPrice ?? null;
  return { ...material, unitCost, cost: unitCost === null ? null : unitCost * BigInt(material.quantity) };
}

function calculateCosts(plan, articles, prices, acquisitionStrategy) {
  const consumers = new Map();
  const steps = new Map(plan.manufacturing.map(step => [step.id, emptyCost()]));
  const articleCosts = new Map(articles.map(article => [article.id, emptyCost()]));

  function addConsumer(type, id, consumerId, target, units, sale = false) {
    const resource = key(type, id);
    if (!consumers.has(resource)) consumers.set(resource, new Map());
    const destinations = consumers.get(resource);
    const destination = sale ? key('sale', consumerId) : consumerId;
    const previous = destinations.get(destination)?.units ?? 0n;
    destinations.set(destination, { id: consumerId, target, units: units + previous, sale });
  }

  function assign(type, id, cost) {
    spreadCost(cost, [...(consumers.get(key(type, id))?.values() ?? [])]);
  }

  for (const article of articles) {
    if (usesRecipe(article)) {
      addConsumer('Item', article.id, article.id, articleCosts.get(article.id), BigInt(article.quantity), true);
    }
  }
  for (const step of plan.manufacturing) {
    for (const ingredient of step.recipe.ingredients) {
      addConsumer(ingredient.type, ingredient.id, step.id, steps.get(step.id), BigInt(step.batches) * BigInt(ingredient.count));
    }
  }

  const materials = plan.materials.map(material => {
    const valued = valueMaterial(material, prices, acquisitionStrategy);
    assign(material.type, material.id, { known: valued.cost ?? 0n, complete: valued.cost !== null });
    return valued;
  });
  for (const resource of plan.unresolved) assign('Item', resource.id, { known: 0n, complete: false });
  for (const step of plan.manufacturing.toReversed()) assign('Item', step.id, steps.get(step.id));
  return { materials, articleCosts };
}

function calculateTreeCosts(plan, articles, prices, strategy) {
  const materials = [];
  const costs = new Map();
  const articleCosts = new Map(articles.map(article => [article.id, emptyCost()]));
  const consumers = new Map();
  function add(key, id, target, units, sale = false) {
    if (!consumers.has(key)) consumers.set(key, []);
    consumers.get(key).push({ id, target, units: BigInt(units), sale });
  }
  for (const [id, key] of plan.roots) {
    add(key, id, articleCosts.get(id), articles.find(article => article.id === id).quantity, true);
  }
  for (const group of plan.groups.values()) {
    if (!group.quantity) continue;
    const target = emptyCost();
    costs.set(group.key, target);
    for (const input of group.inputs) add(input.key, group.key, target, group.batches * input.count);
  }
  for (const group of plan.groups.values()) {
    if (!group.quantity) continue;
    let cost = costs.get(group.key);
    if (group.reason) cost.complete = false;
    else if (!group.recipe) {
      const { type, id, quantity, method } = group;
      const acquisition = ['instant', 'order'].includes(method) ? method : undefined;
      const resource = { type, id, quantity, acquisition };
      const valued = method === 'unpriced' ? { ...resource, unitCost: null, cost: null }
        : valueMaterial(resource, prices, strategy);
      materials.push(valued);
      cost = { known: valued.cost ?? 0n, complete: valued.cost !== null };
    }
    spreadCost(cost, consumers.get(group.key));
  }
  return { materials, articleCosts };
}

function includePrincipalCosts(plan, articles, prices, acquisitionStrategy, result) {
  const { materials, articleCosts } = result;
  const byId = new Map(articles.map(article => [article.id, article]));
  for (const resource of plan.acquisitions ?? []) {
    const target = articleCosts.get(resource.id);
    const valued = isBound(byId.get(resource.id).flags)
      ? { ...resource, unitCost: null, cost: null }
      : valueMaterial(resource, prices, acquisitionStrategy);
    target.known += valued.cost ?? 0n;
    target.complete &&= valued.cost !== null;
    materials.push(valued);
  }
  return { materials, articleCosts };
}

function roi(profit, cost) {
  if (profit === null || cost === null || cost === 0n) return null;
  const magnitude = profit < 0n ? -profit : profit;
  const rounded = (magnitude * 10_000n + cost / 2n) / cost;
  return profit < 0n ? -rounded : rounded;
}

function sumKnown(rows, field) {
  return rows.some(row => row[field] === null) ? null : rows.reduce((sum, row) => sum + row[field], 0n);
}

export function calculateProfit(plan, articles, prices, strategies = DEFAULT_STRATEGIES) {
  const active = articles.filter(article => article.quantity > 0);
  const saleSide = strategies.sale === 'instant' ? 'buys' : 'sells';
  const result = plan.groups ? calculateTreeCosts(plan, active, prices, strategies.acquisition)
    : calculateCosts(plan, active, prices, strategies.acquisition);
  const { materials, articleCosts } = includePrincipalCosts(plan, active, prices, strategies.acquisition, result);
  const manufacturing = new Map(plan.manufacturing.map(step => [step.id, step]));
  const results = active.map(article => {
    const allocated = articleCosts.get(article.id);
    const cost = allocated.complete ? allocated.known : null;
    const bound = isBound(article.flags);
    const unitPrice = bound ? null : marketPrice(prices.get(article.id), saleSide);
    const proceeds = unitPrice === null ? null : saleProceeds(unitPrice, article.quantity);
    const net = proceeds?.net ?? null;
    const profit = net === null || cost === null ? null : net - cost;
    const root = plan.groups?.get(plan.roots.get(article.id));
    const step = plan.groups ? root?.recipe && {
      produced: root.batches * root.recipe.outputCount,
      surplus: root.batches * root.recipe.outputCount - root.quantity,
    } : usesRecipe(article) ? manufacturing.get(article.id) : undefined;
    return {
      id: article.id, method: article.method ?? 'craft', quantity: article.quantity,
      produced: step?.produced ?? null, surplus: step?.surplus ?? null,
      cost, knownCost: allocated.known, unitCost: cost === null ? null : (cost + BigInt(article.quantity) / 2n) / BigInt(article.quantity),
      unitPrice, gross: proceeds?.gross ?? null, listing: proceeds?.listing ?? null, exchange: proceeds?.exchange ?? null,
      net, profit, roi: roi(profit, cost), breakEven: bound ? null : breakEvenPrice(cost, article.quantity),
    };
  });

  const cost = sumKnown(results, 'cost');
  const listing = sumKnown(results, 'listing');
  const exchange = sumKnown(results, 'exchange');
  const net = sumKnown(results, 'net');
  const profit = sumKnown(results, 'profit');
  return {
    materials,
    articles: new Map(results.map(result => [result.id, result])),
    summary: {
      cost, gross: sumKnown(results, 'gross'), fees: listing === null || exchange === null ? null : listing + exchange,
      net, profit, roi: roi(profit, cost),
    },
  };
}
