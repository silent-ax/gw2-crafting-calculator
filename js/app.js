import { createGw2Api, Gw2ApiError, parseItemId, PRICE_CACHE_MS } from './services/gw2-api.js';
import { createStorage } from './services/storage.js';
import { optimizeAcquisition, reachableItems } from './core/acquisition-optimizer.js';
import { ARTICLE_METHODS, usesRecipe } from './core/article-method.js';
import { calculateFabricationTrees, consolidateAcquiredMaterials } from './core/fabrication-trees.js';
import { MAX_ARTICLE_QUANTITY } from './core/material-calculator.js';
import { calculateProfit, isBound } from './core/profit-calculator.js';
import { resolveRecipeGraph, selectRecipe } from './core/recipe-resolver.js';
import { acquisitionQuote } from './core/trading-post.js';
import { renderArticleEconomy, renderSummary, setProfit } from './ui/economy.js';
import { ingredientLabel, renderPlan } from './ui/fabrication-plan.js';
import { renderArticleTree } from './ui/article-tree.js';
import { renderItemName } from './ui/item-name.js';

const ACQUISITION_STRATEGY = 'auto';
const api = createGw2Api();
const storage = createStorage();
const articles = new Map();
const form = document.querySelector('#item-form');
const input = document.querySelector('#item-id');
const submitButton = form.querySelector('button');
const status = document.querySelector('#item-status');
const errorMessage = document.querySelector('#item-error');
const storageStatus = document.querySelector('#storage-status');
const retryRestore = document.querySelector('#retry-restore');
const items = document.querySelector('#items');
const recipeSelect = document.querySelector('#recipe');
const ingredientsTable = document.querySelector('#ingredients');
const planStatus = document.querySelector('#plan-status');
const planDetails = document.querySelector('#plan-details');
const planFilters = document.querySelector('#plan-filters');
const planFilterEmpty = document.querySelector('#plan-filter-empty');
const retryPlan = document.querySelector('#retry-plan');
const sale = document.querySelector('#sale');
const marketStatus = document.querySelector('#market-status');
const marketSummary = document.querySelector('#economic-summary');
const articleEconomy = document.querySelector('#article-economy');
const articleDetail = document.querySelector('#recipe-detail');
const articleDetailTitle = document.querySelector('#article-detail-title');
const articleMethodInfo = document.querySelector('#article-method-info');
const articleRecipe = document.querySelector('#article-recipe');
const refreshPrices = document.querySelector('#refresh-prices');
const marketDate = document.querySelector('#market-date');
const marketNoDate = document.querySelector('#market-no-date');
const marketAge = document.querySelector('#market-age');
const marketDateFormat = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'medium' });
const componentChoices = new Map();
const materialItems = new Map();
const prices = new Map();
const priceTimes = new Map();
let selectedArticle;
let isLoading = false;
let planGraph;
let planRevision = 0;
let activePlan;
let economics;
let marketLoad;
let lastMarketQuery;
let freshnessTimer;
let planFilter = 'all';
let restoring = false;

