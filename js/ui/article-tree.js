import { ARTICLE_METHODS } from '../core/article-method.js';
import { renderItemName } from './item-name.js';

const statusText = { unpriced: 'Sin cotización disponible', special: 'Requisito especial' };

export function renderArticleTree(article, root, materialFor, onChange) {
  const container = article.treeContent;
  const document = container.ownerDocument;
  const focused = container.contains(document.activeElement) ? document.activeElement.dataset : {};
  let nextFocus;
  function rememberFocus(control, path, field, option = '') {
    control.dataset.path = path;
    control.dataset.field = field;
    control.dataset.option = option;
    if (focused.path === path && focused.field === field && focused.option === option) nextFocus = control;
  }

  function recipeSelect(node, name) {
    const input = document.createElement('select');
    input.setAttribute('aria-label', `Receta de ${name}`);
    rememberFocus(input, node.path, 'recipeId');
    for (const recipe of node.recipes) {
      const option = document.createElement('option');
      option.value = recipe.id;
      option.textContent = `#${recipe.id} · ${recipe.disciplines.join(', ')}`;
      input.append(option);
    }
    input.value = node.recipe?.id;
    input.addEventListener('change', () => onChange(node, 'recipeId', Number(input.value)));
    return input;
  }

  function renderMethods(node, name, controls) {
    const [onlyMethod] = node.methods;
    if (!onlyMethod) {
      const status = document.createElement('small');
      status.textContent = statusText[node.method] ?? 'Adquisición pendiente';
      controls.append(status);
      return;
    }

    const available = node.methods.includes(node.method);
    if (node.methods.length === 1) {
      const text = document.createElement('span');
      text.className = 'tree-method-text';
      text.textContent = ARTICLE_METHODS[onlyMethod];
      controls.append(text);
      if (!available) {
        const use = document.createElement('button');
        use.type = 'button';
        use.className = 'tree-method-recovery';
        use.textContent = 'Usar este método';
        use.setAttribute('aria-label', `Usar ${ARTICLE_METHODS[onlyMethod]} para ${name}`);
        use.addEventListener('click', () => onChange(node, 'method', onlyMethod));
        controls.append(use);
      }
    } else {
      const group = document.createElement('fieldset');
      group.className = 'tree-methods';
      const legend = document.createElement('legend');
      legend.className = 'visually-hidden';
      legend.textContent = `Cómo obtener ${name}`;
      group.append(legend);
      for (const method of node.methods) {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = `method-${article.item.id}-${node.path}`;
        input.value = method;
        input.checked = method === node.method;
        rememberFocus(input, node.path, 'method', method);
        input.addEventListener('change', () => onChange(node, 'method', method));
        label.append(input, ARTICLE_METHODS[method]);
        group.append(label);
      }
      controls.append(group);
    }
    if (!available) {
      const status = document.createElement('small');
      status.className = 'tree-method-status';
      status.textContent = statusText[node.method] ?? 'Elección guardada no disponible';
      controls.append(status);
    }
  }

  function renderNodes(nodes) {
    const list = document.createElement('ul');
    list.className = 'tree-list';
    for (const node of nodes) {
      const row = document.createElement('li');
      const line = document.createElement('div');
      line.className = 'tree-node';
      const material = materialFor(node.type, node.id);
      const { name } = material;
      const label = document.createElement('span');
      label.className = 'tree-name';
      label.append(renderItemName(document, material));
      const amount = document.createElement('small');
      amount.className = 'recipe-requirements';
      amount.textContent = `× ${node.quantity.toLocaleString('es')}`
        + (node.method === 'craft' && node.quantity && !node.batches && node.children.length ? ' · lote compartido' : '');
      label.append(amount);
      if (node.children.length) {
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'tree-toggle';
        toggle.setAttribute('aria-label', `Ingredientes de ${name}`);
        rememberFocus(toggle, node.path, 'toggle');
        const opened = article.openBranches.has(node.path);
        toggle.setAttribute('aria-expanded', String(opened));
        toggle.textContent = opened ? '−' : '+';
        const branch = renderNodes(node.children);
        branch.hidden = !opened;
        toggle.addEventListener('click', () => {
          const expand = branch.hidden;
          branch.hidden = !expand;
          toggle.setAttribute('aria-expanded', String(expand));
          toggle.textContent = expand ? '−' : '+';
          if (expand) article.openBranches.add(node.path);
          else article.openBranches.delete(node.path);
        });
        line.append(toggle);
        row.append(line, branch);
      } else row.append(line);
      line.append(label);
      const controls = document.createElement('div');
      controls.className = 'tree-controls';
      renderMethods(node, name, controls);
      if (node.method === 'craft' && node.recipes.length > 1) {
        controls.append(recipeSelect(node, name));
      }
      line.append(controls);
      list.append(row);
    }
    return list;
  }

  if (root?.children.length) container.replaceChildren(renderNodes(root.children));
  else container.textContent = root ? 'Los ingredientes de esta receta están pendientes.' : 'Este artículo se obtiene en el Trading Post.';
  nextFocus?.focus({ preventScroll: true });
}
