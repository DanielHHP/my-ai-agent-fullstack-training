export function roundCurrency(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function percentageDiscount(amount, percent) {
  return roundCurrency(amount * (1 - percent / 100));
}

export function calculateTax(amount, rate) {
  return roundCurrency(amount * rate);
}

