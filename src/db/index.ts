import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_ERROR_PATTERNS = [
  'connection terminated unexpectedly',
  'connection terminated',
  'econnreset',
  'etimedout',
  'epipe',
  'econnrefused',
  'the database system is starting up',
  'terminating connection due to administrator command',
  'server closed the connection unexpectedly',
];

const TRANSIENT_PG_CODES = new Set([
  '08000',
  '08003',
  '08006',
  '57P01',
  '57P02',
  '57P03',
]);

function isTransientDbError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as {
    message?: string;
    code?: string;
    cause?: unknown;
  };
  if (errObj.code && TRANSIENT_PG_CODES.has(errObj.code)) return true;
  const msg = (errObj.message || '').toLowerCase();
  if (TRANSIENT_ERROR_PATTERNS.some((pattern) => msg.includes(pattern))) {
    return true;
  }
  if (errObj.cause) {
    return isTransientDbError(errObj.cause);
  }
  return false;
}

function resolveSslConfig(connectionString?: string): boolean | { rejectUnauthorized: false } | undefined {
  const sslFlag = (process.env.DATABASE_SSL || '').trim().toLowerCase();
  if (sslFlag === 'false' || sslFlag === '0' || sslFlag === 'disable') {
    return false;
  }
  if (sslFlag === 'true' || sslFlag === '1' || sslFlag === 'require') {
    return { rejectUnauthorized: false };
  }
  if (connectionString) {
    const lower = connectionString.toLowerCase();
    if (
      lower.includes('sslmode=require') ||
      lower.includes('sslmode=verify') ||
      lower.includes('neon.tech') ||
      lower.includes('supabase.') ||
      lower.includes('render.com')
    ) {
      return { rejectUnauthorized: false };
    }
  }
  return undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString = process.env.DATABASE_URL?.trim();
    const ssl = resolveSslConfig(connectionString);

    if (connectionString) {
      global._postgresPool = new Pool({
        connectionString,
        ssl,
        max: 10,
        idleTimeoutMillis: 20000,
        connectionTimeoutMillis: 20000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
      });
    } else {
      const host = process.env.SQL_HOST || process.env.PGHOST || '127.0.0.1';
      const port = Number(process.env.SQL_PORT || process.env.PGPORT) || 5432;
      const user = process.env.SQL_USER || process.env.PGUSER;
      const password = process.env.SQL_PASSWORD || process.env.PGPASSWORD;
      const database = process.env.SQL_DB_NAME || process.env.PGDATABASE;

      global._postgresPool = new Pool({
        host,
        port,
        user,
        password,
        database,
        ssl,
        max: 10,
        idleTimeoutMillis: 20000,
        connectionTimeoutMillis: 20000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export async function withDbRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 3
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientDbError(error) || attempt === maxAttempts) {
        throw error;
      }
      const delayMs = attempt * 400;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

const pool = createPool();

export const db = drizzle(pool, { schema });
