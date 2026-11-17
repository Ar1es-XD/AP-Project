import pino from 'pino';

/**
 * Structured application logger using Pino.
 * Redacts sensitive credentials, tokens, and PHI according to healthcare privacy rules.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  formatters: {
    level: (label) => ({ level: label }),
  },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers["x-analytics-secret"]',
      'req.headers["x-internal-secret"]',
      'password',
      'password_hash',
      'token',
      'phone_e164',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: 'hospital-management-core-api',
    env: process.env.NODE_ENV || 'development',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});
