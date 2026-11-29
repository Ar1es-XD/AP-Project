import test from 'node:test';
import assert from 'node:assert/strict';
import { idempotencyGuard } from '../src/middleware/idempotency.js';

test('idempotencyGuard passes through when no Idempotency-Key header is provided', async () => {
  const guard = idempotencyGuard();
  const req = { headers: {} };
  let nextCalled = false;

  await guard(req, {}, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
});

test('idempotencyGuard rejects malformed non-UUID idempotency keys with 400 Bad Request', async () => {
  const guard = idempotencyGuard();
  const req = { headers: { 'idempotency-key': 'not-a-valid-uuid' } };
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
