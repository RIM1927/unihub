import { test, expect, type Page, type Browser } from '@playwright/test';
import { db, lastEmail, PASSWORD, signIn } from './helpers';

const stamp = Date.now().toString(36);

/** Register, confirm email via the (dev) outbox, verify AIU affiliation via institutional email code. */
async function registerVerified(page: Page, name: string, email: string) {
  await page.goto('/sign-up');
  await page.getByLabel('Name shown to sellers and buyers').fill(name);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL(/\/account\/verification/);
  const token = (await lastEmail(email)).match(/token=([\w-]+)/)![1];
  await page.goto(`/verify-email?token=${token}`);
  await page.getByRole('button', { name: 'Confirm email address' }).click();
  await page.waitForURL(/email=confirmed/);
  await expect(page.getByText('Email confirmed', { exact: false }).first()).toBeVisible();
  const uniSelect = page.locator('#u1');
  await uniSelect.selectOption({ label: 'Albukhary International University (student.aiu.demo)' });
  const uniEmail = `${email.split('@')[0]}@student.aiu.demo`;
  await page.locator('#em').fill(uniEmail);
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByLabel('6-digit code')).toBeVisible();
  const code = (await lastEmail(uniEmail)).match(/\b(\d{6})\b/)![1];
  await page.getByLabel('6-digit code').fill(code);
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('Verified. You can now order', { exact: false })).toBeVisible();
}

async function asUser(browser: Browser, email: string) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await signIn(p, email);
  return { ctx, page: p };
}

test('buyer journey: register → verify → browse → order → message → seller fulfils & confirms → review', async ({ page, browser }) => {
  const email = `buyer-${stamp}@example.com`;
  await registerVerified(page, 'E2E Buyer', email);

  // choose campus and discover a business
  await page.goto('/campuses');
  await page.getByRole('button', { name: /Albukhary International University/ }).click();
  await page.waitForURL('**/campus/aiu');
  await expect(page.getByRole('heading', { name: 'Albukhary International University' })).toBeVisible();
  await page.locator('#f-q').fill('brownie');
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.getByRole('link', { name: 'Fudgy brownie box' }).first().click();
  await expect(page.getByRole('heading', { name: 'Fudgy brownie box' })).toBeVisible();

  // add to cart and place order
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByText('Added.')).toBeVisible();
  await page.goto('/cart');
  await page.getByRole('button', { name: 'Place order' }).click();
  await page.waitForURL(/\/account\/orders\/[0-9a-f-]+\?placed=1/);
  await expect(page.getByText('Order placed.', { exact: false })).toBeVisible();
  const orderId = page.url().match(/orders\/([0-9a-f-]+)/)![1];
  const [order] = (await db.query(`select total_sen::int as total_sen, status from app.orders where id=$1`, [orderId])).rows;
  expect(order).toEqual({ total_sen: 1200, status: 'pending_acceptance' });

  // message the seller from the order
  await page.getByRole('button', { name: 'Message the seller' }).click();
  await page.waitForURL(/\/messages\/[0-9a-f-]+/);
  await page.getByLabel('Message', { exact: true }).fill('Hi! Can I collect at 8pm?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'You ·' }).getByText('Hi! Can I collect at 8pm?')).toBeVisible();

  // seller fulfils and confirms cash
  const seller = await asUser(browser, 'seller.bakery@demo.unihub.test');
  await seller.page.goto(`/studio/orders/${orderId}`);
  for (const step of ['Accept order', 'Start preparing', 'Mark ready for pickup', 'Mark completed']) {
    await seller.page.getByRole('button', { name: step }).click();
    await expect(seller.page.getByRole('button', { name: step })).toHaveCount(0);
  }
  await seller.page.getByRole('button', { name: 'I received this payment' }).click();
  await expect.poll(async () => (await db.query(`select status from app.payments where order_id=$1`, [orderId])).rows[0].status).toBe('confirmed');
  await expect.poll(async () => (await db.query(`select count(*)::int n from app.commission_records where order_id=$1`, [orderId])).rows[0].n).toBe(1);
  await seller.page.goto('/messages');
  await expect(seller.page.getByText('E2E Buyer').first()).toBeVisible();
  await seller.ctx.close();

  // buyer sees completion and reviews
  await page.goto(`/account/orders/${orderId}`);
  await expect(page.getByText('Payment confirmed')).toBeVisible();
  await page.getByLabel('5★').check();
  await page.getByLabel('Your review (optional)').fill('Fudgy and well packed (e2e).');
  await page.getByRole('button', { name: 'Post review' }).click();
  await expect(page.getByText('Fudgy and well packed (e2e).')).toBeVisible();
});

