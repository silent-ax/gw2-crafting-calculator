import { usesRecipe } from './article-method.js';

const MAX_LOOKUPS = 500;

export function selectRecipe(recipes, recipeId) {
  if (recipeId !== undefined) return recipes.find(recipe => recipe.id === recipeId);
  return recipes.reduce((first, recipe) => !first || recipe.id < first.id ? recipe : first, undefined);
}

export async function resolveRecipeGraph(articles, choices, getRecipeOptionsFor, extraRecipes = new Map()) {
  const known = new Map(articles.map(article => [article.item.id, article]));
  const graph = new Map();
  let lookupsRemaining = MAX_LOOKUPS;
  let frontier = articles.filter(usesRecipe).map(article => article.item.id);

  while (frontier.length) {
    const next = new Set();
    const lookupIds = frontier.filter(id => !known.has(id)).slice(0, lookupsRemaining);
    lookupsRemaining -= lookupIds.length;
    const fetched = lookupIds.length ? await getRecipeOptionsFor(lookupIds) : new Map();
    const entries = frontier.map(id => {
      const article = known.get(id);
      const options = article ?? fetched.get(id);
      if (!options) return [id, { kind: 'unresolved', reason: 'limit' }];
      if (options.error || options.recipeError) return [id, { kind: 'unresolved', reason: 'lookup' }];
      const preferred = article && usesRecipe(article) ? article.selectedRecipeId ?? choices.get(id) : choices.get(id);
      const recipe = selectRecipe(options.recipes, preferred);
      if (!recipe) {
        if (preferred === undefined && !options.recipes.length && !options.missingRecipes) {
          return [id, { kind: 'base' }];
        }
        return [id, { kind: 'unresolved', reason: 'missing-recipe', options }];
      }
      return [id, { kind: 'craft', recipe, options }];
    });

    for (const [id, entry] of entries) graph.set(id, entry);
    for (const [, entry] of entries) {
      if (entry.kind !== 'craft') continue;
      const extra = extraRecipes.get(entry.recipe.outputItemId);
      const recipes = extra ? entry.options.recipes.filter(recipe => recipe.id === entry.recipe.id || extra.has(recipe.id))
        : [entry.recipe];
      for (const recipe of recipes) {
        for (const ingredient of recipe.ingredients) {
          if (ingredient.type === 'Item' && !graph.has(ingredient.id)) next.add(ingredient.id);
        }
      }
    }
    frontier = [...next];
  }

  return graph;
}
