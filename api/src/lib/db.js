import pg from 'pg';
const { Pool } = pg;

const connectionString =
  process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/postgres';

let sslOption = false;
try {
  const parsed = new URL(connectionString);
  const isLocalHost = ['localhost', '127.0.0.1', 'postgres'].includes(parsed.hostname);
  const sslMode = parsed.searchParams.get('sslmode');
  if (!isLocalHost && sslMode !== 'disable') {
    sslOption = { rejectUnauthorized: false };
  }
} catch {
  sslOption = false;
}

export const pool = new Pool({
  connectionString,
  ...(sslOption ? { ssl: sslOption } : {}),
  max: process.env.VERCEL ? 5 : 10,
  idleTimeoutMillis: process.env.VERCEL ? 10000 : 3000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
    console.error('Unexpected error on idle PostgreSQL client', err);
});

export const query = (text,params) => pool.query(text,params);

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
