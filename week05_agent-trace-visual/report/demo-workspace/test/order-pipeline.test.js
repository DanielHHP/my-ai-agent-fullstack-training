import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { calculateOrder } from '../src/order-pipeline.js';

const fixtureUrl = new URL('../fixtures/orders.json', import.meta.url);
const fixture = JSON.parse(await readFile(fixtureUrl, 'utf8'));

test('basic member pays subtotal plus tax', () => {
  const order = fixture.orders.basic;
  const result = calculateOrder(
    order.items,
    fixture.members.basic,
    order.taxRate
  );

  assert.deepEqual(result, {
    subtotal: 120,
    discounted: 120,
    tax: 9.6,
    total: 129.6
  });
});

test('gold member receives fifteen percent discount', () => {
  const order = fixture.orders.gold;
  const result = calculateOrder(
    order.items,
    fixture.members.gold,
    order.taxRate
  );

  assert.deepEqual(result, {
    subtotal: 200,
    discounted: 170,
    tax: 13.6,
    total: 183.6
  });
});

test('calculation does not mutate fixture items', () => {
  const order = fixture.orders.gold;
  const snapshot = structuredClone(order.items);

  calculateOrder(order.items, fixture.members.gold, order.taxRate);

  assert.deepEqual(order.items, snapshot);
});

