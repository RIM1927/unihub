// Reproducible SYNTHETIC development data. Every business, profile and review created here is flagged
// is_synthetic = true and labelled "Demo" in the UI. Never run against production.
// Usage: node scripts/seed.mjs   (uses DATABASE_ADMIN_URL)
import pg from 'pg';
import { randomBytes, scryptSync, createHash } from 'node:crypto';
import { loadEnv } from './env.mjs';

loadEnv();
if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed synthetic data in production');
const db = new pg.Client({ connectionString: process.env.DATABASE_ADMIN_URL });
await db.connect();
const q = async (sql, params = []) => (await db.query(sql, params)).rows;

// deterministic PRNG so the seed is reproducible
let s = 20261211;
const rand = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

function hash(pw) {
  const salt = Buffer.from(createHash('sha256').update('seed:' + pw).digest().subarray(0, 16));
  const h = scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$16384$8$1$${salt.toString('base64url')}$${h.toString('base64url')}`;
}
const REF = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const ref = (p) => `${p}-${Array.from({ length: 7 }, () => REF[Math.floor(rand() * REF.length)]).join('')}`;
const commission = (e, bps) => (e <= 0 ? 0 : Number((BigInt(e) * BigInt(bps) * 2n + 10000n) / 20000n));

const existing = await q(`select count(*)::int n from app.users where email like '%@demo.unihub.test'`);
if (existing[0].n > 0) { console.log('Seed already applied (demo users exist). Run npm run db:reset to start over.'); await db.end(); process.exit(0); }

await q('begin');
const uni = Object.fromEntries((await q(`select slug, id from app.universities`)).map((r) => [r.slug, r.id]));
const campus = Object.fromEntries((await q(`select university_id, id from app.campuses`)).map((r) => [r.university_id, r.id]));
const cat = Object.fromEntries((await q(`select slug, id from app.categories`)).map((r) => [r.slug, r.id]));

// Development-only email domains so the institutional-email path can be exercised locally.
await q(`insert into app.university_email_domains (university_id, domain) values ($1,'student.aiu.demo'),($2,'siswa.um.demo') on conflict do nothing`, [uni.aiu, uni.um]);

const PASSWORD = 'demo-password-2026';
async function user(email, name, { verified = [], roles = [] } = {}) {
  const id = (await q(`insert into app.users (email, password_hash, email_verified_at) values ($1,$2,now()) returning id`, [email, hash(PASSWORD)]))[0].id;
  await q(`insert into app.profiles (id, display_name, browsing_university_id, is_synthetic) values ($1,$2,$3,true)`, [id, name, verified[0] ? uni[verified[0]] : null]);
  for (const u of verified) await q(`insert into app.university_memberships (user_id, university_id, campus_id, status, method, approved_at) values ($1,$2,$3,'approved','document',now())`, [id, uni[u], campus[uni[u]]]);
  for (const [role, u] of roles) await q(`insert into app.user_roles (user_id, role_code, university_id) values ($1,$2,$3)`, [id, role, u ? uni[u] : null]);
  return id;
}

const adminId = await user('admin@demo.unihub.test', 'Demo Platform Admin', { roles: [['platform_admin', null]] });
await user('moderator.aiu@demo.unihub.test', 'Demo AIU Moderator', { verified: ['aiu'], roles: [['campus_moderator', 'aiu']] });
await user('moderator.um@demo.unihub.test', 'Demo UM Moderator', { verified: ['um'], roles: [['campus_moderator', 'um']] });
const buyer = await user('buyer@demo.unihub.test', 'Demo Buyer (Hana)', { verified: ['aiu'] });
const buyers = [buyer];
for (let i = 1; i <= 6; i++) buyers.push(await user(`student${i}@demo.unihub.test`, `Demo Student ${i}`, { verified: ['aiu'] }));
await user('pending@demo.unihub.test', 'Demo Unverified Student');
const umBuyer = await user('buyer.um@demo.unihub.test', 'Demo UM Buyer', { verified: ['um'] });

// Synthetic development commission policy (5%) — ignored in production builds.
const policyId = (await q(`insert into app.commission_policies (label, rate_bps, effective_from, is_synthetic, created_by) values ('DEVELOPMENT ONLY — synthetic 5%', 500, now() - interval '120 days', true, $1) returning id`, [adminId]))[0].id;

const businesses = [
  { uni: 'aiu', owner: 'seller.bakery@demo.unihub.test', ownerName: 'Demo Seller — Bakery', name: 'Kedah Crumb Co. (Demo)', cat: 'food-snacks',
    desc: 'Small-batch brownies, cookies and kuih baked in a hostel kitchen every Thursday and Sunday. Order by Wednesday night for Thursday pickup.',
    cash: true, qr: true, delivery: true, fee: 200, pickup: ['Block C lobby', 'Library entrance'],
    products: [
      { title: 'Fudgy brownie box', desc: 'Dense, fudgy brownies with a crackly top. Contains eggs, dairy and wheat. Made in a kitchen that also handles nuts.', variants: [['Box of 4', 1200, 14], ['Box of 9', 2500, 6]] },
      { title: 'Brown butter chocolate chip cookies', desc: 'Chewy cookies with brown butter and dark chocolate chunks.', variants: [['Pack of 6', 1000, 20], ['Pack of 12', 1800, 8]] },
      { title: 'Kuih lapis (pandan)', desc: 'Layered steamed kuih, sold in trays. Best eaten the same day.', variants: [['Half tray', 1500, 4]] },
    ],
    requests: [{ title: 'Custom birthday cake', desc: 'Tell us the size, flavour and date. We quote within a day. Minimum three days’ notice.', note: 'From RM 60' }] },
  { uni: 'aiu', owner: 'seller.nails@demo.unihub.test', ownerName: 'Demo Seller — Nails', name: 'Studio Kuku (Demo)', cat: 'beauty-nails',
    desc: 'Gel manicures and nail art by appointment in a women-only hostel room. Bring a reference photo for custom designs.',
    cash: true, qr: true, delivery: false, pickup: ['Hostel Block F, room booked on confirmation'],
    services: [
      { title: 'Classic gel manicure', desc: 'Shaping, cuticle care and one-colour gel.', price: 3500, duration: 60, buffer: 15 },
      { title: 'Gel manicure with nail art', desc: 'Gel set with hand-painted art on up to 10 nails.', price: 5500, duration: 90, buffer: 15, approval: true },
      { title: 'Gel removal', desc: 'Safe soak-off removal.', price: 1500, duration: 30, buffer: 0 },
    ],
    hours: [[1, '18:00', '22:00'], [3, '18:00', '22:00'], [5, '14:00', '22:00'], [6, '10:00', '18:00']], breaks: [[6, '13:00', '14:00']] },
  { uni: 'aiu', owner: 'seller.barber@demo.unihub.test', ownerName: 'Demo Seller — Barber', name: 'Fade Room (Demo)', cat: 'hair-barber',
    desc: 'Fades, tapers and beard trims in the male hostel common room. Clippers sanitised between every client.',
    cash: true, qr: false, delivery: false, pickup: ['Male hostel common room'],
    services: [
      { title: 'Skin fade', desc: 'Fade to skin with scissor work on top.', price: 1500, duration: 40, buffer: 10 },
      { title: 'Haircut and beard trim', desc: 'Standard cut plus beard shaping.', price: 2000, duration: 50, buffer: 10 },
    ],
    hours: [[0, '10:00', '17:00'], [2, '20:00', '23:00'], [4, '20:00', '23:00'], [6, '10:00', '17:00']], breaks: [[0, '13:00', '14:00'], [6, '13:00', '14:00']] },
  { uni: 'aiu', owner: 'seller.crochet@demo.unihub.test', ownerName: 'Demo Seller — Crochet', name: 'Loop & Knot (Demo)', cat: 'handmade',
    desc: 'Hand-crocheted bags, flower bouquets and keychains. Custom colours on request.',
    cash: true, qr: true, delivery: true, fee: 0, pickup: ['Student centre'],
    products: [
      { title: 'Crochet flower bouquet', desc: 'Everlasting tulips and daisies, wrapped.', variants: [['3 stems', 2800, 5], ['6 stems', 5000, 3]] },
      { title: 'Crochet keychain', desc: 'Small amigurumi keychains.', variants: [['Strawberry', 800, 12], ['Bunny', 900, 10], ['Daisy', 700, 0]] },
    ],
    requests: [{ title: 'Custom crochet order', desc: 'Describe the item, colours and deadline. Larger pieces take one to two weeks.', note: 'Quoted per item' }] },
  { uni: 'aiu', owner: 'seller.tutor@demo.unihub.test', ownerName: 'Demo Seller — Tutor', name: 'Calculus Corner (Demo)', cat: 'tutoring',
    desc: 'One-to-one and pair tutoring for first-year calculus and statistics. Sessions in the library discussion rooms or online.',
    cash: true, qr: true, delivery: false, pickup: ['Library discussion room 2'],
    services: [{ title: 'Calculus I tutoring (1 hour)', desc: 'Bring your tutorial sheet; we work through it together.', price: 2500, duration: 60, buffer: 0 }],
    hours: [[1, '20:00', '23:00'], [2, '20:00', '23:00'], [3, '20:00', '23:00'], [4, '20:00', '23:00']], breaks: [] },
  { uni: 'aiu', owner: 'seller.runner@demo.unihub.test', ownerName: 'Demo Seller — Runner', name: 'Kampus Runner (Demo)', cat: 'campus-delivery',
    desc: 'Errands and pickups around campus and to the nearest shops. Tell us what you need and when.',
    cash: true, qr: false, delivery: true, fee: 0, pickup: ['Main gate'],
    requests: [{ title: 'Grocery run', desc: 'Send your list; we quote the delivery fee before buying. You pay for items at cost.', note: 'From RM 5' }] },
  { uni: 'um', owner: 'seller.um.photo@demo.unihub.test', ownerName: 'Demo UM Seller — Photography', name: 'Frame Twelve (Demo)', cat: 'photography',
    desc: 'Graduation and portrait shoots around campus. Edited photos delivered within a week.',
    cash: true, qr: true, delivery: false, pickup: ['Faculty of Arts entrance'],
    services: [{ title: 'Graduation portrait session', desc: '45 minutes, two locations, 20 edited photos.', price: 12000, duration: 45, buffer: 15, approval: true }],
    hours: [[6, '08:00', '11:00'], [0, '08:00', '11:00']], breaks: [] },
  { uni: 'um', owner: 'seller.um.thrift@demo.unihub.test', ownerName: 'Demo UM Seller — Thrift', name: 'Second Semester Thrift (Demo)', cat: 'fashion-accessories',
    desc: 'Washed and steamed second-hand clothing, sorted by size.',
    cash: true, qr: false, delivery: false, pickup: ['KK8 lobby'],
    products: [{ title: 'Oversized denim jacket', desc: 'Light wash, size L. One piece only.', variants: [['Size L', 4500, 1]] }] },
];

const slugify = (t) => t.toLowerCase().replace(/\(demo\)/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const made = [];
for (const b of businesses) {
  const owner = await user(b.owner, b.ownerName, { verified: [b.uni] });
  const id = (await q(
    `insert into app.seller_businesses (university_id, owner_id, primary_category_id, slug, name, description, accepts_cash, accepts_duitnow, offers_pickup, offers_delivery, delivery_fee_sen, status, verified_business, approved_at, is_synthetic)
     values ($1,$2,$3,$4,$5,$6,$7,$8,true,$9,$10,'approved',false, now() - interval '90 days', true) returning id`,
    [uni[b.uni], owner, cat[b.cat], slugify(b.name), b.name, b.desc, b.cash, b.qr, !!b.delivery, b.fee ?? 0]))[0].id;
  await q(`insert into app.business_members (business_id, user_id, role) values ($1,$2,'owner')`, [id, owner]);
  await q(`insert into app.booking_settings (business_id, min_notice_minutes, max_days_ahead, slot_step_minutes) values ($1,120,30,30)`, [id]);
  const pickup = [];
  for (const p of b.pickup) pickup.push((await q(`insert into app.business_pickup_points (business_id, campus_id, label) values ($1,$2,$3) returning id`, [id, campus[uni[b.uni]], p]))[0].id);
  if (b.qr) {
    // Placeholder record for a seller QR: no image file exists, so the UI shows "QR not uploaded" for demo sellers.
    await q(`update app.seller_businesses set accepts_duitnow=false where id=$1`, [id]);
  }
  for (const [wd, st, en] of b.hours ?? []) await q(`insert into app.working_hours (business_id, weekday, start_time, end_time) values ($1,$2,$3,$4)`, [id, wd, st, en]);
  for (const [wd, st, en] of b.breaks ?? []) await q(`insert into app.working_breaks (business_id, weekday, start_time, end_time, label) values ($1,$2,$3,$4,'Break')`, [id, wd, st, en]);
  const listings = [];
  for (const p of b.products ?? []) {
    const price = Math.min(...p.variants.map((v) => v[1]));
    const lid = (await q(`insert into app.listings (business_id, university_id, category_id, type, status, slug, title, description, base_price_sen, is_synthetic, created_at)
                          values ($1,$2,$3,'product','active',$4,$5,$6,$7,true, now() - make_interval(days => $8)) returning id`,
      [id, uni[b.uni], cat[b.cat], slugify(p.title), p.title, p.desc, price, Math.floor(rand() * 60)]))[0].id;
    const vs = [];
    let i = 0;
    for (const [name, pr, stock] of p.variants) {
      const vid = (await q(`insert into app.product_variants (listing_id, name, price_sen, sort_order) values ($1,$2,$3,$4) returning id`, [lid, name, pr, i++]))[0].id;
      await q(`insert into app.inventory (variant_id, on_hand) values ($1,$2)`, [vid, stock]);
      vs.push({ id: vid, name, price: pr });
    }
    listings.push({ id: lid, title: p.title, type: 'product', variants: vs });
  }
  for (const sv of b.services ?? []) {
    const lid = (await q(`insert into app.listings (business_id, university_id, category_id, type, status, slug, title, description, base_price_sen, is_synthetic)
                          values ($1,$2,$3,'service_appointment','active',$4,$5,$6,$7,true) returning id`, [id, uni[b.uni], cat[b.cat], slugify(sv.title), sv.title, sv.desc, sv.price]))[0].id;
    await q(`insert into app.services (listing_id, duration_minutes, buffer_minutes, requires_approval, location_label) values ($1,$2,$3,$4,$5)`, [lid, sv.duration, sv.buffer, !!sv.approval, b.pickup[0]]);
    listings.push({ id: lid, title: sv.title, type: 'service', price: sv.price, duration: sv.duration, buffer: sv.buffer });
  }
  for (const r of b.requests ?? []) {
    const lid = (await q(`insert into app.listings (business_id, university_id, category_id, type, status, slug, title, description, base_price_sen, price_note, is_synthetic)
                          values ($1,$2,$3,'service_request','active',$4,$5,$6,null,$7,true) returning id`, [id, uni[b.uni], cat[b.cat], slugify(r.title), r.title, r.desc, r.note]))[0].id;
    listings.push({ id: lid, title: r.title, type: 'request' });
  }
  made.push({ id, owner, uni: uni[b.uni], pickup, listings, name: b.name });
}

// A pending (unapproved) business for the moderator queue.
{
  const owner = await user('seller.pending@demo.unihub.test', 'Demo Applicant Seller', { verified: ['aiu'] });
  const id = (await q(`insert into app.seller_businesses (university_id, owner_id, primary_category_id, slug, name, description, status, is_synthetic) values ($1,$2,$3,'laundry-lab','Laundry Lab (Demo)','Wash, dry and fold within 24 hours. Drop-off at Block A.','submitted',true) returning id`, [uni.aiu, owner, cat.laundry]))[0].id;
  await q(`insert into app.business_members (business_id, user_id, role) values ($1,$2,'owner')`, [id, owner]);
}
// A pending verification request for the moderator queue (no document file: shown as "file missing" in dev).
{
  const pending = (await q(`select id from app.users where email='pending@demo.unihub.test'`))[0].id;
  const m = (await q(`insert into app.university_memberships (user_id, university_id, status, method) values ($1,$2,'pending','document') returning id`, [pending, uni.aiu]))[0].id;
  await q(`insert into app.verification_requests (membership_id, user_id, university_id, method) values ($1,$2,$3,'document')`, [m, pending, uni.aiu]);
}

// Historical synthetic orders for analytics (completed, confirmed, with commission records).
const sampleReviews = ['Fresh and well packed.', 'Exactly as described.', 'Pickup was quick and on time.', 'Would order again.', 'Good value for the price.', 'Friendly and careful.'];
const aiuSellers = made.filter((m) => m.uni === uni.aiu);
for (let n = 0; n < 40; n++) {
  const m = pick(aiuSellers.filter((x) => x.listings.some((l) => l.type !== 'request')));
  const l = pick(m.listings.filter((x) => x.type !== 'request'));
  const b = pick(buyers);
  const daysAgo = 1 + Math.floor(rand() * 75);
  const when = `now() - interval '${daysAgo} days' - interval '${Math.floor(rand() * 600)} minutes'`;
  let orderId = null, bookingId = null, gross;
  if (l.type === 'product') {
    const v = pick(l.variants), qty = 1 + Math.floor(rand() * 2);
    gross = v.price * qty;
    orderId = (await q(`insert into app.orders (public_ref, university_id, business_id, buyer_id, status, fulfilment, pickup_point_id, subtotal_sen, total_sen, commission_policy_id, commission_rate_bps, placed_at, accept_by, completed_at)
                        values ($1,$2,$3,$4,'completed','campus_pickup',$5,$6,$6,$7,500, ${when}, ${when}, ${when} + interval '1 day') returning id`,
      [ref('UH'), m.uni, m.id, b, m.pickup[0], gross, policyId]))[0].id;
    await q(`insert into app.order_items (order_id, listing_id, variant_id, title_snapshot, variant_snapshot, unit_price_sen, quantity, line_total_sen) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [orderId, l.id, v.id, l.title, v.name, v.price, qty, gross]);
    for (const [f, t, a] of [[null, 'pending_acceptance', 'buyer'], ['pending_acceptance', 'accepted', 'seller'], ['accepted', 'preparing', 'seller'], ['preparing', 'ready_for_pickup', 'seller'], ['ready_for_pickup', 'completed', 'seller']])
      await q(`insert into app.order_events (order_id, from_status, to_status, actor_role, created_at) values ($1,$2,$3,$4, ${when})`, [orderId, f, t, a]);
  } else {
    gross = l.price;
    const start = `date_trunc('hour', now() - interval '${daysAgo} days')`;
    bookingId = (await q(`insert into app.bookings (public_ref, university_id, business_id, listing_id, buyer_id, status, starts_at, ends_at, during, price_sen, commission_policy_id, commission_rate_bps, completed_at, created_at)
                          values ($1,$2,$3,$4,$5,'completed', ${start}, ${start} + make_interval(mins => $6), tstzrange(${start}, ${start} + make_interval(mins => $7)), $8, $9, 500, ${start} + interval '2 hours', ${start} - interval '2 days') returning id`,
      [ref('BK'), m.uni, m.id, l.id, b, l.duration, l.duration + l.buffer, gross, policyId]))[0].id;
  }
  const method = rand() < 0.6 ? 'cash' : 'duitnow_qr_direct';
  await q(`insert into app.payments (order_id, booking_id, university_id, business_id, buyer_id, method, status, amount_sen, receipt_no, confirmed_by, confirmed_at, created_at)
           values ($1,$2,$3,$4,$5,$6,'confirmed',$7,$8,$9, ${when} + interval '1 day', ${when})`, [orderId, bookingId, m.uni, m.id, b, method, gross, ref('RC'), m.owner]);
  const c = commission(gross, 500);
  await q(`insert into app.commission_records (university_id, business_id, order_id, booking_id, policy_id, gross_sen, eligible_sen, rate_bps, commission_sen, seller_net_sen, is_synthetic_policy, created_at)
           values ($1,$2,$3,$4,$5,$6,$6,500,$7,$8,true, ${when} + interval '1 day')`, [m.uni, m.id, orderId, bookingId, policyId, gross, c, gross - c]);
  if (rand() < 0.55) {
    await q(`insert into app.reviews (university_id, business_id, listing_id, author_id, order_id, booking_id, rating, body, is_synthetic, created_at)
             values ($1,$2,$3,$4,$5,$6,$7,$8,true, ${when} + interval '2 days')`, [m.uni, m.id, l.id, b, orderId, bookingId, rand() < 0.75 ? 5 : 4, pick(sampleReviews)]);
  }
}
// Open orders for the demo buyer and the bakery, in different states.
{
  const bakery = made[0];
  const brownie = bakery.listings[0];
  for (const st of ['pending_acceptance', 'preparing']) {
    const v = brownie.variants[0];
    const oid = (await q(`insert into app.orders (public_ref, university_id, business_id, buyer_id, status, fulfilment, pickup_point_id, subtotal_sen, total_sen, commission_policy_id, commission_rate_bps, accept_by)
                          values ($1,$2,$3,$4,$5,'campus_pickup',$6,$7,$7,$8,500, now() + interval '10 hours') returning id`, [ref('UH'), bakery.uni, bakery.id, buyer, st, bakery.pickup[0], v.price, policyId]))[0].id;
    await q(`insert into app.order_items (order_id, listing_id, variant_id, title_snapshot, variant_snapshot, unit_price_sen, quantity, line_total_sen) values ($1,$2,$3,$4,$5,$6,1,$6)`, [oid, brownie.id, v.id, brownie.title, v.name, v.price]);
    await q(`insert into app.order_events (order_id, from_status, to_status, actor_role) values ($1,null,'pending_acceptance','buyer')`, [oid]);
    if (st === 'preparing') { await q(`insert into app.order_events (order_id, from_status, to_status, actor_role) values ($1,'pending_acceptance','accepted','seller'),($1,'accepted','preparing','seller')`, [oid]); }
    await q(`insert into app.payments (order_id, university_id, business_id, buyer_id, method, amount_sen) values ($1,$2,$3,$4,'cash',$5)`, [oid, bakery.uni, bakery.id, buyer, v.price]);
  }
}
// Listing rating aggregates (trigger handles inserts; refresh for safety)
await q(`update app.listings l set rating_avg = x.a, rating_count = x.n from (select listing_id, round(avg(rating)::numeric,2) a, count(*)::int n from app.reviews where not is_hidden group by 1) x where x.listing_id = l.id`);
await q('commit');
console.log(`Seeded synthetic data. Demo password for all @demo.unihub.test accounts: ${PASSWORD}`);
await db.end();