test('seller journey: register → verify → business → product + service → availability → approval → order & booking → payment → analytics → commission → CSV', async ({ page, browser }) => {
  const email = `seller-${stamp}@example.com`;
  await registerVerified(page, 'E2E Seller', email);

  await page.goto('/studio');
  await page.getByLabel('Business name').fill(`E2E Nails ${stamp}`);
  await page.getByLabel('Description').fill('Gel sets and brownies, made for end-to-end testing only.');
  await page.getByRole('button', { name: 'Create business' }).click();
  await expect(page.getByRole('heading', { name: 'Get ready for review' })).toBeVisible();
  const biz = (await db.query(`select id from app.seller_businesses where name=$1`, [`E2E Nails ${stamp}`])).rows[0].id;

  await page.goto('/studio/profile');
  await page.getByLabel('New pickup point').fill('Library entrance');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Library entrance')).toBeVisible();

  await page.goto('/studio/listings/new?type=product');
  await page.getByLabel('Title').fill('E2E brownie tin');
  await page.getByLabel('Description').fill('Six brownies in a tin.');
  await page.locator('#categoryId').selectOption({ label: 'Food & Snacks' });
  await page.locator('#v-0-name').fill('Tin of 6');
  await page.locator('#v-0-price').fill('15.00');
  await page.locator('#v-0-stock').fill('5');
  await page.getByRole('button', { name: 'Create listing' }).click();
  await page.waitForURL(/\/studio\/listings\/[0-9a-f-]+/);

  await page.goto('/studio/listings/new?type=service_appointment');
  await page.getByLabel('Title').fill('E2E gel manicure');
  await page.getByLabel('Description').fill('One colour gel.');
  await page.locator('#categoryId').selectOption({ label: 'Beauty & Nails' });
  await page.getByLabel('Price (RM)').fill('30');
  await page.getByLabel('Duration (minutes)').fill('60');
  await page.getByRole('button', { name: 'Create listing' }).click();
  await page.waitForURL(/\/studio\/listings\/[0-9a-f-]+/);

  await page.goto('/studio/availability');
  for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) {
    await page.getByLabel(`${day} range 1 start`).fill('09:00');
    await page.getByLabel(`${day} range 1 end`).fill('21:00');
  }
  await page.getByRole('button', { name: 'Save working hours' }).click();
  await expect.poll(async () => (await db.query(`select count(*)::int n from app.working_hours where business_id=$1`, [biz])).rows[0].n).toBe(7);

  await page.goto('/studio');
  await page.getByRole('button', { name: 'Submit for review' }).click();
  await expect.poll(async () => (await db.query(`select status from app.seller_businesses where id=$1`, [biz])).rows[0].status).toBe('submitted');

  // moderator approves
  const mod = await asUser(browser, 'moderator.aiu@demo.unihub.test');
  await mod.page.goto('/admin/businesses');
  const card = mod.page.locator('li, article, tr, div').filter({ hasText: `E2E Nails ${stamp}` }).filter({ has: mod.page.getByRole('button', { name: 'Approve' }) }).last();
  await card.getByRole('button', { name: 'Approve' }).click();
  await expect.poll(async () => (await db.query(`select status from app.seller_businesses where id=$1`, [biz])).rows[0].status).toBe('approved');
  await mod.ctx.close();

  // publish both listings
  await page.goto('/studio/listings');
  for (let i = 0; i < 2; i++) { await page.getByRole('button', { name: 'Publish' }).first().click(); await page.waitForTimeout(400); }
  await expect.poll(async () => (await db.query(`select count(*)::int n from app.listings where business_id=$1 and status='active'`, [biz])).rows[0].n).toBe(2);

  // a verified buyer orders and books
  const buyer = await asUser(browser, 'buyer@demo.unihub.test');
  const slug = (await db.query(`select b.slug, (select slug from app.listings where business_id=b.id and type='product') p, (select slug from app.listings where business_id=b.id and type='service_appointment') s from app.seller_businesses b where id=$1`, [biz])).rows[0];
  await buyer.page.goto(`/campus/aiu/${slug.slug}/${slug.p}`);
  await buyer.page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(buyer.page.getByText('Added.')).toBeVisible();
  await buyer.page.goto('/cart');
  await buyer.page.locator('section').filter({ hasText: `E2E Nails ${stamp}` }).getByRole('button', { name: 'Place order' }).click();
  await buyer.page.waitForURL(/\/account\/orders\//);
  const orderId = buyer.page.url().match(/orders\/([0-9a-f-]+)/)![1];
  const tomorrow = new Date(Date.now() + 8 * 3600_000 + 86400_000).toISOString().slice(0, 10);
  await buyer.page.goto(`/campus/aiu/${slug.slug}/${slug.s}?date=${tomorrow}`);
  await buyer.page.getByRole('button', { name: 'Book this slot' }).click();
  await buyer.page.waitForURL(/\/account\/bookings\/[0-9a-f-]+\?booked=1/);
  const bookingId = buyer.page.url().match(/bookings\/([0-9a-f-]+)/)![1];
  await buyer.ctx.close();

  // seller: order + payment, booking payment
  await page.goto(`/studio/orders/${orderId}`);
  for (const step of ['Accept order', 'Start preparing', 'Mark ready for pickup', 'Mark completed']) {
    await page.getByRole('button', { name: step }).click();
    await expect(page.getByRole('button', { name: step })).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'I received this payment' }).click();
  await expect.poll(async () => (await db.query(`select status from app.payments where order_id=$1`, [orderId])).rows[0].status).toBe('confirmed');
  await page.goto(`/studio/bookings/${bookingId}`);
  await expect(page.getByText('E2E gel manicure').first()).toBeVisible();
  await page.getByRole('button', { name: 'I received this payment' }).click();
  await expect.poll(async () => (await db.query(`select status from app.payments where booking_id=$1`, [bookingId])).rows[0].status).toBe('confirmed');

  // analytics and commission from real data
  await page.goto('/studio/analytics');
  await expect(page.getByText('RM 15.00').first()).toBeVisible();
  await page.goto('/studio/finance');
  await expect(page.getByText('RM 0.75').first()).toBeVisible(); // 5% development policy on RM 15.00

  // CSV export
  const res = await page.request.get(`/studio/export?b=${biz}&kind=transactions`);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('text/csv');
  const csv = await res.text();
  const ref = (await db.query(`select public_ref from app.orders where id=$1`, [orderId])).rows[0].public_ref;
  expect(csv).toContain(ref);
  // another user's business export is refused
  const other = (await db.query(`select id from app.seller_businesses where name like 'Kedah Crumb%'`)).rows[0].id;
  expect((await page.request.get(`/studio/export?b=${other}&kind=transactions`)).status()).toBeGreaterThanOrEqual(400);
});

