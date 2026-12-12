import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool, tx } from '@/lib/db';
import { authenticate, createSession, registerUser, requestPasswordReset, resetPassword, revokeOtherSessions, sessionUserId, verifyEmail } from '@/server/auth';
import { confirmInstitutionalCode, reviewVerification, startInstitutionalVerification, submitDocumentVerification } from '@/server/universities';
import { openConversation, readConversation, sendMessage, blockUser } from '@/server/messaging';
import { createReview } from '@/server/reviews';
import { addToCart, placeOrder, transitionOrder } from '@/server/orders';
import { moderateListing } from '@/server/listings';
import { createReport } from '@/server/reports';
import { setUserSuspended } from '@/server/admin';
import { platformAnalytics } from '@/server/analytics';
import { scopeFor } from '@/server/actor';
import { hmac } from '@/lib/crypto';
import { actor, admin, grant, key, makeBusiness, makeProduct, makeUser, sql, uni } from '../support/fixtures';

afterAll(async () => { await admin.end(); await pool().end(); });

describe('authentication', () => {
  it('register → email token → verified; wrong password refused; reset revokes sessions', async () => {
    const id = await tx({}, (db) => registerUser(db, { email: 'Aisyah@Example.com', password: 'brownies2026', displayName: 'Aisyah' }));
    const mail = (await sql(`select body_text from app.email_outbox where to_email='aisyah@example.com' order by id desc limit 1`))[0].body_text;
    const token = mail.match(/token=([\w-]+)/)[1];
    await tx({}, (db) => verifyEmail(db, token));
    expect((await sql(`select email_verified_at from app.users where id=$1`, [id]))[0].email_verified_at).not.toBeNull();
    await expect(tx({}, (db) => verifyEmail(db, token))).rejects.toThrow(/invalid or has expired/); // single use
    await expect(tx({}, (db) => authenticate(db, 'aisyah@example.com', 'wrong-password1'))).rejects.toThrow(/incorrect/);
    expect(await tx({}, (db) => authenticate(db, 'AISYAH@example.com', 'brownies2026'))).toBe(id);
    const s1 = await tx({}, (db) => createSession(db, id, 'a'));
    const s2 = await tx({}, (db) => createSession(db, id, 'b'));
    const keep = (await tx({}, (db) => sessionUserId(db, s2)))!.sessionId;
    await tx({}, (db) => revokeOtherSessions(db, id, keep));
    expect(await tx({}, (db) => sessionUserId(db, s1))).toBeNull();
    await tx({}, (db) => requestPasswordReset(db, 'aisyah@example.com'));
    const reset = (await sql(`select body_text from app.email_outbox where to_email='aisyah@example.com' order by id desc limit 1`))[0].body_text.match(/token=([\w-]+)/)[1];
    await tx({}, (db) => resetPassword(db, reset, 'newpassword99'));
    expect(await tx({}, (db) => sessionUserId(db, s2))).toBeNull();
    expect(await tx({}, (db) => authenticate(db, 'aisyah@example.com', 'newpassword99'))).toBe(id);
  });

  it('rejects weak passwords and duplicate emails; unknown emails get no reset (no enumeration)', async () => {
    await expect(tx({}, (db) => registerUser(db, { email: 'x@example.com', password: 'short1', displayName: 'X' }))).rejects.toThrow(/10 characters/);
    await tx({}, (db) => registerUser(db, { email: 'dupe@example.com', password: 'longenough1', displayName: 'D' }));
    await expect(tx({}, (db) => registerUser(db, { email: 'DUPE@example.com', password: 'longenough1', displayName: 'D' }))).rejects.toThrow(/already exists/);
    const before = (await sql(`select count(*)::int n from app.email_outbox`))[0].n;
    await tx({}, (db) => requestPasswordReset(db, 'nobody@example.com'));
    expect((await sql(`select count(*)::int n from app.email_outbox`))[0].n).toBe(before);
  });

  it('suspended users cannot sign in and lose their sessions', async () => {
    const adminId = await makeUser({ verifiedAt: null }); await grant(adminId, 'platform_admin', null);
    const id = await tx({}, (db) => registerUser(db, { email: 'sus@example.com', password: 'longenough1', displayName: 'S' }));
    const token = await tx({}, (db) => createSession(db, id, null));
    const a = await actor(adminId);
    await tx({ userId: adminId }, (db) => setUserSuspended(db, a, id, true, 'Spam'));
    expect(await tx({}, (db) => sessionUserId(db, token))).toBeNull();
    await expect(tx({}, (db) => authenticate(db, 'sus@example.com', 'longenough1'))).rejects.toThrow(/suspended/);
  });
});

