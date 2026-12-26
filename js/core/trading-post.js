const STACK_SIZE = 250n;

export function marketPrice(quote, side) {
  const order = quote?.[side];
  return Number.isSafeInteger(order?.unitPrice) && order.unitPrice > 0
    && Number.isSafeInteger(order.quantity) && order.quantity > 0
    ? BigInt(order.unitPrice) : null;
}

export function acquisitionQuote(quote, strategy) {
  const instant = marketPrice(quote, 'sells');
  const order = marketPrice(quote, 'buys');
  const method = strategy === 'auto'
    ? (order !== null && (instant === null || order < instant) ? 'order' : 'instant')
    : strategy;
  const unitPrice = method === 'order' ? order : instant;
  return unitPrice === null ? null : { method, unitPrice };
}

function fee(gross, divisor) {
  if (gross === 0n) return 0n;
  const rounded = (gross + divisor / 2n) / divisor;
  return rounded > 0n ? rounded : 1n;
}

export function saleProceeds(unitPrice, quantity) {
  const units = BigInt(quantity);
  const stacks = units / STACK_SIZE;
  const stackGross = unitPrice * STACK_SIZE;
  const remainderGross = unitPrice * (units % STACK_SIZE);
  const gross = unitPrice * units;
  const listing = stacks * fee(stackGross, 20n) + fee(remainderGross, 20n);
  const exchange = stacks * fee(stackGross, 10n) + fee(remainderGross, 10n);
  return { gross, listing, exchange, net: gross - listing - exchange };
}

export function breakEvenPrice(cost, quantity) {
  if (cost === null || quantity === 0) return null;
  let low = 1n;
  // The upper bound covers both the percentage fees and the one-copper minima.
  let high = cost * 2n + 2n;
  while (low < high) {
    const middle = (low + high) / 2n;
    if (saleProceeds(middle, quantity).net >= cost) high = middle;
    else low = middle + 1n;
  }
  return low;
}
