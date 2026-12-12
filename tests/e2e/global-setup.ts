import { execFileSync } from 'node:child_process';

export default function globalSetup() {
  const admin = process.env.E2E_DATABASE_ADMIN_URL ?? 'postgres://postgres@127.0.0.1:5432/unihub_e2e';
  const env = { ...process.env, DATABASE_ADMIN_URL: admin, APP_DB_PASSWORD: process.env.APP_DB_PASSWORD ?? 'unihub_app_dev_pw', NODE_ENV: 'test' } as NodeJS.ProcessEnv;
  execFileSync('node', ['scripts/migrate.mjs', '--reset'], { stdio: 'inherit', env });
  execFileSync('node', ['scripts/seed.mjs'], { stdio: 'inherit', env });
}