function saveSelection() {
  const saved = storage.save({
    articles: [...articles.values()].map(({ item, quantity, selectedRecipeId, method, branches }) =>
      ({ id: item.id, quantity, recipeId: selectedRecipeId, method, branches: [...branches.values()] })),
    components: [...componentChoices].map(([id, recipeId]) => ({ id, recipeId })),
    preferences: { sale: sale.value, filter: planFilter },
  });
  if (!saved) storageStatus.textContent = 'No se pudo guardar la selección en este navegador.';
  else if (storageStatus.textContent.startsWith('No se pudo guardar')) storageStatus.textContent = '';
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderIngredients() {
  const { recipes, selectedRecipeId, materials, missingRecipes, materialsUnavailable } = selectedArticle;
  const recipe = recipes.find(entry => entry.id === selectedRecipeId);
  if (!recipe) return;
  const conditions = [
    `Produce ${recipe.outputCount} ${recipe.outputCount === 1 ? 'unidad' : 'unidades'}.`,
  ];
  if (recipe.disciplines.length) {
    conditions.push(`${recipe.disciplines.join(', ')} · Nivel ${recipe.minRating}.`);
  }
  if (recipe.flags.includes('LearnedFromItem')) conditions.push('Requiere aprender la receta.');
  document.querySelector('#recipe-conditions').textContent = conditions.join(' ');

  const warnings = [];
  if (missingRecipes) warnings.push('La API solo devolvió parte de las recetas.');
  if (materialsUnavailable) {
    warnings.push('No se pudieron consultar los nombres de los ingredientes. Se muestran sus IDs.');
  }
  const warning = document.querySelector('#recipe-warning');
  warning.textContent = warnings.join(' ');
  warning.hidden = warnings.length === 0;

  ingredientsTable.replaceChildren(...recipe.ingredients.map(ingredient => {
    const row = element('tr');
    const material = ingredient.type === 'Item' ? materials.get(ingredient.id) : null;
    const name = element('th');
    name.scope = 'row';
    name.append(material
      ? renderItemName(document, material)
      : document.createTextNode(ingredientLabel(ingredient.type, ingredient.id)));
    row.append(name, element('td', ingredient.count.toLocaleString('es')));
    return row;
  }));
  if (!recipe.ingredients.length) {
    const empty = element('td', 'La API no indica ingredientes para esta receta.');
    empty.colSpan = 2;
    ingredientsTable.insertRow().append(empty);
  }
}

function materialFor(type, id) {
  return (type === 'Item' && knownItem(id)) || { name: ingredientLabel(type, id) };
}

function knownItem(id) {
  return articles.get(id)?.item ?? materialItems.get(id);
}

function tradable(id) {
  return !isBound(knownItem(id)?.flags ?? []);
}

function eligiblePrices() {
  return new Map([...prices].filter(([id]) => tradable(id)));
}

function marketArticles() {
  return [...articles.values()].map(({ item, quantity, method, branches }) =>
    ({ id: item.id, flags: item.flags, quantity, method, branches }));
}

function renderEconomy() {
  const available = eligiblePrices();
  economics = activePlan ? calculateProfit(activePlan, marketArticles(), available, {
    acquisition: ACQUISITION_STRATEGY,
    sale: sale.value,
  }) : undefined;
  renderSummary(marketSummary, economics?.summary);
  for (const article of articles.values()) {
    setProfit(article.profitCell, economics?.articles.get(article.item.id)?.profit ?? null, {
      description: true, excluded: article.quantity === 0,
    });
  }
  renderArticleEconomy(articleEconomy, economics?.articles.get(selectedArticle?.item.id));
}

function applyPlanFilter() {
  let hasResults = false;
  for (const group of planDetails.querySelectorAll('[data-plan-action]')) {
    const action = group.dataset.planAction;
    group.hidden = planFilter !== 'all' && action !== planFilter;
    if (!group.hidden) hasResults = true;
  }
  planFilterEmpty.hidden = planDetails.hidden || planFilter === 'all' || hasResults;
}

function hidePlan() {
  planDetails.hidden = true;
  planFilters.hidden = true;
  planFilterEmpty.hidden = true;
  retryPlan.hidden = true;
}

function showPriceFreshness() {
  clearTimeout(freshnessTimer);
  marketNoDate.hidden = lastMarketQuery !== undefined;
  marketDate.hidden = lastMarketQuery === undefined;
  if (lastMarketQuery !== undefined) {
    marketDate.dateTime = new Date(lastMarketQuery).toISOString();
    marketDate.textContent = marketDateFormat.format(lastMarketQuery);
  }
  const times = (marketLoad?.ids ?? []).map(id => priceTimes.get(id)).filter(time => time !== undefined);
  const remaining = times.length ? Math.min(...times) + PRICE_CACHE_MS - Date.now() : null;
  marketAge.hidden = remaining === null || remaining > 0;
  if (remaining > 0) freshnessTimer = setTimeout(showPriceFreshness, remaining);
}

function setMarketButton({ disabled, loading = false }) {
  refreshPrices.disabled = disabled;
  refreshPrices.setAttribute('aria-disabled', String(disabled || loading));
  refreshPrices.textContent = loading ? 'Actualizando…' : 'Actualizar precios';
}

async function loadMarket(force = false) {
  if (!planGraph) return;
  const ids = [...new Set([...reachableItems(marketArticles(), planGraph), ...planGraph.keys()])]
    .filter(tradable).sort((left, right) => left - right);
  const key = ids.join(',');
  if (marketLoad?.key === key && (marketLoad.loading
    || (!force && Date.now() - marketLoad.started < PRICE_CACHE_MS))) return;

  const load = { key, ids, started: Date.now(), loading: ids.length > 0 };
  marketLoad = load;
  setMarketButton({ disabled: !ids.length, loading: load.loading });
  showPriceFreshness();
  if (!ids.length) {
    marketStatus.textContent = 'El plan no tiene artículos o materiales que se puedan valorar en el Trading Post.';
    return;
  }
  marketStatus.textContent = 'Consultando precios del Trading Post…';
  try {
    const quotes = await api.getPriceSnapshot(ids, { force });
    if (marketLoad !== load) return;
    for (const { id, quote, fetchedAt } of quotes) {
      prices.set(id, quote);
      priceTimes.set(id, fetchedAt);
      lastMarketQuery = Math.max(lastMarketQuery ?? fetchedAt, fetchedAt);
    }
    marketStatus.textContent = 'Estimación con los precios del Trading Post. N/D indica un valor sin datos suficientes.';
  } catch (error) {
    if (marketLoad !== load) return;
    marketStatus.textContent = ids.some(id => prices.get(id))
      ? 'Falló la consulta. Los resultados disponibles usan precios de una consulta anterior.'
      : 'No se pudieron consultar los precios del Trading Post.';
    if (!(error instanceof Gw2ApiError)) console.error(error);
  }
  load.loading = false;
  setMarketButton({ disabled: false });
  showPriceFreshness();
  updatePlan({ loadPrices: false });
}

function clearEconomy(message) {
  activePlan = undefined;
  marketLoad = undefined;
  setMarketButton({ disabled: true });
  showPriceFreshness();
  marketStatus.textContent = message;
  renderEconomy();
}

function updatePlan({ loadPrices = true } = {}) {
  if (!planGraph) return;
  const inputs = marketArticles();
  const available = eligiblePrices();
  let optimized;
  let treeResult;
  try {
    optimized = optimizeAcquisition(inputs, planGraph, available, ACQUISITION_STRATEGY);
    const defaults = new Map(optimized.plan.manufacturing.map(step => [step.id, 'craft']));
    for (const material of optimized.plan.materials) {
      if (material.acquisition) defaults.set(material.id, material.acquisition);
    }
    treeResult = calculateFabricationTrees(inputs, planGraph, available, ACQUISITION_STRATEGY, defaults, knownItem);
  } catch (error) {
    hidePlan();
    planStatus.textContent = error.message;
    activePlan = undefined;
    renderEconomy();
    if (loadPrices) loadMarket();
    return;
  }
  const { plan, trees } = treeResult;
  for (const article of articles.values()) {
    article.tree = trees.get(article.item.id);
    if (!article.treeRow.hidden) refreshArticleTree(article);
  }
  if (!inputs.some(article => article.quantity > 0)) {
    hidePlan();
    planStatus.textContent = 'Indica una cantidad mayor que cero para calcular el plan.';
    clearEconomy('Indica una cantidad mayor que cero para estimar costes e ingresos.');
    if (loadPrices && articles.size) loadMarket();
    return;
  }
  activePlan = plan;
  renderEconomy();
  const materials = economics.materials.map(material => {
    const quote = material.type === 'Item' && material.unitCost !== null
      ? acquisitionQuote(available.get(material.id), material.acquisition ?? ACQUISITION_STRATEGY) : null;
    return { ...material, action: material.type === 'Item'
      ? material.acquisition ?? quote?.method ?? 'unpriced' : 'special' };
  });
  renderPlan(planDetails, plan, consolidateAcquiredMaterials(materials), materialFor);
  planDetails.hidden = false;
  planFilters.hidden = false;
  applyPlanFilter();
  retryPlan.hidden = !plan.unresolved.some(entry => ['lookup', 'missing-recipe'].includes(entry.reason));
  const partial = plan.unresolved.length > 0;
  if (partial) {
    planStatus.textContent = 'Plan parcial. Hay requisitos pendientes de resolver.';
  } else {
    planStatus.textContent = optimized.exhaustive ? '' : 'Sugerencias automáticas calculadas con búsqueda limitada.';
  }
  if (loadPrices) loadMarket();
}

async function refreshPlan(retryMissing = false) {
  const revision = ++planRevision;
  planGraph = undefined;
  hidePlan();
  if (!articles.size) {
    planStatus.textContent = 'Agrega un artículo para calcular el plan.';
    clearEconomy('Agrega un artículo para estimar costes e ingresos.');
    return;
  }
  planStatus.textContent = 'Resolviendo subrecetas…';
  clearEconomy('Esperando el plan de fabricación…');
  try {
    const selections = [...articles.values()].map(({ item, recipes, missingRecipes, selectedRecipeId, method, recipeError }) =>
      ({ item, recipes, missingRecipes, selectedRecipeId, method, recipeError }));
    const extraRecipes = new Map();
    for (const article of articles.values()) {
      for (const { id, recipeId } of article.branches.values()) {
        if (!recipeId) continue;
        if (!extraRecipes.has(id)) extraRecipes.set(id, new Set());
        extraRecipes.get(id).add(recipeId);
      }
    }
    const graph = await resolveRecipeGraph(selections, new Map(componentChoices),
      ids => api.getRecipeOptionsFor(ids, { retryMissing }), extraRecipes);
    if (revision !== planRevision) return;
    planGraph = graph;
    updatePlan();

    const unnamed = [...graph].filter(([id, entry]) =>
      entry.reason !== 'limit' && !knownItem(id)).map(([id]) => id);
    if (unnamed.length) {
      const names = await api.getItems(unnamed);
      if (revision !== planRevision) return;
      for (const item of names) {
        if (item) materialItems.set(item.id, item);
      }
      updatePlan();
    }
  } catch (error) {
    if (revision !== planRevision) return;
    if (planGraph) {
      planStatus.textContent += ' Algunos ingredientes se muestran por ID.';
    } else {
      planStatus.textContent = 'No se pudo resolver el plan de fabricación.';
      retryPlan.hidden = false;
      clearEconomy('El plan de fabricación todavía no está disponible.');
    }
    if (!(error instanceof Gw2ApiError)) console.error(error);
  }
}

function setDetailExpanded(article, expanded) {
  article.button.setAttribute('aria-expanded', String(expanded));
  const action = expanded ? 'Ocultar' : 'Ver';
  article.button.setAttribute('aria-label', !article.pending
    ? `${action} detalle de ${article.item.name}` : `${article.item.name}, datos pendientes`);
}

function selectArticle(article, { reveal = !articleDetail.hidden } = {}) {
  if (selectedArticle) setDetailExpanded(selectedArticle, false);
  selectedArticle = article;
  setDetailExpanded(article, reveal);
  document.querySelector('#recipe-item').textContent = article.item.name;
  const options = article.recipes.map(recipe => {
    const disciplines = recipe.disciplines.join(', ');
    const option = element('option', disciplines ? `#${recipe.id} · ${disciplines}` : `#${recipe.id}`);
    option.value = recipe.id;
    return option;
  });
  recipeSelect.replaceChildren(...options);
  recipeSelect.value = article.selectedRecipeId;
  articleDetail.hidden = !reveal;
  articleRecipe.hidden = !usesRecipe(article) || !article.recipes.length;
  const methodText = {
    instant: 'Comprar de inmediato al menor precio de venta.',
    order: 'Pedir al precio de la mayor orden de compra.',
    craft: article.recipes.length ? 'Craftear con la receta seleccionada.'
      : article.missingRecipes ? 'La receta está pendiente de recuperar.' : 'El artículo no tiene una receta pública compatible.',
  }[article.method];
  articleMethodInfo.textContent = !usesRecipe(article) && isBound(article.item.flags)
    ? 'El artículo está ligado y no se puede adquirir en el Trading Post.' : methodText;
  if (!articleRecipe.hidden) renderIngredients();
  renderArticleEconomy(articleEconomy, economics?.articles.get(article.item.id));
}

function removeArticle(article) {
  const order = [...articles.values()];
  const index = order.indexOf(article);
  const nearest = order[index + 1] ?? order[index - 1];
  articles.delete(article.item.id);
  article.row.remove();
  article.treeRow.remove();
  if (selectedArticle === article) {
    selectedArticle = undefined;
    if (nearest && !nearest.pending) selectArticle(nearest);
    else articleDetail.hidden = true;
  }
  document.querySelector('#items-empty').hidden = articles.size > 0;
  document.querySelector('#items-table').hidden = articles.size === 0;
  status.textContent = 'Artículo eliminado.';
  (nearest && !nearest.pending ? nearest.button : nearest?.quantityInput ?? input).focus();
  saveSelection();
  updateRestoreButton();
  refreshPlan();
}

function refreshArticleTree(article) {
  if (!planGraph) {
    article.treeContent.textContent = 'Consultando ingredientes…';
    return;
  }
  renderArticleTree(article, article.tree, materialFor, (node, field, value) => {
    article.branches.set(node.path, { ...article.branches.get(node.path), path: node.path, id: node.id, [field]: value });
    if (value === 'craft' || field === 'recipeId') article.openBranches.add(node.path);
    saveSelection();
    if (field === 'recipeId') refreshPlan();
    else updatePlan();
  });
}

function renderArticleControls(article) {
  const { button, item, methodInput, quantityInput, removeButton, pending, recipes } = article;
  button.disabled = pending;
  const arrow = element('span', '›');
  arrow.className = 'item-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  button.replaceChildren(renderItemName(document, item));
  if (!pending) button.append(arrow);
  else {
    const note = element('small', 'Datos pendientes');
    note.className = 'article-placeholder';
    button.append(note);
  }
  methodInput.disabled = pending;
  methodInput.hidden = pending || recipes.length > 0;
  article.treeToggle.hidden = pending || !usesRecipe(article);
  article.treeToggle.setAttribute('aria-label', `Árbol de fabricación de ${item.name}`);
  methodInput.setAttribute('aria-label', `Cómo obtener ${item.name}`);
  methodInput.value = article.method;
  for (const option of methodInput.options) {
    option.disabled = option.value === 'craft' ? !recipes.length : isBound(item.flags);
  }
  quantityInput.setAttribute('aria-label', `Cantidad de ${item.name}`);
  removeButton.setAttribute('aria-label', `Eliminar ${item.name}`);
  setDetailExpanded(article, false);
}

function addArticle(data, {
  materials = new Map(), materialsUnavailable = false, quantity: savedQuantity = 1, recipeId, method, pending = false,
  branches = [],
} = {}) {
  const row = element('tr');
  const name = element('th');
  name.scope = 'row';
  const button = element('button');
  button.type = 'button';
  button.className = 'item-button';
  button.setAttribute('aria-controls', 'recipe-detail');
  const methodInput = element('select');
  methodInput.className = 'article-method';
  for (const [value, label] of Object.entries(ARTICLE_METHODS)) {
    const option = element('option', label);
    option.value = value;
    methodInput.append(option);
  }
  const article = {
    ...data,
    materials,
    materialsUnavailable,
    selectedRecipeId: selectRecipe(data.recipes, recipeId ?? undefined)?.id
      ?? selectRecipe(data.recipes)?.id ?? recipeId ?? null,
    quantity: savedQuantity,
    method: data.recipes.length ? 'craft' : method ?? (isBound(data.item.flags) ? 'craft' : 'instant'),
    pending,
    branches: new Map(branches.map(branch => [branch.path, branch])),
    openBranches: new Set(),
    button,
    methodInput,
    row,
  };
  const treeToggle = element('button', 'Árbol de fabricación');
  treeToggle.type = 'button';
  treeToggle.className = 'article-tree-button';
  treeToggle.setAttribute('aria-expanded', 'false');
  const treeRow = element('tr');
  treeRow.className = 'article-tree-row';
  treeRow.hidden = true;
  const treeCell = element('td');
  treeCell.colSpan = 4;
  const treeContent = element('div');
  treeContent.id = `tree-${article.item.id}`;
  treeToggle.setAttribute('aria-controls', treeContent.id);
  treeCell.append(treeContent);
  treeRow.append(treeCell);
  Object.assign(article, { treeToggle, treeRow, treeContent });
  treeToggle.addEventListener('click', () => {
    treeRow.hidden = !treeRow.hidden;
    treeToggle.setAttribute('aria-expanded', String(!treeRow.hidden));
    if (!treeRow.hidden) refreshArticleTree(article);
  });
  const quantity = element('input');
  quantity.type = 'number';
  quantity.min = '0';
  quantity.max = String(MAX_ARTICLE_QUANTITY);
  quantity.step = '1';
  quantity.required = true;
  quantity.value = String(savedQuantity);
  quantity.className = 'quantity';
  quantity.setAttribute('aria-describedby', 'item-error');
  article.quantityInput = quantity;
  quantity.addEventListener('change', () => {
    const value = quantity.valueAsNumber;
    if (!quantity.validity.valid || !Number.isSafeInteger(value)) {
      errorMessage.textContent = `Introduce una cantidad entera entre 0 y ${MAX_ARTICLE_QUANTITY}.`;
      quantity.value = String(article.quantity);
      return;
    }
    errorMessage.textContent = '';
    article.quantity = value;
    saveSelection();
    updatePlan();
  });
  button.addEventListener('click', () => {
    const reveal = selectedArticle !== article || articleDetail.hidden;
    selectArticle(article, { reveal });
    if (reveal) articleDetailTitle.focus();
  });
  methodInput.addEventListener('change', () => {
    const usedRecipe = usesRecipe(article);
    article.method = methodInput.value;
    if (selectedArticle === article) selectArticle(article);
    saveSelection();
    if (usedRecipe !== usesRecipe(article)) refreshPlan();
    else updatePlan();
  });
  articles.set(data.item.id, article);
  name.append(button, treeToggle, methodInput);
  const quantityCell = element('td');
  quantityCell.append(quantity);
  const profitCell = element('td');
  profitCell.className = 'money item-profit';
  setProfit(profitCell, null, { description: true });
  article.profitCell = profitCell;
  const actions = element('td');
  const remove = element('button', '×');
  remove.type = 'button';
  remove.className = 'remove-item';
  remove.title = 'Eliminar artículo';
  remove.addEventListener('click', () => removeArticle(article));
  article.removeButton = remove;
  renderArticleControls(article);
  actions.append(remove);
  row.append(name, quantityCell, profitCell, actions);
  items.append(row, treeRow);
  document.querySelector('#items-empty').hidden = true;
  document.querySelector('#items-table').hidden = false;
  return article;
}

function needsArticleData(article) {
  return article.pending || (!article.recipes.length && article.missingRecipes);
}

function updateRestoreButton() {
  retryRestore.hidden = ![...articles.values()].some(needsArticleData);
  retryRestore.disabled = restoring;
}

async function loadIngredientNames(data) {
  const ids = data.flatMap(({ recipes }) => recipes.flatMap(recipe => recipe.ingredients))
    .filter(ingredient => ingredient.type === 'Item').map(ingredient => ingredient.id);
  const materials = new Map();
  try {
    for (const item of await api.getItems(ids)) {
      if (item) {
        materials.set(item.id, item);
        materialItems.set(item.id, item);
      }
    }
  } catch (error) {
    if (!(error instanceof Gw2ApiError)) throw error;
  }
  return { materials, materialsUnavailable: ids.some(id => !materials.has(id)) };
}

async function restoreArticles() {
  const pending = [...articles.values()].filter(needsArticleData);
  if (restoring || !pending.length) return;
  restoring = true;
  updateRestoreButton();
  storageStatus.textContent = 'Recuperando datos de los artículos guardados…';
  try {
    const restored = await api.getCraftingItems(pending.map(article => article.item.id), {
      allowWithoutRecipe: true, retryMissing: true,
    });
    const successful = pending.filter(article => !restored.get(article.item.id).error);
    const { materials } = await loadIngredientNames(successful.map(article => restored.get(article.item.id)));
    for (const article of successful) {
      if (articles.get(article.item.id) !== article) continue;
      const data = restored.get(article.item.id);
      const chosen = selectRecipe(data.recipes, article.selectedRecipeId ?? undefined) ?? selectRecipe(data.recipes);
      Object.assign(article, data, {
        pending: false,
        method: data.recipes.length ? 'craft' : article.method,
        selectedRecipeId: chosen?.id ?? article.selectedRecipeId,
        materials,
        materialsUnavailable: data.recipes.some(recipe => recipe.ingredients
          .some(ingredient => ingredient.type === 'Item' && !materials.has(ingredient.id))),
      });
      renderArticleControls(article);
      if (selectedArticle === article) selectArticle(article);
    }
    const missing = [...articles.values()].filter(needsArticleData).length;
    storageStatus.textContent = missing ? 'Algunos artículos guardados siguen pendientes de recuperar.' : '';
  } catch (error) {
    storageStatus.textContent = 'No se pudieron consultar los artículos guardados. La selección sigue disponible.';
    if (!(error instanceof Gw2ApiError)) console.error(error);
  } finally {
    restoring = false;
    updateRestoreButton();
    refreshPlan();
  }
}

function setPlanFilter(action) {
  planFilter = action;
  for (const button of planFilters.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.action === action));
  }
  applyPlanFilter();
}

