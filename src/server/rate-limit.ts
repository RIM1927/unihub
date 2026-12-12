import 'server-only';
import { pool } from '@/lib/db';
import { AppError } from '@/lib/errors';

/** Fixed-window limiter in Postgres. Throws when the limit is exceeded. */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  if (process.env.RATE_LIMIT_DISABLED === '1' && process.env.NODE_ENV !== 'production') return;
  const res = await pool().query(
    `insert into app.rate_limits (key, window_start, hits)
     values ($1, to_timestamp(floor(extract(epoch from now()) / $2) * $2), 1)
     on conflict (key, window_start) do update set hits = app.rate_limits.hits + 1
     returning hits`,
    [key, windowSeconds],
  );
  if (res.rows[0].hits > limit) throw new AppError('rate_limited', 'Too many attempts. Please wait a moment and try again.', 429);
}