test('admin journey: verification decision, listing moderation, dispute, payments, commission, campus settings, audit log', async ({ page, browser }) => {
  // a buyer opens a dispute on a seeded open order
  const buyer = await asUser(browser, 'buyer@demo.unihub.test');
  const order = (await db.query(`select o.id from app.orders o join app.users u on u.id=o.buyer_id where u.email='buyer@demo.unihub.test' and o.status='preparing' limit 1`)).rows[0].id;
  await buyer.page.goto(`/account/orders/${order}`);
  await buyer.page.getByText('Report a problem (open a dispute)').click();
  await buyer.page.getByLabel('What happened?').fill('The seller said the brownies are delayed by three days.');
  await buyer.page.getByRole('button', { name: 'Open dispute' }).click();
  await expect(buyer.page.getByText(/Dispute DP-/)).toBeVisible();
  await buyer.ctx.close();

  await signIn(page, 'moderator.aiu@demo.unihub.test');
  await page.goto('/admin/verifications');
  await page.getByPlaceholder('e.g. Document is blurry; name not readable').first().fill('No document attached — please upload your student ID.');
  await page.getByRole('button', { name: 'Reject' }).first().click();
  await expect.poll(async () => (await db.query(`select status from app.verification_requests v join app.users u on u.id=v.user_id where u.email='pending@demo.unihub.test'`)).rows[0].status).toBe('rejected');

  await page.goto('/admin/listings');
  await page.getByPlaceholder('Reason').first().fill('Duplicate listing (e2e)');
  await page.getByRole('button', { name: 'Remove' }).first().click();
  await expect.poll(async () => (await db.query(`select count(*)::int n from app.listings where removed_reason='Duplicate listing (e2e)'`)).rows[0].n).toBe(1);

  await page.goto('/admin/disputes');
  await page.getByRole('link', { name: /DP-/ }).first().click();
  await page.getByLabel('In the seller’s favour').check();
  await page.getByLabel(/note/i).fill('Seller confirmed a new pickup date with the buyer in messages.');
  await page.getByRole('button', { name: 'Record resolution' }).click();
  await expect.poll(async () => (await db.query(`select status from app.disputes order by created_at desc limit 1`)).rows[0].status).toBe('resolved_seller');

  // moderator cannot reach platform-only settings
  await page.goto('/admin/commission');
  await expect(page.getByText('Not available for campus moderators').first()).toBeVisible();

  // platform admin: payments, commission, campus settings, audit log
  await page.context().clearCookies();
  await signIn(page, 'admin@demo.unihub.test');
  await page.goto('/admin/payments');
  await expect(page.getByRole('table')).toBeVisible();
  await page.goto('/admin/commission');
  await expect(page.getByText('DEVELOPMENT ONLY').first()).toBeVisible();
  const aiu = (await db.query(`select id from app.universities where slug='aiu'`)).rows[0].id;
  await page.goto(`/admin/universities/${aiu}`);
  await page.getByLabel('Campus name').fill('City campus (e2e)');
  await page.getByRole('button', { name: 'Add campus' }).click();
  await expect.poll(async () => (await db.query(`select count(*)::int n from app.campuses where name='City campus (e2e)'`)).rows[0].n).toBe(1);
  await page.goto('/admin/audit');
  await expect(page.getByText('university.campus_added').first()).toBeVisible();
  await expect(page.getByText('dispute.resolved').first()).toBeVisible();
});

test('authorization: non-staff get 404 on /admin; guests are sent to sign in; another buyer cannot open an order', async ({ page, browser }) => {
  await page.goto('/account');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Faccount/);
  await signIn(page, 'student1@demo.unihub.test');
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'That page isn’t here.' })).toBeVisible();
  await expect(page.getByText('Verifications')).toHaveCount(0);
  const someone = (await db.query(`select o.id from app.orders o join app.users u on u.id=o.buyer_id where u.email='buyer@demo.unihub.test' limit 1`)).rows[0].id;
  await page.goto(`/account/orders/${someone}`);
  await expect(page.getByRole('heading', { name: 'That page isn’t here.' })).toBeVisible();
  // unverified user can browse but not transact
  const ctx = await browser.newContext(); const p = await ctx.newPage();
  await signIn(p, 'pending@demo.unihub.test');
  await p.goto('/campus/aiu/kedah-crumb-co/fudgy-brownie-box');
  await expect(p.getByText('Only verified students of Albukhary International University can transact here.')).toBeVisible();
  await ctx.close();
});