function restoreSelection() {
  const { state, issue } = storage.load();
  if (issue) {
    storageStatus.textContent = {
      unavailable: 'El almacenamiento local no está disponible en este navegador.',
      unsupported: 'La selección guardada pertenece a una versión más reciente.',
      invalid: 'No se pudieron recuperar algunos ajustes guardados.',
    }[issue];
  }
  sale.value = state.preferences.sale;
  setPlanFilter(state.preferences.filter);
  for (const { id, recipeId } of state.components) componentChoices.set(id, recipeId);
  for (const { id, quantity, recipeId, method, branches } of state.articles) {
    addArticle({ item: { id, name: `Artículo #${id}`, flags: [] }, recipes: [], missingRecipes: true },
      { quantity, recipeId, method, branches, pending: true });
  }
  if (state.articles.length) restoreArticles();
}

recipeSelect.addEventListener('change', () => {
  selectedArticle.selectedRecipeId = Number(recipeSelect.value);
  saveSelection();
  renderIngredients();
  refreshPlan();
});

retryPlan.addEventListener('click', () => {
  if ([...articles.values()].some(article => usesRecipe(article) && needsArticleData(article))) restoreArticles();
  else refreshPlan(true);
});
retryRestore.addEventListener('click', restoreArticles);
refreshPrices.addEventListener('click', () => {
  if (refreshPrices.getAttribute('aria-disabled') !== 'true') loadMarket(true);
});
sale.addEventListener('change', () => {
  saveSelection();
  renderEconomy();
});
planFilters.addEventListener('click', event => {
  const filter = event.target.closest('button[data-action]');
  if (!filter) return;
  setPlanFilter(filter.dataset.action);
  saveSelection();
});

