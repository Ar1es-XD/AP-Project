import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateUHID } from '../src/services/patient.service.js';

test('generateUHID produces formatted identifier with date prefix', async () => {
  const hospitalId = '11111111-1111-1111-1111-111111111111';
  // Mock client where query returns no collisions
  const mockClient = {
    async query() {
      return { rows: [] };
    },
  };

  const uhid = await generateUHID(hospitalId, mockClient);
  const regex = /^UHID-\d{8}-[0-9A-F]{4,}$/;
  assert.match(uhid, regex);
});

test('generateUHID retries an existing identifier', async t => {
  const bytes = ['aa11', 'bb22'];
  t.mock.method(crypto, 'randomBytes', () => Buffer.from(bytes.shift(), 'hex'));
  const checked = [];
  const client = { async query(sql, [hospital, candidate]) {
    checked.push(candidate);
    return { rows: candidate.endsWith('-AA11') ? [{}] : [] };
  }};
  const result = await generateUHID('hospital', client);
  assert.equal(checked.length, 2);
  assert.match(checked[0], /-AA11$/);
  assert.match(result, /-BB22$/);
  assert.equal(result, checked[1]);
});
