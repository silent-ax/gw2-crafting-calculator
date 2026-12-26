import { MAX_ARTICLE_QUANTITY } from '../core/material-calculator.js';
import { ARTICLE_METHODS } from '../core/article-method.js';

const KEY = 'gw2-crafting-calculator';
const VERSION = 1;
const DEFAULT_PREFERENCES = { sale: 'listing', filter: 'all' };

function isId(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function readEntries(entries, normalize) {
  const result = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    const value = normalize(entry);
    if (value && !result.has(value.id)) result.set(value.id, value);
  }
  return [...result.values()];
}

function validate(snapshot) {
  const articles = readEntries(snapshot.articles, entry => {
    if (!isId(entry?.id) || !Number.isInteger(entry.quantity)
      || entry.quantity < 0 || entry.quantity > MAX_ARTICLE_QUANTITY) return null;
    const branches = new Map();
    for (const branch of Array.isArray(entry.branches) ? entry.branches : []) {
      if (!isId(branch?.id) || typeof branch.path !== 'string' || branch.path.length > 4096
        || !/^root(?:\/\d+:\d+:\d+)+$/.test(branch.path)) continue;
      const method = Object.hasOwn(ARTICLE_METHODS, branch.method) ? branch.method : undefined;
      const recipeId = isId(branch.recipeId) ? branch.recipeId : undefined;
      if (method || recipeId) branches.set(branch.path, {
        path: branch.path, id: branch.id, ...(method && { method }), ...(recipeId && { recipeId }),
      });
    }
    return {
      id: entry.id, quantity: entry.quantity, recipeId: isId(entry.recipeId) ? entry.recipeId : null,
      method: Object.hasOwn(ARTICLE_METHODS, entry.method) ? entry.method : 'craft',
      ...(branches.size && { branches: [...branches.values()] }),
    };
  });
  const components = readEntries(snapshot.components, entry =>
    isId(entry?.id) && isId(entry.recipeId) ? { id: entry.id, recipeId: entry.recipeId } : null);
  const { sale, filter } = snapshot.preferences ?? {};
  return {
    version: VERSION,
    articles,
    components,
    preferences: {
      sale: ['listing', 'instant'].includes(sale) ? sale : DEFAULT_PREFERENCES.sale,
      filter: ['all', 'instant', 'order', 'craft'].includes(filter) ? filter : DEFAULT_PREFERENCES.filter,
    },
  };
}

export function createStorage(getStorage = () => globalThis.localStorage) {
  let unsupported = false;
  return {
    load() {
      const empty = validate({});
      let raw;
      try {
        raw = getStorage().getItem(KEY);
      } catch {
        return { state: empty, issue: 'unavailable' };
      }
      if (raw === null) return { state: empty };
      try {
        const snapshot = JSON.parse(raw);
        if (Number.isInteger(snapshot?.version) && snapshot.version > VERSION) {
          unsupported = true;
          return { state: empty, issue: 'unsupported' };
        }
        if (snapshot?.version !== VERSION) return { state: empty, issue: 'invalid' };
        const state = validate(snapshot);
        const repaired = snapshot.articles?.length !== state.articles.length
          || snapshot.components?.length !== state.components.length;
        return { state, ...(repaired && { issue: 'invalid' }) };
      } catch {
        return { state: empty, issue: 'invalid' };
      }
    },
    save(state) {
      if (unsupported) return false;
      try {
        getStorage().setItem(KEY, JSON.stringify(validate(state)));
        return true;
      } catch {
        return false;
      }
    },
  };
}
