import 'dotenv/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/lib/db.js';
import jwt from 'jsonwebtoken';
import { hashPassword } from '../src/services/auth.service.js';
import { authGuard, requireRole, requireHospital } from '../src/middleware/auth.js';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-key-must-be-long-enough-32-chars';

test('hashPassword produces a valid Argon2id hash verifiable by argon2', async () => {
  const plain = 'SecretHospitalPass123!';
  const hash = await hashPassword(plain);
  assert.ok(hash.startsWith('$argon2id$'));
});

test('authGuard rejects missing authorization header', () => {
  const req = { headers: {} };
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

  authGuard(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(status, 401);
  assert.equal(jsonBody.error.code, 'Unauthorized');
});

test('authGuard rejects malformed token', () => {
  const req = { headers: { authorization: 'Bearer invalid.jwt.token' } };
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

  authGuard(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(status, 401);
  assert.equal(jsonBody.error.code, 'Invalid_Token');
});

test('authGuard accepts valid JWT and attaches user context to request', async t => {
  t.mock.method(pool, 'query', async () => ({rows: [{token_version: 2, roles: ['DOCTOR']}]}));
  const payload = {
    tokenVersion: 2,
    userId: '11111111-1111-1111-1111-111111111111',
    email: 'doctor@metro.org',
    fullName: 'Dr. Gregory House',
    hospitalId: '22222222-2222-2222-2222-222222222222',
    roles: ['DOCTOR'],
    departmentId: '33333333-3333-3333-3333-333333333333',
  };
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '15m' });

  const req = { headers: { authorization: `Bearer ${token}` } };
  const res = {};
  let nextCalled = false;

  await authGuard(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.user.userId, payload.userId);
  assert.equal(req.user.email, payload.email);
  assert.deepEqual(req.user.roles, ['DOCTOR']);
});

test('requireRole allows request when user has authorized role', () => {
  const middleware = requireRole('DOCTOR', 'NURSE');
  const req = { user: { roles: ['DOCTOR'] } };
  let nextCalled = false;

  middleware(req, {}, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
});

test('requireRole rejects request when user lacks required role', () => {
  const middleware = requireRole('HOSPITAL_ADMIN');
  const req = { user: { roles: ['DOCTOR', 'NURSE'] } };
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

  middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(status, 403);
  assert.equal(jsonBody.error.code, 'Forbidden');
});

test('requireHospital enforces tenant isolation across different hospitals', () => {
  const req = {
    user: { hospitalId: 'hospital-A', roles: ['DOCTOR'] },
    params: { hospitalId: 'hospital-B' },
  };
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

  requireHospital(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(status, 403);
  assert.equal(jsonBody.error.code, 'Cross_Hospital_Forbidden');
});

test('requireHospital permits cross-hospital access for CITY_VIEWER role', () => {
  const req = {
    user: { hospitalId: 'hospital-A', roles: ['CITY_VIEWER'] },
    params: { hospitalId: 'hospital-B' },
  };
  let nextCalled = false;

  requireHospital(req, {}, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
});
