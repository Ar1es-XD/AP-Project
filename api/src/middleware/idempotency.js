import crypto from 'node:crypto';
import { withTransaction } from '../lib/db.js';
import { AppError } from '../lib/errors.js';

export function idempotencyGuard() {
  return (req, res, next) => {
    const key = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) {
      return res.status(400).json({ error: {
        code: 'Invalid_Idempotency_Key', message: 'A UUID Idempotency-Key header is required',
      } });
    }
    const { userId, hospitalId } = req.user;
    if (!userId || !hospitalId) return res.status(403).json({ error: { code: 'Forbidden', message: 'Hospital assignment required' } });
    const scope = [key.toLowerCase(), userId, hospitalId];
    const hash = crypto.createHash('sha256').update(JSON.stringify({
      method: req.method, url: req.baseUrl + req.path, body: req.body || {},
    })).digest('hex');

    req.runIdempotently = operation => withTransaction(async client => {
      const lock = await client.query('SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired',
        [JSON.stringify(scope)]);
      if (!lock.rows[0].acquired) throw new AppError('Referral request in progress', 409, 'Concurrent_Request');

      const existing = await client.query(
        'SELECT request_hash, response FROM referral_replay WHERE key=$1 AND user_id=$2 AND hospital_id=$3', scope);
      if (existing.rowCount) {
        if (existing.rows[0].request_hash !== hash) throw new AppError('Request payload changed', 422, 'Idempotency_Mismatch');
        return { ...existing.rows[0].response, replay: true };
      }

      if ((await client.query('SELECT 1 FROM idempotency_key WHERE key=$1', [key])).rowCount) {
        throw new AppError('Legacy request cannot be replayed safely', 422, 'Idempotency_Mismatch');
      }
      await client.query(
        'INSERT INTO referral_replay (key,user_id,hospital_id,request_hash) VALUES ($1,$2,$3,$4)',
        [...scope, hash]);
      const response = await operation(client);
      await client.query(
        'UPDATE referral_replay SET response=$4 WHERE key=$1 AND user_id=$2 AND hospital_id=$3',
        [...scope, response]);
      return response;
    });
    res.setHeader('X-Idempotency-Key', key);
    next();
  };
}
