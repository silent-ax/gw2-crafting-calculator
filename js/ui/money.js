const coins = [
  ['oro', 'gold-coin.png'],
  ['plata', 'silver-coin.png'],
  ['cobre', 'copper-coin.png'],
];

export function moneyParts(copper, signed = false) {
  if (copper === null) return null;
  const absolute = copper < 0n ? -copper : copper;
  const sign = copper < 0n ? '−' : signed && copper > 0n ? '+' : '';
  const gold = absolute / 10_000n;
  const silver = (absolute / 100n) % 100n;
  const values = [gold, silver, absolute % 100n];
  const first = gold > 0n ? 0 : silver > 0n ? 1 : 2;
  return {
    sign,
    denominations: coins.slice(first).map(([label, file], index) => ({
      label, file, quantity: values[index + first],
    })),
  };
}

export function renderMoney(document, copper, signed = false) {
  const money = moneyParts(copper, signed);
  if (!money) return document.createTextNode('N/D');
  const amount = document.createElement('span');
  amount.className = 'coin-amount';
  for (const [index, { label, file, quantity }] of money.denominations.entries()) {
    const part = document.createElement('span');
    part.className = 'coin-part';
    const number = document.createElement('span');
    number.textContent = (index === 0 ? money.sign : '') + quantity.toLocaleString('es');
    const icon = document.createElement('img');
    icon.src = new URL(`../../assets/img/${file}`, import.meta.url).href;
    icon.alt = label;
    icon.width = 14;
    icon.height = 14;
    part.append(number, ' ', icon);
    if (index) amount.append(' ');
    amount.append(part);
  }
  return amount;
}
