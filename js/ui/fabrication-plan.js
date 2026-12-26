import { renderMoney } from './money.js';
import { renderItemName } from './item-name.js';

const ingredientTypes = { Item: 'Objeto', Currency: 'Moneda', GuildUpgrade: 'Mejora de clan' };

export function ingredientLabel(type, id) {
  return `${Object.hasOwn(ingredientTypes, type) ? ingredientTypes[type] : type} #${id}`;
}

function table(document, action, label, headings, rows) {
  const container = document.createElement('section');
  container.dataset.planAction = action;
  const title = document.createElement('h3');
  title.className = 'plan-group';
  title.textContent = label;
  const grid = document.createElement('table');
  grid.setAttribute('aria-label', label);
  const header = grid.createTHead().insertRow();
  for (const heading of headings) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = heading;
    header.append(cell);
  }
  const body = grid.createTBody();
  for (const [name, ...counts] of rows) {
    const row = body.insertRow();
    const rowHeader = document.createElement('th');
    rowHeader.scope = 'row';
    rowHeader.append(name);
    row.append(rowHeader);
    for (const value of counts) {
      row.insertCell().append(typeof value === 'number' ? value.toLocaleString('es') : value);
    }
  }
  container.append(title, grid);
  return container;
}

function issueList(document, unresolved, materialFor) {
  const reasons = {
    limit: 'se alcanzó el límite de consultas de subrecetas',
    lookup: 'no se pudo consultar su receta',
    'missing-recipe': 'faltan datos de la receta',
  };
  const list = document.createElement('ul');
  list.className = 'plan-issues';
  for (const { id, quantity, reason, path } of unresolved) {
    const issue = document.createElement('li');
    const detail = reason === 'cycle'
      ? `dependencia circular (${path.map(value => materialFor('Item', value).name).join(' → ')})`
      : reasons[reason];
    issue.append(renderItemName(document, materialFor('Item', id)), ` × ${quantity.toLocaleString('es')}: ${detail}.`);
    list.append(issue);
  }
  return list;
}

function withDetail(document, content, detail) {
  const fragment = document.createDocumentFragment();
  fragment.append(content);
  if (detail) {
    const small = document.createElement('small');
    small.className = 'recipe-requirements';
    small.append(detail);
    fragment.append(small);
  }
  return fragment;
}

const actionGroups = [
  ['instant', 'Comprar de inmediato'],
  ['order', 'Pedir por orden de compra'],
  ['unpriced', 'Materiales sin precio'],
  ['special', 'Requisitos especiales'],
];

export function renderPlan(container, plan, materials, materialFor) {
  const document = container.ownerDocument;
  const content = document.createDocumentFragment();
  if (plan.unresolved.length) content.append(issueList(document, plan.unresolved, materialFor));
  for (const [action, label] of actionGroups) {
    const group = materials.filter(material => material.action === action);
    if (!group.length) continue;
    const priced = action !== 'special';
    const headings = priced ? ['Material', 'Cantidad', 'Coste total'] : ['Material', 'Cantidad'];
    const rows = group.map(({ type, id, quantity, cost, unitCost, principal }) => {
      const label = renderItemName(document, materialFor(type, id));
      const cells = [principal ? withDetail(document, label, 'Artículo principal') : label, quantity];
      if (priced) {
        const detail = unitCost === null ? '' : document.createDocumentFragment();
        if (detail) detail.append(renderMoney(document, unitCost), ' / u.');
        cells.push(withDetail(document, renderMoney(document, cost), detail));
      }
      return cells;
    });
    content.append(table(document, action, label, headings, rows));
  }
  if (plan.manufacturing.length) {
    const grouped = new Map();
    for (const step of plan.manufacturing) {
      const totals = grouped.get(step.id) ?? { batches: 0, produced: 0, surplus: 0, recipes: new Map() };
      totals.batches += step.batches;
      totals.produced += step.produced;
      totals.surplus += step.surplus;
      totals.recipes.set(step.recipe.id, step.recipe);
      grouped.set(step.id, totals);
    }
    const rows = [...grouped].map(([id, { recipes, batches, produced, surplus }]) => {
      const requirements = [...recipes.values()].map(recipe => [
        `#${recipe.id}`,
        recipe.disciplines.length && `${recipe.disciplines.join(', ')} · Nivel ${recipe.minRating}`,
        recipe.flags.includes('LearnedFromItem') && 'Requiere aprender la receta',
      ].filter(Boolean).join(' · ')).join(' / ');
      const batchCount = `${batches.toLocaleString('es')} ${batches === 1 ? 'lote' : 'lotes'}`;
      return [
        withDetail(document, renderItemName(document, materialFor('Item', id)), requirements),
        withDetail(document, produced.toLocaleString('es'), batchCount),
        surplus,
      ];
    });
    content.append(table(document, 'craft', 'Fabricar', ['Artículo', 'Producir', 'Excedente'], rows));
  }

  container.replaceChildren(content);
}