describe('student verification', () => {
  it('institutional email: wrong domain refused, wrong code counted, right code approves', async () => {
    const u = await uni('utm');
    await sql(`insert into app.university_email_domains (university_id, domain) values ($1,'graduate.utm.example') on conflict do nothing`, [u]);
    const user = await makeUser({ verifiedAt: null });
    const a = await actor(user);
    await expect(tx({ userId: user }, (db) => startInstitutionalVerification(db, a, u, null, 'me@gmail.com'))).rejects.toThrow(/not configured/);
    const req = await tx({ userId: user }, (db) => startInstitutionalVerification(db, a, u, null, 'me@graduate.utm.example'));
    await expect(tx({ userId: user }, (db) => confirmInstitutionalCode(db, a, req, '000000'))).rejects.toThrow(/incorrect/);
    // read the real code from the outbox
    const code = (await sql(`select body_text from app.email_outbox where to_email='me@graduate.utm.example' order by id desc limit 1`))[0].body_text.match(/\b(\d{6})\b/)[1];
    expect(hmac(code)).toBe((await sql(`select code_hash from app.verification_requests where id=$1`, [req]))[0].code_hash);
    await tx({ userId: user }, (db) => confirmInstitutionalCode(db, a, req, code));
    expect((await sql(`select status from app.university_memberships where user_id=$1 and university_id=$2`, [user, u]))[0].status).toBe('approved');
  });

  it('document review is scoped: a UM moderator cannot decide an AIU request; AIU moderator can; rejection allows resubmission', async () => {
    const student = await makeUser({ verifiedAt: null });
    const doc = (await sql(`insert into app.media_assets (owner_id, visibility, storage_key, mime_type, bytes, purpose) values ($1,'private',$2,'application/pdf',100,'verification_document') returning id`, [student, `private/verification_document/${key()}.pdf`]))[0].id;
    const a = await actor(student);
    const aiu = await uni('aiu');
    const req = await tx({ userId: student }, (db) => submitDocumentVerification(db, a, aiu, null, doc));
    const umMod = await makeUser({ verifiedAt: 'um' }); await grant(umMod, 'campus_moderator', 'um');
    const aiuMod = await makeUser({ verifiedAt: 'aiu' }); await grant(aiuMod, 'campus_moderator', 'aiu');
    const um = await actor(umMod), am = await actor(aiuMod);
    await expect(tx({ userId: umMod }, (db) => reviewVerification(db, um, req, 'approved', null))).rejects.toThrow(/permission|not found/i); // RLS hides it entirely
    // RLS: UM moderator cannot even read it
    expect((await tx({ userId: umMod }, (db) => db.query(`select 1 from app.verification_requests where id=$1`, [req]))).rowCount).toBe(0);
    await expect(tx({ userId: aiuMod }, (db) => reviewVerification(db, am, req, 'rejected', ''))).rejects.toThrow(/reason/);
    await tx({ userId: aiuMod }, (db) => reviewVerification(db, am, req, 'rejected', 'Document is blurry'));
    const again = await tx({ userId: student }, (db) => submitDocumentVerification(db, a, aiu, null, doc));
    await tx({ userId: aiuMod }, (db) => reviewVerification(db, am, again, 'approved', null));
    expect((await sql(`select status from app.university_memberships where user_id=$1 and university_id=$2`, [student, aiu]))[0].status).toBe('approved');
    expect((await sql(`select count(*)::int n from app.audit_logs where entity_id=$1`, [again]))[0].n).toBeGreaterThanOrEqual(2);
  });

  it('moderator scope and campus analytics are limited to their university', async () => {
    const mod = await makeUser({ verifiedAt: 'aiu' }); await grant(mod, 'campus_moderator', 'aiu');
    const m = await actor(mod);
    const scope = scopeFor(m, 'analytics.read');
    expect(scope).toEqual([await uni('aiu')]);
    const rows = await tx({ userId: mod }, (db) => platformAnalytics(db, scope as string[]));
    expect(rows.map((r) => r.short_name)).toEqual(['AIU']);
  });
});

