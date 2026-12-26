import { renderMoney } from './money.js';

function formatRoi(points) {
  if (points === null) return 'N/D';
  const absolute = points < 0n ? -points : points;
  const sign = points < 0n ? '−' : points > 0n ? '+' : '';
  return `${sign}${(absolute / 100n).toLocaleString('es')},${String(absolute % 100n).padStart(2, '0')} %`;
}

export function setProfit(node, amount, { description = false, excluded = false } = {}) {
  node.replaceChildren(renderMoney(node.ownerDocument, amount, true));
  node.classList.toggle('gain', amount !== null && amount > 0n);
  node.classList.toggle('loss', amount !== null && amount < 0n);
  if (description) {
    const label = node.ownerDocument.createElement('small');
    label.className = 'profit-state';
    label.textContent = excluded ? 'Excluido' : amount === null ? 'Sin estimación'
      : amount > 0n ? 'Ganancia' : amount < 0n ? 'Pérdida' : 'En equilibrio';
    node.append(label);
  }
}

function showValues(container, values) {
  const document = container.ownerDocument;
  const fields = values.map(([label, content, emphasis]) => {
    const field = document.createElement('div');
    if (emphasis) field.className = 'metric-primary';
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    value.append(content);
    field.append(term, value);
    return field;
  });
  container.replaceChildren(...fields);
}

export function renderSummary(container, summary) {
  container.hidden = !summary;
  if (!summary) return;
  const money = amount => renderMoney(container.ownerDocument, amount);
  showValues(container, [
    ['Beneficio neto', '', true],
    ['Coste total', money(summary.cost)],
    ['Ingreso neto', money(summary.net)],
    ['ROI', formatRoi(summary.roi)],
    ['Ingreso bruto', money(summary.gross)],
    ['Comisiones', money(summary.fees)],
  ]);
  setProfit(container.firstElementChild.lastElementChild, summary.profit);
}

export function renderArticleEconomy(container, article) {
  container.hidden = !article;
  if (!article) return;
  const count = amount => amount === null ? 'N/D' : amount.toLocaleString('es');
  const money = amount => renderMoney(container.ownerDocument, amount);
  showValues(container, [
    ['Beneficio neto', '', true],
    ['ROI', formatRoi(article.roi)],
    ['Equilibrio por unidad', money(article.breakEven)],
    ['Cantidad a vender', count(article.quantity)],
    ...(article.method === 'craft' ? [
      ['Producción en el plan', count(article.produced)],
      ['Excedente del plan', count(article.surplus)],
    ] : []),
    [article.method === 'craft' ? 'Coste atribuido' : 'Coste de adquisición', money(article.cost)],
    ...(article.cost === null && article.knownCost > 0n ? [['Subtotal con precio', money(article.knownCost)]] : []),
    ['Coste por unidad solicitada', money(article.unitCost)],
    ['Precio de venta unitario', money(article.unitPrice)],
    ['Ingreso bruto', money(article.gross)],
    ['Comisión de publicación', money(article.listing)],
    ['Comisión de transacción', money(article.exchange)],
    ['Ingreso neto', money(article.net)],
  ]);
  setProfit(container.firstElementChild.lastElementChild, article.profit);
}
