import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

/**
 * Centralized JSON error handling middleware.
 * Enforces uniform error schema: { error: { code, message, details? } }
 */
export function errorHandler(err, req, res, next) {
  // If response headers already sent, delegate to default Express handler
  if (res.headersSent) {
    return next(err);
  }

  // 1. Zod schema validation errors
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
      code: issue.code,
    }));
    return res.status(400).json({
      error: {
        code: 'Validation_Error',
        message: 'Invalid request payload or query parameters',
        details,
      },
    });
  }

  // 2. Custom AppError instances (BadRequest, Unauthorized, Forbidden, NotFound, Conflict, Locked, etc.)
  if (err instanceof AppError) {
    const response = {
      error: {
        code: err.code,
        message: err.message,
      },
    };
    if (err.details) {
      response.error.details = err.details;
    }
    return res.status(err.statusCode).json(response);
  }

  // 3. PostgreSQL database errors
  if (err.code === '23505') {
    // Unique violation
    return res.status(409).json({
      error: {
        code: 'Unique_Violation',
        message: 'A duplicate record already exists with the provided unique identifier.',
        details: err.detail || null,
      },
    });
  }

  if (err.code === '23503') {
    // Foreign key violation
    return res.status(400).json({
      error: {
        code: 'Foreign_Key_Violation',
        message: 'Referenced entity does not exist.',
        details: err.detail || null,
      },
    });
  }

  // 4. Other custom or standard errors with statusCode/status
  const statusCode = err.statusCode || err.status || 500;
  const isServerFault = statusCode >= 500;

  if (isServerFault) {
    logger.error({ err, reqId: req.id, url: req.originalUrl }, 'Unhandled internal server error');
  }

  return res.status(statusCode).json({
    error: {
      code: err.code || (isServerFault ? 'Internal_Error' : 'Bad_Request'),
      message: isServerFault && process.env.NODE_ENV === 'production'
        ? 'Internal Server Error'
        : err.message || 'An unexpected error occurred',
    },
  });
}
