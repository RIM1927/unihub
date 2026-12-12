import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { signIn, db } from './helpers';

const publicPages = ['/', '/campus/aiu', '/campus/aiu/category/food-snacks', '/campus/aiu/kedah-crumb-co', '/campus/aiu/kedah-crumb-co/fudgy-brownie-box', '/campus/aiu/studio-kuku/classic-gel-manicure', '/about', '/founders', '/become-a-seller', '/how-it-works', '/faq', '/contact', '/sign-in', '/sign-up', '/campuses', '/legal/privacy', '/community-guidelines'];

test.describe('accessibility (axe, WCAG 2.2 A/AA rules)', () => {
  for (const path of publicPages) {
    test(`no serious or critical violations: ${path}`, async ({ page }) => {
      await page.goto(path);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(bad.map((v) => `${v.id}: ${v.nodes.length} node(s) — ${v.nodes[0]?.target}`)).toEqual([]);
    });
  }
  for (const [who, paths] of [['buyer@demo.unihub.test', ['/account', '/account/orders', '/account/verification', '/cart', '/messages']], ['seller.bakery@demo.unihub.test', ['/studio', '/studio/orders', '/studio/analytics', '/studio/finance', '/studio/availability']], ['admin@demo.unihub.test', ['/admin', '/admin/verifications', '/admin/audit']]] as const) {
    test(`signed-in pages have no serious violations (${who.split('@')[0]})`, async ({ page }) => {
      await signIn(page, who);
      const out: string[] = [];
      for (const p of paths) {
        await page.goto(p);
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        out.push(...r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${p} ${v.id} ${v.nodes[0]?.target}`));
      }
      expect(out).toEqual([]);
    });
  }
});

test('security headers and CSP are present', async ({ page }) => {
  const res = await page.goto('/');
  const h = res!.headers();
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).toMatch(/script-src 'self' 'nonce-/);
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['x-powered-by']).toBeUndefined();
});

test('keyboard: skip link and visible focus', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
});

test.describe('responsive layouts and screenshots', () => {
  const widths = [375, 390, 768, 1024, 1440];
  test('no horizontal overflow on key pages at representative widths', async ({ page }) => {
    const problems: string[] = [];
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 900 });
      for (const p of ['/', '/campus/aiu', '/campus/aiu/kedah-crumb-co/fudgy-brownie-box', '/about', '/become-a-seller']) {
        await page.goto(p);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (overflow > 1) problems.push(`${p} @${w}px overflows by ${overflow}px`);
      }
    }
    expect(problems).toEqual([]);
  });

  test('capture screenshots', async ({ page }) => {
    mkdirSync('docs/screenshots', { recursive: true });
    const shot = async (name: string, path: string, width = 1440) => {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: `docs/screenshots/${name}.png`, fullPage: true });
    };
    await shot('home-desktop', '/');
    await shot('marketplace-desktop', '/campus/aiu');
    await shot('product-detail', '/campus/aiu/kedah-crumb-co/fudgy-brownie-box');
    const tomorrow = new Date(Date.now() + 8 * 3600_000 + 86400_000 * 3).toISOString().slice(0, 10);
    await shot('about', '/about');
    await shot('become-a-seller', '/become-a-seller');
    await shot('home-mobile', '/', 390);
    await shot('marketplace-mobile', '/campus/aiu', 390);
    await signIn(page, 'buyer@demo.unihub.test');
    await shot('service-booking', `/campus/aiu/studio-kuku/classic-gel-manicure?date=${tomorrow}`);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/campus/aiu/kedah-crumb-co/brown-butter-chocolate-chip-cookies');
    await page.getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.getByText('Added.')).toBeVisible();
    await shot('checkout', '/cart');
    await shot('buyer-dashboard', '/account');
    const o = (await db.query(`select o.id from app.orders o join app.users u on u.id=o.buyer_id where u.email='buyer@demo.unihub.test' order by placed_at desc limit 1`)).rows[0].id;
    await shot('buyer-order', `/account/orders/${o}`);
    await page.context().clearCookies();
    await signIn(page, 'seller.bakery@demo.unihub.test');
    await shot('seller-dashboard', '/studio');
    await shot('seller-analytics', '/studio/analytics');
    await shot('seller-finance', '/studio/finance');
    await page.context().clearCookies();
    await signIn(page, 'admin@demo.unihub.test');
    await shot('admin-dashboard', '/admin');
    await shot('admin-reconciliation', '/admin/reconciliation');
  });
});

test('signed-out visitors to private areas get a real 307 to sign-in', async ({ request }) => {
  for (const path of ['/account/orders', '/studio', '/admin', '/messages']) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(307);
    expect(res.headers()['location']).toContain(`/sign-in?next=${encodeURIComponent(path)}`);
  }
});
