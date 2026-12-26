import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { env } from '../config/env';

if (!env.databaseUrl) {
  throw new Error(
    env.nodeEnv === 'production'
      ? 'Missing required production environment variable: DATABASE_URL'
      : 'DATABASE_URL is not configured. Set it for local PostgreSQL or the Supabase Session Pooler.'
  );
}

const sslRequested = /sslmode=require|sslmode=verify-full/i.test(env.databaseUrl);
const isHostedDatabase =
  env.nodeEnv === 'production' ||
  /supabase\.co|supabase\.com|pooler/i.test(env.databaseUrl);
const useSsl = sslRequested || isHostedDatabase;

export const pool = new Pool({
  connectionString: env.databaseUrl,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
  max: env.nodeEnv === 'test' ? 5 : 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});

pool.on('error', (err) => {
  console.error('[PostgreSQL] Unexpected idle client error:', err.message);
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
