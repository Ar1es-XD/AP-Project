import crypto from 'node:crypto';
import { query } from '../lib/db.js';
import { logger } from '../lib/logger.js';

/**
 * Idempotency Pre-Claim Middleware.
 * Enforces safe retries on non-idempotent operations (POST / PUT).
 * - Identical requests replay cached responses with X-Cache: HIT.
 * - Mismatched request payloads return 422 Unprocessable Entity.
 * - In-flight concurrent requests return 409 Conflict.
 */
export function idempotencyGuard() {
  return async (req, res, next) => {
    const rawKey = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];
    if (!rawKey) {
      return next();
    }

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(rawKey)) {
      return res.status(400).json({
        error: {
          code: 'Invalid_Idempotency_Key',
          message: 'Idempotency-Key header must be a valid UUID v4',
        },
      });
    }

    const userId = req.user?.userId || '00000000-0000-0000-0000-000000000000';
    const canonicalPayload = JSON.stringify({
      method: req.method,
      url: req.baseUrl + req.path,
      body: req.body || {},
    });

    const requestHash = crypto.createHash('sha256').update(canonicalPayload).digest('hex');

    try {
      // 1. Check existing record
      const existingRes = await query(
        `SELECT key, user_id, request_hash, response, created_at FROM idempotency_key WHERE key = $1`,
        [rawKey]
      );

      if (existingRes.rows.length > 0) {
        const record = existingRes.rows[0];

        // Mismatched payload: client is reusing idempotency key for different request
        if (record.request_hash !== requestHash) {
          return res.status(422).json({
            error: {
              code: 'Idempotency_Mismatch',
              message: 'Request payload does not match the original request for this Idempotency-Key',
            },
          });
        }

        // Cached response available: replay it
        if (record.response !== null) {
          const cached = record.response;
          res.setHeader('X-Cache', 'HIT');
          res.setHeader('X-Idempotency-Key', rawKey);
          return res.status(cached.status || 200).json(cached.body);
        }

        // Operation in progress
        return res.status(409).json({
          error: {
            code: 'Concurrent_Request',
            message: 'A request with this Idempotency-Key is currently being processed. Please retry.',
          },
        });
      }

      // 2. Pre-claim the key
      try {
        await query(
          `INSERT INTO idempotency_key (key, user_id, request_hash, response) VALUES ($1, $2, $3, NULL)`,
          [rawKey, userId, requestHash]
        );
      } catch (insertErr) {
        if (insertErr.code === '23505') {
          return res.status(409).json({
            error: {
              code: 'Concurrent_Request',
              message: 'Concurrent request conflict detected for this Idempotency-Key',
            },
          });
        }
        throw insertErr;
      }

      // 3. Intercept res.json to save response upon completion
      const originalJson = res.json.bind(res);
      res.json = (body) => {
        const statusCode = res.statusCode;
        // Asynchronously persist response
        query(
          `UPDATE idempotency_key SET response = $1 WHERE key = $2`,
          [{ status: statusCode, body }, rawKey]
        ).catch((err) => {
          logger.error({ err, key: rawKey }, 'Failed to persist idempotency response');
        });

        res.setHeader('X-Idempotency-Key', rawKey);
        return originalJson(body);
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}
