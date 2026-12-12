import 'server-only';
import type { Db } from '@/lib/db';
import { forbidden, invalid, notFound } from '@/lib/errors';
import type { Actor } from './actor';
import { assertCanTransact, businessRole } from './actor';
import { audit } from './audit';
import { notify } from './notify';

type Link = { businessId: string; orderId?: string | null; bookingId?: string | null; requestId?: string | null; listingId?: string | null };

/** Find or create a conversation. Only the buyer or the business can open one; links must belong to that pair. */
export async function openConversation(db: Db, actor: Actor, link: Link): Promise<string> {
  const b = await db.query(`select id, university_id, status from app.seller_businesses where id=$1`, [link.businessId]);
  if (!b.rowCount) throw notFound();
  const biz = b.rows[0];
  let buyerId = actor.id;
  const isSeller = !!businessRole(actor, biz.id);
  const linked = link.orderId ? { table: 'orders', id: link.orderId, col: 'order_id' }
    : link.bookingId ? { table: 'bookings', id: link.bookingId, col: 'booking_id' }
    : link.requestId ? { table: 'service_requests', id: link.requestId, col: 'service_request_id' } : null;
  if (linked) {
    const t = await db.query(`select buyer_id, business_id from app.${linked.table} where id=$1`, [linked.id]);
    if (!t.rowCount || t.rows[0].business_id !== biz.id) throw notFound();
    if (t.rows[0].buyer_id !== actor.id && !isSeller) throw forbidden();
    buyerId = t.rows[0].buyer_id;
    const existing = await db.query(`select id from app.conversations where ${linked.col}=$1`, [linked.id]);
    if (existing.rowCount) return existing.rows[0].id;
  } else {
    if (isSeller) throw invalid('Sellers reply from an existing conversation.');
    assertCanTransact(actor, biz.university_id);
    const existing = await db.query(`select id from app.conversations where business_id=$1 and buyer_id=$2 and order_id is null and booking_id is null and service_request_id is null`, [biz.id, actor.id]);
    if (existing.rowCount) return existing.rows[0].id;
  }
  await assertNotBlockedPair(db, buyerId, biz.id);
  const c = await db.query(
    `insert into app.conversations (university_id, business_id, buyer_id, order_id, booking_id, service_request_id, listing_id) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [biz.university_id, biz.id, buyerId, link.orderId ?? null, link.bookingId ?? null, link.requestId ?? null, link.listingId ?? null]);
  const id = c.rows[0].id as string;
  await db.query(`insert into app.conversation_members (conversation_id, user_id, side) values ($1,$2,'buyer')`, [id, buyerId]);
  await db.query(`insert into app.conversation_members (conversation_id, user_id, side) select $1, user_id, 'seller' from app.business_members where business_id=$2 on conflict do nothing`, [id, biz.id]);
  return id;
}

async function assertNotBlockedPair(db: Db, buyerId: string, businessId: string) {
  const r = await db.query(
    `select 1 from app.blocks bl join app.business_members bm on bm.business_id = $2
      where (bl.blocker_id = bm.user_id and bl.blocked_id = $1) or (bl.blocker_id = $1 and bl.blocked_id = bm.user_id) limit 1`, [buyerId, businessId]);
  if (r.rowCount) throw forbidden('Messaging is blocked between you and this seller.');
}

export async function assertMember(db: Db, actor: Actor, conversationId: string) {
  const r = await db.query(`select c.*, cm.side from app.conversations c join app.conversation_members cm on cm.conversation_id = c.id and cm.user_id = $2 where c.id=$1`, [conversationId, actor.id]);
  if (!r.rowCount) throw notFound('Conversation not found.');
  return r.rows[0];
}

export async function sendMessage(db: Db, actor: Actor, conversationId: string, body: string | null, attachmentMediaId: string | null) {
  const c = await assertMember(db, actor, conversationId);
  if (actor.suspended) throw forbidden();
  const text = body?.trim() || null;
  if (!text && !attachmentMediaId) throw invalid('Write a message.');
  if (text && text.length > 4000) throw invalid('Message is too long.');
  await assertNotBlockedPair(db, c.buyer_id, c.business_id);
  const m = await db.query(`insert into app.messages (conversation_id, sender_id, body, attachment_media_id) values ($1,$2,$3,$4) returning id, created_at`, [conversationId, actor.id, text, attachmentMediaId]);
  await db.query(`update app.conversations set last_message_at = now() where id=$1`, [conversationId]);
  await db.query(`update app.conversation_members set last_read_at = now() where conversation_id=$1 and user_id=$2`, [conversationId, actor.id]);
  const others = await db.query(`select user_id from app.conversation_members where conversation_id=$1 and user_id <> $2`, [conversationId, actor.id]);
  for (const o of others.rows) {
    const recent = await db.query(`select 1 from app.notifications where user_id=$1 and type='message' and link_path=$2 and read_at is null and created_at > now() - interval '10 minutes'`, [o.user_id, `/messages/${conversationId}`]);
    if (!recent.rowCount) await notify(db, o.user_id, 'message', `New message from ${actor.displayName}`, text?.slice(0, 140), `/messages/${conversationId}`);
  }
  return m.rows[0].id as string;
}

export async function listConversations(db: Db, actor: Actor) {
  const r = await db.query(
    `select c.id, c.last_message_at, cm.side, b.name as business_name, p.display_name as buyer_name,
            o.public_ref as order_ref, k.public_ref as booking_ref, sr.public_ref as request_ref,
            (select body from app.messages m where m.conversation_id=c.id and not m.is_hidden order by created_at desc limit 1) as last_body,
            (select count(*)::int from app.messages m where m.conversation_id=c.id and m.sender_id <> $1 and m.created_at > coalesce(cm.last_read_at, 'epoch')) as unread
       from app.conversation_members cm join app.conversations c on c.id = cm.conversation_id
       join app.seller_businesses b on b.id = c.business_id join app.profiles p on p.id = c.buyer_id
       left join app.orders o on o.id = c.order_id left join app.bookings k on k.id = c.booking_id left join app.service_requests sr on sr.id = c.service_request_id
      where cm.user_id = $1 order by coalesce(c.last_message_at, c.created_at) desc limit 100`, [actor.id]);
  return r.rows;
}

export async function unreadCount(db: Db, userId: string) {
  const r = await db.query(
    `select count(*)::int n from app.conversation_members cm join app.messages m on m.conversation_id = cm.conversation_id
      where cm.user_id=$1 and m.sender_id <> $1 and m.created_at > coalesce(cm.last_read_at, 'epoch')`, [userId]);
  return r.rows[0].n as number;
}

export async function readConversation(db: Db, actor: Actor, conversationId: string) {
  const c = await assertMember(db, actor, conversationId);
  const msgs = await db.query(
    `select m.id, m.body, m.created_at, m.sender_id, m.attachment_media_id, m.is_hidden, p.display_name as sender_name, ma.mime_type as attachment_mime
       from app.messages m join app.profiles p on p.id = m.sender_id left join app.media_assets ma on ma.id = m.attachment_media_id
      where m.conversation_id=$1 order by m.created_at asc limit 500`, [conversationId]);
  await db.query(`update app.conversation_members set last_read_at = now() where conversation_id=$1 and user_id=$2`, [conversationId, actor.id]);
  const meta = await db.query(
    `select b.name as business_name, b.slug as business_slug, p.display_name as buyer_name, c.buyer_id, c.business_id, c.order_id, c.booking_id, c.service_request_id,
            o.public_ref as order_ref, k.public_ref as booking_ref, sr.public_ref as request_ref
       from app.conversations c join app.seller_businesses b on b.id = c.business_id join app.profiles p on p.id = c.buyer_id
       left join app.orders o on o.id=c.order_id left join app.bookings k on k.id=c.booking_id left join app.service_requests sr on sr.id=c.service_request_id
      where c.id=$1`, [conversationId]);
  return { conversation: { ...c, ...meta.rows[0] }, messages: msgs.rows };
}

export async function blockUser(db: Db, actor: Actor, targetUserId: string) {
  if (targetUserId === actor.id) throw invalid('You cannot block yourself.');
  await db.query(`insert into app.blocks (blocker_id, blocked_id) values ($1,$2) on conflict do nothing`, [actor.id, targetUserId]);
  await audit(db, { actorId: actor.id, action: 'user.block', entityType: 'user', entityId: targetUserId });
}
export async function unblockUser(db: Db, actor: Actor, targetUserId: string) {
  await db.query(`delete from app.blocks where blocker_id=$1 and blocked_id=$2`, [actor.id, targetUserId]);
}
