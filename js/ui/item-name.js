export function renderItemName(document, item) {
  const label = document.createElement('span');
  label.className = 'item-name';
  if (item.icon) {
    const icon = document.createElement('img');
    icon.alt = '';
    icon.width = 32;
    icon.height = 32;
    icon.loading = 'lazy';
    icon.addEventListener('error', () => icon.remove(), { once: true });
    icon.src = item.icon;
    label.append(icon);
  }
  const name = document.createElement('span');
  name.textContent = item.name;
  label.append(name);
  return label;
}