describe('messaging, reviews, moderation', () => {
  let sellerId: string, biz: Awaited<ReturnType<typeof makeBusiness>>;
  beforeAll(async () => { sellerId = await makeUser(); biz = await makeBusiness(sellerId); });

  it('only members can read or post; blocking stops new messages', async () => {
    const buyer = await makeUser();
    const b = await actor(buyer);
    const conv = await tx({ userId: buyer }, (db) => openConversation(db, b, { businessId: biz.id }));
    await tx({ userId: buyer }, (db) => sendMessage(db, b, conv, 'Is the brownie box nut-free?', null));
    const s = await actor(sellerId);
    const view = await tx({ userId: sellerId }, (db) => readConversation(db, s, conv));
    expect(view.messages).toHaveLength(1);
    const stranger = await makeUser();
    const x = await actor(stranger);
    await expect(tx({ userId: stranger }, (db) => readConversation(db, x, conv))).rejects.toThrow(/not found/i);
    await expect(tx({ userId: stranger }, (db) => sendMessage(db, x, conv, 'hi', null))).rejects.toThrow(/not found/i);
    // RLS: direct insert as stranger is refused
    await expect(tx({ userId: stranger }, (db) => db.query(`insert into app.messages (conversation_id, sender_id, body) values ($1,$2,'sneaky')`, [conv, stranger]))).rejects.toThrow(/row-level security/);
    await tx({ userId: sellerId }, (db) => blockUser(db, s, buyer));
    await expect(tx({ userId: buyer }, (db) => sendMessage(db, b, conv, 'hello?', null))).rejects.toThrow(/blocked/);
  });

  it('reviews only after completion, once per order', async () => {
    const p = await makeProduct(biz.id, biz.universityId, 800, 3);
    const buyer = await makeUser();
    const b = await actor(buyer);
    await tx({ userId: buyer }, (db) => addToCart(db, b, p.variantId, 1));
    const o = await tx({ userId: buyer }, (db) => placeOrder(db, b, { businessId: biz.id, fulfilment: 'campus_pickup', pickupPointId: biz.pickupPointId, deliveryLocation: null, paymentMethod: 'cash', note: null, idempotencyKey: key() }));
    await expect(tx({ userId: buyer }, (db) => createReview(db, b, { orderId: o.orderId }, 5, 'Great'))).rejects.toThrow(/once the transaction is completed/);
    const s = await actor(sellerId);
    for (const step of ['accept', 'start_preparing', 'mark_ready'] as const) await tx({ userId: sellerId }, (db) => transitionOrder(db, s, o.orderId, step));
    await tx({ userId: buyer }, (db) => transitionOrder(db, b, o.orderId, 'confirm_received'));
    await tx({ userId: buyer }, (db) => createReview(db, b, { orderId: o.orderId }, 5, 'Fudgy and fresh'));
    await expect(tx({ userId: buyer }, (db) => createReview(db, b, { orderId: o.orderId }, 4, 'again'))).rejects.toThrow(/already reviewed/);
    const other = await makeUser(); const ot = await actor(other);
    await expect(tx({ userId: other }, (db) => createReview(db, ot, { orderId: o.orderId }, 1, 'fake'))).rejects.toThrow(/Only the buyer|not found/i); // RLS hides the order
    expect((await sql(`select rating_count, rating_avg from app.listings where id=$1`, [p.listingId]))[0]).toEqual({ rating_count: 1, rating_avg: '5.00' });
  });

  it('reports go to a queue; listing removal is permission-checked and audited', async () => {
    const p = await makeProduct(biz.id, biz.universityId, 800, 3);
    const reporter = await makeUser(); const r = await actor(reporter);
    await tx({ userId: reporter }, (db) => createReport(db, r, 'listing', p.listingId, 'misleading', 'Photo is not the product'));
    await expect(tx({ userId: reporter }, (db) => createReport(db, r, 'listing', p.listingId, 'misleading', null))).rejects.toThrow(/already reported/);
    const s = await actor(sellerId);
    await expect(tx({ userId: sellerId }, (db) => moderateListing(db, s, p.listingId, 'remove', 'x'))).rejects.toThrow(/permission/);
    const mod = await makeUser(); await grant(mod, 'campus_moderator', 'aiu'); const m = await actor(mod);
    await tx({ userId: mod }, (db) => moderateListing(db, m, p.listingId, 'remove', 'Misleading photos'));
    expect((await sql(`select status from app.listings where id=$1`, [p.listingId]))[0].status).toBe('removed');
    expect((await sql(`select count(*)::int n from app.audit_logs where action='listing.remove' and entity_id=$1`, [p.listingId]))[0].n).toBe(1);
  });

  it('audit log is append-only even for the database owner path', async () => {
    await expect(sql(`delete from app.audit_logs where id = (select min(id) from app.audit_logs)`)).rejects.toThrow(/append-only/);
  });
});

describe('retention', () => {
  it('deletes decided verification documents after the retention period but keeps the decision', async () => {
    const { purgeDecidedDocuments } = await import('@/server/universities');
    const { mkdirSync, writeFileSync, existsSync } = await import('node:fs');
    const student = await makeUser({ verifiedAt: null });
    const keyPath = `private/verification_document/${key()}.pdf`;
    mkdirSync(`${process.env.STORAGE_DIR}/private/verification_document`, { recursive: true });
    writeFileSync(`${process.env.STORAGE_DIR}/${keyPath}`, '%PDF-1.4 test');
    const doc = (await sql(`insert into app.media_assets (owner_id, visibility, storage_key, mime_type, bytes, purpose) values ($1,'private',$2,'application/pdf',13,'verification_document') returning id`, [student, keyPath]))[0].id;
    const aiu = await uni('aiu');
    const m = (await sql(`insert into app.university_memberships (user_id, university_id, status) values ($1,$2,'approved') returning id`, [student, aiu]))[0].id;
    const v = (await sql(`insert into app.verification_requests (membership_id, user_id, university_id, method, document_media_id, status, reviewed_at) values ($1,$2,$3,'document',$4,'approved', now() - interval '31 days') returning id`, [m, student, aiu, doc]))[0].id;
    const n = await tx({ system: true }, (db) => purgeDecidedDocuments(db, 30));
    expect(n).toBeGreaterThanOrEqual(1);
    expect(existsSync(`${process.env.STORAGE_DIR}/${keyPath}`)).toBe(false);
    expect((await sql(`select count(*)::int n from app.media_assets where id=$1`, [doc]))[0].n).toBe(0);
    expect((await sql(`select status, document_deleted_at is not null as deleted from app.verification_requests where id=$1`, [v]))[0]).toEqual({ status: 'approved', deleted: true });
  });
});
