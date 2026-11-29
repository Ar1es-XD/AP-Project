import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  LockedError,
  UnprocessableEntityError,
  ServiceUnavailableError,
} from '../src/lib/errors.js';

test('AppError sets default properties correctly', () => {
  const err = new AppError('Something broke', 500, 'Internal_Error', { foo: 'bar' });
  assert.equal(err.message, 'Something broke');
  assert.equal(err.statusCode, 500);
  assert.equal(err.code, 'Internal_Error');
  assert.deepEqual(err.details, { foo: 'bar' });
  assert.equal(err.isOperational, true);
});

test('BadRequestError sets 400 and Bad_Request code', () => {
  const err = new BadRequestError('Invalid payload', [{ field: 'email', msg: 'required' }]);
  assert.equal(err.statusCode, 400);
  assert.equal(err.code, 'Bad_Request');
  assert.equal(err.message, 'Invalid payload');
  assert.equal(err.details.length, 1);
});

test('UnauthorizedError sets 401 and Unauthorized code', () => {
  const err = new UnauthorizedError();
  assert.equal(err.statusCode, 401);
  assert.equal(err.code, 'Unauthorized');
});

test('ForbiddenError sets 403 and Forbidden code', () => {
  const err = new ForbiddenError('No permission');
  assert.equal(err.statusCode, 403);
  assert.equal(err.code, 'Forbidden');
});

test('NotFoundError sets 404 and Not_Found code', () => {
  const err = new NotFoundError('Bed not found');
  assert.equal(err.statusCode, 404);
  assert.equal(err.code, 'Not_Found');
});

test('ConflictError sets 409 and Conflict code', () => {
  const err = new ConflictError('Concurrent edit');
  assert.equal(err.statusCode, 409);
  assert.equal(err.code, 'Conflict');
});

test('LockedError sets 423 and Account_Locked code', () => {
  const err = new LockedError('Account locked for 15 minutes');
  assert.equal(err.statusCode, 423);
  assert.equal(err.code, 'Account_Locked');
});

test('UnprocessableEntityError sets 422 and Unprocessable_Entity code', () => {
  const err = new UnprocessableEntityError('Payload hash mismatch');
  assert.equal(err.statusCode, 422);
  assert.equal(err.code, 'Unprocessable_Entity');
});

test('ServiceUnavailableError sets 503 and Service_Unavailable code', () => {
  const err = new ServiceUnavailableError();
  assert.equal(err.statusCode, 503);
  assert.equal(err.code, 'Service_Unavailable');
});
