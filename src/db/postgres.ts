import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

const globalForPg = globalThis as unknown as {
  __gymPgPool?: Pool;
};

function createPgPool(): Pool {
  const connectionString =
    process.env.DATABASE_URL ||
    'postgresql://gym_admin:gym_pass@localhost:5432/gym_db';

  const pool = new Pool({
    connectionString,
    max: 15,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  pool.on('error', (err) => {
    console.error('[PostgreSQL Pool Error]', err);
  });

  return pool;
}

export function getPgPool(): Pool {
  if (!globalForPg.__gymPgPool) {
    globalForPg.__gymPgPool = createPgPool();
  }
  return globalForPg.__gymPgPool;
}

export async function queryPg<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPgPool().query<T>(text, params);
}

export async function withPgTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPgPool().connect();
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
