export const ARTICLE_METHODS = Object.freeze({
  instant: 'Comprar',
  order: 'Pedir',
  craft: 'Craftear',
});

export function usesRecipe(article) {
  return (article.method ?? 'craft') === 'craft';
}
