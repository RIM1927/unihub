// Applies db/migrations/*.sql in order, once each, recording them in public.schema_migrations.
// Uses DATABASE_ADMIN_URL (owner role). Ensures the non-owner application role exists first.
// Usage: node scripts/migrate.mjs [--reset]
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { loadEnv } from './env.mjs';

loadEnv();
const adminUrl = process.env.DATABASE_ADMIN_URL;
const appPassword = process.env.APP_DB_PASSWORD;
if (!adminUrl) throw new Error('DATABASE_ADMIN_URL is not set');
if (!appPassword) throw new Error('APP_DB_PASSWORD is not set');

const client = new pg.Client({ connectionString: adminUrl });
await client.connect();
try {
  if (process.argv.includes('--reset')) {
    if (process.env.NODE_ENV === 'production') throw new Error('Refusing to reset in production');
    await client.query('drop schema if exists app cascade; drop table if exists public.schema_migrations;');
    console.log('reset: dropped schema app');
  }
  const exists = await client.query(`select 1 from pg_roles where rolname = 'unihub_app'`);
  if (exists.rowCount === 0) {
    await client.query(`create role unihub_app login password '${appPassword.replace(/'/g, "''")}' nosuperuser nobypassrls`);
    console.log('created role unihub_app');
  }
  await client.query(`create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now())`);
  const done = new Set((await client.query('select name from public.schema_migrations')).rows.map((r) => r.name));
  const dir = join(process.cwd(), 'db', 'migrations');
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = readFileSync(join(dir, f), 'utf8');
    await client.query('begin');
    try {
      await client.query(sql);
      await client.query('insert into public.schema_migrations (name) values ($1)', [f]);
      await client.query('commit');
      console.log('applied', f);
    } catch (e) {
      await client.query('rollback');
      console.error('failed', f, e.message);
      process.exitCode = 1;
      break;
    }
  }
} finally {
  await client.end();
}
