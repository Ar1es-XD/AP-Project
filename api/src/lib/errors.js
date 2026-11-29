/**
 * Standard HTTP Error Classes for Hospital Operations API.
 * Follows consistent error JSON contract: { error: { code, message, details? } }
 */

export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'Internal_Error', details = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad Request', details = null) {
    super(message, 400, 'Bad_Request', details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized: Authentication required', details = null) {
    super(message, 401, 'Unauthorized', details);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden: Access denied', details = null) {
    super(message, 403, 'Forbidden', details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found', details = null) {
    super(message, 404, 'Not_Found', details);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict', details = null) {
    super(message, 409, 'Conflict', details);
  }
}

export class UnprocessableEntityError extends AppError {
  constructor(message = 'Unprocessable Entity: Validation or payload mismatch', details = null) {
    super(message, 422, 'Unprocessable_Entity', details);
  }
}

export class LockedError extends AppError {
  constructor(message = 'Account locked due to consecutive failed logins', details = null) {
    super(message, 423, 'Account_Locked', details);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Service temporarily unavailable', details = null) {
    super(message, 503, 'Service_Unavailable', details);
  }
}
