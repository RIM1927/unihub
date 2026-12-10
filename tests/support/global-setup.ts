import { execFileSync } from 'node:child_process';

export default function setup() {
  const admin = process.env.DATABASE_ADMIN_URL_TEST ?? 'postgres://postgres@127.0.0.1:5432/unihub_test';
  execFileSync('node', ['scripts/migrate.mjs', '--reset'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_ADMIN_URL: admin, APP_DB_PASSWORD: process.env.APP_DB_PASSWORD ?? 'unihub_app_dev_pw', NODE_ENV: 'test' } as NodeJS.ProcessEnv,
  });
}
