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

test('generateUHID produces distinct identifiers across calls', async () => {
  const hospitalId = '11111111-1111-1111-1111-111111111111';
  const mockClient = {
    async query() {
      return { rows: [] };
    },
  };

  const uhids = new Set();
  for (let i = 0; i < 20; i++) {
    const u = await generateUHID(hospitalId, mockClient);
    uhids.add(u);
  }
  assert.equal(uhids.size, 20);
});
