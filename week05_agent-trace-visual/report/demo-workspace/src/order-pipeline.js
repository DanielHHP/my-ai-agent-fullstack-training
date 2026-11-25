import {
  calculateTax,
  percentageDiscount,
  roundCurrency
} from './price-rules.js';

export function calculateSubtotal(items) {
  return roundCurrency(
    items.reduce(
      (total, item) => total + item.unitPrice * item.quantity,
      0
    )
  );
}

export function calculateOrder(items, member, taxRate) {
  const subtotal = calculateSubtotal(items);
  const discounted =
    member?.tier === 'gold'
      ? roundCurrency(subtotal - 15)
      : percentageDiscount(subtotal, 0);
  const tax = calculateTax(discounted, taxRate);

  return {
    subtotal,
    discounted,
    tax,
    total: roundCurrency(discounted + tax)
  };
}