input.addEventListener('input', () => {
  input.removeAttribute('aria-invalid');
  errorMessage.textContent = '';
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (isLoading) return;
  errorMessage.textContent = '';
  status.textContent = '';
  input.removeAttribute('aria-invalid');

  let id;
  try {
    id = parseItemId(input.value);
  } catch (error) {
    input.setAttribute('aria-invalid', 'true');
    errorMessage.textContent = error.message;
    input.focus();
    return;
  }

  const existing = articles.get(id);
  if (existing) {
    if (!existing.pending) selectArticle(existing);
    if (existing.quantity >= MAX_ARTICLE_QUANTITY) {
      errorMessage.textContent = `El artículo ya tiene la cantidad máxima de ${MAX_ARTICLE_QUANTITY}.`;
      return;
    }
    existing.quantity += 1;
    existing.quantityInput.value = String(existing.quantity);
    saveSelection();
    status.textContent = 'Cantidad incrementada.';
    updatePlan();
    return;
  }

  isLoading = true;
  submitButton.disabled = true;
  submitButton.textContent = 'Agregando…';
  input.readOnly = true;
  status.textContent = 'Consultando la API de Guild Wars 2…';
  try {
    const data = await api.getCraftingItem(id, { allowWithoutRecipe: true });
    if (isBound(data.item.flags) && !data.recipes.length && !data.missingRecipes) {
      throw new Gw2ApiError('no-acquisition', `${data.item.name} está ligado y no tiene una receta pública compatible.`);
    }
    const ingredientDetails = await loadIngredientNames([data]);
    selectArticle(addArticle(data, ingredientDetails));
    updateRestoreButton();
    saveSelection();
    refreshPlan();
    input.value = '';
    status.textContent = 'Artículo agregado.';
    input.focus();
  } catch (error) {
    status.textContent = '';
    if (error instanceof Gw2ApiError) {
      errorMessage.textContent = error.message;
    } else {
      console.error(error);
      errorMessage.textContent = 'Ocurrió un error al consultar el artículo.';
    }
  } finally {
    input.readOnly = false;
    submitButton.disabled = false;
    submitButton.textContent = 'Agregar artículo';
    isLoading = false;
  }
});

restoreSelection();
