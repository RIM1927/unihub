import 'server-only';
import pg from 'pg';

// int8 (bigint) → number. Money is stored in sen; values above 2^53 would indicate corruption.
pg.types.setTypeParser(20, (v: string) => {
  const n = Number(v);
  if (!Number.isSafeInteger(n)) throw new Error(`bigint out of safe range: ${v}`);
  return n;
});
// date → keep as 'YYYY-MM-DD' string (no timezone shifting)
pg.types.setTypeParser(1082, (v: string) => v);

const globalForPool = globalThis as unknown as { __uhPool?: pg.Pool };

function makePool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  return new pg.Pool({ connectionString: url, max: Number(process.env.DB_POOL_MAX ?? 10), idleTimeoutMillis: 30_000 });
}

export function pool(): pg.Pool {
  if (!globalForPool.__uhPool) globalForPool.__uhPool = makePool();
  return globalForPool.__uhPool;
}

export type Db = pg.PoolClient;
export interface DbContext {
  userId?: string | null;
  system?: boolean;
}

/**
 * Run fn in one transaction with the security context set for row-level security.
 * All writes to orders, bookings, payments, messages etc. must go through here.
 */
export async function tx<T>(ctx: DbContext, fn: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query('begin');
    await client.query(`select set_config('app.user_id', $1, true), set_config('app.context', $2, true)`, [
      ctx.userId ?? '',
      ctx.system ? 'system' : '',
    ]);
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Read helper for queries that need RLS context but no transaction semantics beyond one statement batch. */
export async function read<T>(ctx: DbContext, fn: (db: Db) => Promise<T>): Promise<T> {
  return tx(ctx, fn);
}

/** Query without user context: only for public catalogue tables (no RLS). */
export async function q<T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) {
  return pool().query<T>(sql, params);
}

export function isPgError(e: unknown, code: string): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === code;
}
