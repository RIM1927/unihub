import { expect, type Page } from '@playwright/test';
import pg from 'pg';

export const db = new pg.Pool({ connectionString: process.env.E2E_DATABASE_ADMIN_URL ?? 'postgres://postgres@127.0.0.1:5432/unihub_e2e', max: 2 });
export const PASSWORD = 'demo-password-2026';

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/account|\/studio|\/admin|\/campus/);
}

export async function signOut(page: Page) {
  await page.context().clearCookies();
}

export async function lastEmail(to: string) {
  const r = await db.query(`select body_text from app.email_outbox where to_email=$1 order by id desc limit 1`, [to.toLowerCase()]);
  return r.rows[0]?.body_text as string;
}

export async function expectOk(page: Page) {
  await expect(page.locator('[role=alert]').filter({ hasText: /.+/ })).toHaveCount(0);
}
