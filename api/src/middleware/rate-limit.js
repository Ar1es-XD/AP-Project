import { rateLimit } from 'express-rate-limit';

/**
 * Strict rate limiter for authentication endpoints (/auth/login).
 * Protects against credential stuffing and brute-force attacks.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'test' ? 1000 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'Too_Many_Requests',
      message: 'Too many authentication attempts from this IP. Please try again after 15 minutes.',
    },
  },
  skip: () => process.env.NODE_ENV === 'test',
});

/**
 * Standard rate limiter for general API endpoints.
 */
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: process.env.NODE_ENV === 'test' ? 5000 : 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'Too_Many_Requests',
      message: 'API rate limit exceeded. Please throttle your requests.',
    },
  },
  skip: () => process.env.NODE_ENV === 'test',
});
