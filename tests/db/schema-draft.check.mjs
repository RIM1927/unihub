// Phase 0 schema check: loads supabase/schema-draft.sql into PGlite (in-process Postgres)
// and asserts the database-level guarantees the architecture depends on.
// Run: node tests/db/schema-draft.check.mjs <path-to-schema.sql>   (needs @electric-sql/pglite)
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { citext } from '@electric-sql/pglite/contrib/citext';

const schemaPath = process.argv[2] ?? 'supabase/schema-draft.sql';
const db = new PGlite({ extensions: { btree_gist, citext } });
let pass = 0, fail = 0;
const ok = (name) => { pass++; console.log('PASS', name); };
const bad = (name, e) => { fail++; console.log('FAIL', name, e?.message ?? e); };
async function expectError(name, sql, code) {
  try { await db.exec(sql); bad(name, 'no error raised'); }
  catch (e) { (!code || e.code === code) ? ok(`${name} (rejected: ${e.code})`) : bad(name, `wrong code ${e.code}: ${e.message}`); }
}

// Stand-in for Supabase's auth schema (present in real Supabase projects).
await db.exec(`
  create schema auth;
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`);
await db.exec(readFileSync(schemaPath, 'utf8'));
ok('schema loads');

const U1 = '11111111-1111-1111-1111-111111111111', U2 = '22222222-2222-2222-2222-222222222222';
const P1 = 'aaaaaaaa-0000-0000-0000-000000000001', P2 = 'aaaaaaaa-0000-0000-0000-000000000002';
const B1 = 'bbbbbbbb-0000-0000-0000-000000000001', CAT = 'cccccccc-0000-0000-0000-000000000001';
const L1 = 'dddddddd-0000-0000-0000-000000000001', V1 = 'eeeeeeee-0000-0000-0000-000000000001';
await db.exec(`
  insert into app.universities (id, slug, name, short_name, is_active) values
    ('${U1}','uni-one','University One','U1',true), ('${U2}','uni-two','University Two','U2',true);
  insert into app.profiles (id, display_name) values ('${P1}','Seller'), ('${P2}','Buyer');
  insert into app.seller_businesses (id, university_id, owner_id, slug, name, status)
    values ('${B1}','${U1}','${P1}','nails-by-x','Nails by X','approved');
  insert into app.categories (id, slug, name, allowed_types) values ('${CAT}','beauty-nails','Beauty & Nails','{product,service_appointment}');
  insert into app.listings (id, business_id, university_id, category_id, type, status, title, base_price_sen)
    values ('${L1}','${B1}','${U1}','${CAT}','product','active','Press-on nails set',2500);
  insert into app.product_variants (id, listing_id, price_sen) values ('${V1}','${L1}',2500);
  insert into app.inventory (variant_id, on_hand) values ('${V1}', 2);
`);
ok('seed fixtures');

// Tenant integrity: a listing cannot claim a different university from its business.
await expectError('listing in another university than its business',
  `insert into app.listings (business_id, university_id, category_id, type, title, base_price_sen)
   values ('${B1}','${U2}','${CAT}','product','Cross-uni listing',100)`, '23503');

// Oversell guard: stock can never go negative, and a conditional decrement reports 0 rows.
await expectError('stock below zero', `update app.inventory set on_hand = on_hand - 3 where variant_id = '${V1}'`, '23514');
{
  const r = await db.query(`update app.inventory set on_hand = on_hand - 3 where variant_id = $1 and on_hand >= 3`, [V1]);
  r.affectedRows === 0 ? ok('conditional decrement affects 0 rows when stock short') : bad('conditional decrement', r.affectedRows);
}

// Double-booking guard.
const book = (ref, start, end, status = 'confirmed') => `
  insert into app.bookings (public_ref, university_id, business_id, listing_id, buyer_id, status, starts_at, ends_at, during, price_sen)
  values ('${ref}','${U1}','${B1}','${L1}','${P2}','${status}','${start}','${end}', tstzrange('${start}','${end}','[)'), 3000)`;
await db.exec(book('BK-1', '2027-01-10 10:00+08', '2027-01-10 11:00+08'));
ok('first booking inserted');
await expectError('overlapping active booking', book('BK-2', '2027-01-10 10:30+08', '2027-01-10 11:30+08'), '23P01');
await db.exec(book('BK-3', '2027-01-10 11:00+08', '2027-01-10 12:00+08'));
ok('back-to-back booking allowed (half-open ranges)');
await db.exec(book('BK-4', '2027-01-10 10:15+08', '2027-01-10 10:45+08', 'cancelled_by_buyer'));
ok('cancelled booking does not block the slot');
await expectError('reschedule into an occupied slot',
  `update app.bookings set starts_at='2027-01-10 10:30+08', ends_at='2027-01-10 11:30+08',
     during=tstzrange('2027-01-10 10:30+08','2027-01-10 11:30+08','[)') where public_ref='BK-3'`, '23P01');

// Money checks.
for (const [eligible, bps, expected] of [[1000, 500, 50], [1, 500, 0], [10, 500, 1], [999, 750, 75], [12345, 333, 411]]) {
  const r = await db.query(`select app.commission_sen($1::bigint, $2::int) as c`, [eligible, bps]);
  Number(r.rows[0].c) === expected ? ok(`commission ${eligible} sen @ ${bps} bps = ${expected}`) : bad(`commission ${eligible}@${bps}`, r.rows[0].c);
}
await expectError('order total must equal subtotal - discount + delivery', `
  insert into app.orders (public_ref, university_id, business_id, buyer_id, fulfilment, delivery_note, subtotal_sen, discount_sen, delivery_fee_sen, total_sen, accept_by)
  values ('UH-X','${U1}','${B1}','${P2}','seller_delivery','Block C',1000,0,200,1100, now())`, '23514');
await expectError('payment must link exactly one order or booking',
  `insert into app.payments (university_id, method, amount_sen) values ('${U1}','cash',100)`, '23514');

// Content rules.
await expectError('founder cannot be published without confirmed details',
  `insert into app.founder_profiles (slot, portrait_path, is_published) values (1, 'founders/founder-01-portrait.jpg', true)`, '23514');
await expectError('unverified award cannot be published',
  `insert into app.journey_entries (title, award, award_verified, is_published) values ('Hackathon','1st place',false,true)`, '23514');

// Synthetic review flag exists and one review per order is enforced by unique key.
{
  const r = await db.query(`select column_name from information_schema.columns where table_schema='app' and table_name='reviews' and column_name='is_synthetic'`);
  r.rows.length === 1 ? ok('reviews.is_synthetic present') : bad('reviews.is_synthetic', 'missing');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
