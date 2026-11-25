# Order Pipeline Demo

This deliberately small Node.js project is used to generate a multi-step Pi Trace for
acceptance. The test suite contains one intentional pricing bug.

## Structure

- `src/order-pipeline.js`: order calculation flow.
- `src/price-rules.js`: rounding, discount, and tax helpers.
- `test/order-pipeline.test.js`: passing and failing scenarios.
- `fixtures/orders.json`: input orders and member tiers.

## Run

```bash
npm test
```

Expected behavior:

- The basic-member order passes.
- The gold-member order fails because the discount is calculated as a flat amount.
