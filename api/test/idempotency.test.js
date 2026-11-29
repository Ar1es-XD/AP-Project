import test from 'node:test';
import assert from 'node:assert/strict';
import { idempotencyGuard } from '../src/middleware/idempotency.js';

for (const key of [undefined, 'not-a-valid-uuid']) test(`idempotencyGuard rejects ${key} with 400`, async () => {
  const guard = idempotencyGuard();
  const req = { headers: { 'idempotency-key': key } };
  let status = null;
  let jsonBody = null;
  const res = {
    status(s) {
      status = s;
      return this;
    },
    json(b) {
      jsonBody = b;
    },
  };
  let nextCalled = false;

  await guard(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(status, 400);
  assert.equal(jsonBody.error.code, 'Invalid_Idempotency_Key');
});
