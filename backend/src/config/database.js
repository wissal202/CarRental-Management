import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;
let pool;

export function initializePool() {
  if (pool) return pool;
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL must be set in the backend environment.');

  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    // Neon requires TLS. Do not disable certificate verification in production.
    ssl: { rejectUnauthorized: true },
    max: Number(process.env.PGPOOL_MAX) || 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', (error) => console.error(`Unexpected PostgreSQL pool error (${error.code || 'UNKNOWN'}).`));
  return pool;
}

export function getPool() {
  return initializePool();
}

export async function getConnection() {
  return initializePool().connect();
}

export async function withTransaction(operation) {
  const client = await getConnection();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch (rollbackError) {
      console.error(`PostgreSQL rollback failed (${rollbackError.code || 'UNKNOWN'}).`);
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (pool) {
    const currentPool = pool;
    pool = undefined;
    await currentPool.end();
  }
}
