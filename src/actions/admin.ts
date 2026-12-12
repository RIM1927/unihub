'use server';
import { authed, bool, int, reqStr, str, uuid } from '@/lib/action';
import { AppError, type ActionResult } from '@/lib/errors';
import { parseRinggit } from '@/lib/money';
import { reviewVerification, purgeDecidedDocuments } from '@/server/universities';
import { reviewBusiness } from '@/server/businesses';
import { moderateListing } from '@/server/listings';
import { moderateReview } from '@/server/reviews';
import { handleReport } from '@/server/reports';
import { confirmPayment, resolveDispute } from '@/server/payments';
import { createPolicy, reviewSettlement } from '@/server/commission';
import { assertCan } from '@/server/actor';
import {
  addCampus, addEmailDomain, createUniversity, grantRole, removeEmailDomain, revokeRole, revokeUserSessions,
  saveHackathonEntry, setSetting, setUserSuspended, updateFounder, updateUniversity, upsertCategory,
} from '@/server/admin';

type R = ActionResult<unknown> | null;
const rv = { revalidate: ['/admin'] };

/** "2.5" → 250 basis points, exactly (max two decimals). */
function percentToBps(input: string): number {
  const m = input.trim().replace(/%$/, '').match(/^(\d{1,2})(?:\.(\d{1,2}))?$/);
  if (!m) throw new AppError('invalid', 'Enter a percentage like 5 or 2.5 (up to two decimals).');
  return Number(m[1]) * 100 + (m[2] ? Number(m[2].padEnd(2, '0')) : 0);
}

export async function reviewVerificationAction(_: R, fd: FormData) {
  const decision = str(fd, 'decision') === 'approved' ? 'approved' : 'rejected';
  return authed((db, a) => reviewVerification(db, a, uuid(fd, 'id'), decision, str(fd, 'reason')), { ...rv, message: `Request ${decision}.` });
}

export async function purgeDocumentsAction(_: R) {
  return authed(async (db, a) => {
    assertCan(a, 'verification.review', null);
    const n = await purgeDecidedDocuments(db, 30);
    return n;
  }, rv).then((r) => (r.ok ? { ...r, message: `Retention cleanup removed ${String(r.data)} document reference(s) decided more than 30 days ago.` } : r));
}

export async function reviewBusinessAction(_: R, fd: FormData) {
  const d = str(fd, 'decision');
  if (!d || !['approved', 'rejected', 'suspended', 'reinstated'].includes(d)) return { ok: false as const, error: 'Choose a decision.' };
  return authed((db, a) => reviewBusiness(db, a, uuid(fd, 'id'), d as 'approved', str(fd, 'reason'), bool(fd, 'verified')), { ...rv, message: `Business ${d}.` });
}

export async function moderateListingAction(_: R, fd: FormData) {
  const act = str(fd, 'act') === 'restore' ? 'restore' : 'remove';
  return authed((db, a) => moderateListing(db, a, uuid(fd, 'id'), act, str(fd, 'reason')), { ...rv, message: act === 'remove' ? 'Listing removed.' : 'Listing restored (paused; the seller can reactivate it).' });
}

export async function moderateReviewAction(_: R, fd: FormData) {
  const hide = str(fd, 'act') !== 'restore';
  return authed((db, a) => moderateReview(db, a, uuid(fd, 'id'), hide, str(fd, 'reason')), { ...rv, message: hide ? 'Review hidden.' : 'Review restored.' });
}

export async function handleReportAction(_: R, fd: FormData) {
  const status = str(fd, 'status') === 'actioned' ? 'actioned' : 'dismissed';
  return authed((db, a) => handleReport(db, a, uuid(fd, 'id'), status, str(fd, 'note') ?? ''), { ...rv, message: `Report ${status}.` });
}

export async function resolveDisputeAction(_: R, fd: FormData) {
  const outcome = str(fd, 'outcome');
  if (!outcome || !['resolved_buyer', 'resolved_seller', 'closed'].includes(outcome)) return { ok: false as const, error: 'Choose an outcome.' };
  const refundRaw = str(fd, 'refund');
  let refund = 0;
  if (refundRaw) {
    const p = parseRinggit(refundRaw);
    if (p === null) return { ok: false as const, error: 'Enter the refund as an amount like 12.50.' };
    refund = p;
  }
  if (refund > 0 && outcome !== 'resolved_buyer') return { ok: false as const, error: 'Refunds can only be recorded when resolving in the buyer’s favour.' };
  return authed((db, a) => resolveDispute(db, a, uuid(fd, 'id'), outcome as 'closed', str(fd, 'note') ?? '', refund), { ...rv, message: 'Dispute resolved.' });
}

export async function confirmPaymentAction(_: R, fd: FormData) {
  return authed((db, a) => confirmPayment(db, a, uuid(fd, 'id')), rv).then((r) =>
    r.ok ? { ...r, message: r.data === 'already_confirmed' ? 'This payment was already confirmed.' : 'Payment confirmed by reviewer.' } : r);
}

export async function createPolicyAction(_: R, fd: FormData) {
  return authed(async (db, a) => {
    const rateBps = percentToBps(reqStr(fd, 'rate', 'Rate'));
    const from = str(fd, 'effectiveFrom');
    const effectiveFrom = from ? new Date(`${from}:00+08:00`) : new Date();
    if (Number.isNaN(effectiveFrom.getTime())) throw new AppError('invalid', 'Enter a valid start date and time.');
    return createPolicy(db, a, {
      label: reqStr(fd, 'label', 'Label'), rateBps, effectiveFrom, isSynthetic: bool(fd, 'synthetic'),
      universityId: str(fd, 'universityId'), categoryId: str(fd, 'categoryId'),
    });
  }, { ...rv, message: 'Policy created. It applies to new orders and bookings only.' });
}

export async function reviewSettlementAction(_: R, fd: FormData) {
  const d = str(fd, 'decision') === 'confirmed' ? 'confirmed' : 'rejected';
  return authed((db, a) => reviewSettlement(db, a, uuid(fd, 'id'), d, str(fd, 'note')), { ...rv, message: `Settlement ${d}.` });
}

export async function suspendUserAction(_: R, fd: FormData) {
  const suspend = str(fd, 'act') !== 'restore';
  return authed((db, a) => setUserSuspended(db, a, uuid(fd, 'id'), suspend, str(fd, 'reason')), { ...rv, message: suspend ? 'User suspended and signed out.' : 'User restored.' });
}

export async function revokeSessionsAction(_: R, fd: FormData) {
  return authed((db, a) => revokeUserSessions(db, a, uuid(fd, 'id')), { ...rv, message: 'All sessions revoked.' });
}

export async function grantRoleAction(_: R, fd: FormData) {
  const role = str(fd, 'role') === 'platform_admin' ? 'platform_admin' : 'campus_moderator';
  return authed((db, a) => grantRole(db, a, uuid(fd, 'id'), role, str(fd, 'universityId')), { ...rv, message: 'Role granted.' });
}

export async function revokeRoleAction(_: R, fd: FormData) {
  return authed((db, a) => revokeRole(db, a, uuid(fd, 'roleId')), { ...rv, message: 'Role revoked.' });
}

export async function createUniversityAction(_: R, fd: FormData) {
  return authed((db, a) => createUniversity(db, a, {
    slug: reqStr(fd, 'slug', 'Slug').toLowerCase(), name: reqStr(fd, 'name', 'Name'), shortName: reqStr(fd, 'shortName', 'Short name'), state: str(fd, 'state'),
  }), { ...rv, message: 'University added (inactive until you activate it).' });
}

export async function updateUniversityAction(_: R, fd: FormData) {
  return authed((db, a) => updateUniversity(db, a, uuid(fd, 'id'), {
    name: reqStr(fd, 'name', 'Name'), shortName: reqStr(fd, 'shortName', 'Short name'), state: str(fd, 'state'),
    publicBrowsing: bool(fd, 'publicBrowsing'), isActive: bool(fd, 'isActive'),
  }), { ...rv, message: 'University settings saved.' });
}

export async function domainAction(_: R, fd: FormData) {
  const remove = str(fd, 'act') === 'remove';
  return authed((db, a) => (remove ? removeEmailDomain(db, a, uuid(fd, 'id'), reqStr(fd, 'domain', 'Domain')) : addEmailDomain(db, a, uuid(fd, 'id'), reqStr(fd, 'domain', 'Domain'))),
    { ...rv, message: remove ? 'Domain removed.' : 'Domain added.' });
}

export async function addCampusAction(_: R, fd: FormData) {
  return authed((db, a) => addCampus(db, a, uuid(fd, 'id'), reqStr(fd, 'name', 'Campus name'), str(fd, 'city')), { ...rv, message: 'Campus added.' });
}

export async function upsertCategoryAction(_: R, fd: FormData) {
  const types = ['product', 'service_appointment', 'service_request'].filter((t) => bool(fd, `type_${t}`));
  return authed((db, a) => upsertCategory(db, a, {
    id: str(fd, 'id') ?? undefined, slug: reqStr(fd, 'slug', 'Slug').toLowerCase(), name: reqStr(fd, 'name', 'Name'),
    description: str(fd, 'description'), allowedTypes: types, sortOrder: int(fd, 'sortOrder') ?? 0, isActive: bool(fd, 'isActive'),
  }), { ...rv, message: 'Category saved.' });
}

export async function updateFounderAction(_: R, fd: FormData) {
  const slot = int(fd, 'slot');
  if (!slot) return { ok: false as const, error: 'Invalid slot.' };
  return authed((db, a) => updateFounder(db, a, slot, {
    fullName: str(fd, 'fullName'), position: str(fd, 'position'), biography: str(fd, 'biography'), contribution: str(fd, 'contribution'),
    linkedinUrl: str(fd, 'linkedinUrl'), altText: str(fd, 'altText'), consent: bool(fd, 'consent'), publish: bool(fd, 'publish'),
  }), { ...rv, message: `Founder ${slot} saved.` });
}

export async function saveHackathonAction(_: R, fd: FormData) {
  return authed((db, a) => saveHackathonEntry(db, a, {
    id: str(fd, 'id') ?? undefined, hackathonName: str(fd, 'hackathonName'), eventDate: str(fd, 'eventDate'), teamInfo: str(fd, 'teamInfo'),
    motivation: str(fd, 'motivation'), journey: str(fd, 'journey'), achievement: str(fd, 'achievement'), award: str(fd, 'award'),
    awardVerified: bool(fd, 'awardVerified'), verificationSourceUrl: str(fd, 'verificationSourceUrl'), publish: bool(fd, 'publish'),
  }), { ...rv, message: 'Hackathon entry saved.' });
}

export async function saveSettingsAction(_: R, fd: FormData) {
  return authed(async (db, a) => {
    for (const k of ['order_accept_window_hours', 'review_window_days', 'dispute_window_days'] as const) {
      const v = int(fd, k);
      if (v === null || v < 1 || v > 720) throw new AppError('invalid', `${k.replace(/_/g, ' ')} must be 1–720.`);
      await setSetting(db, a, k, v);
    }
    await setSetting(db, a, 'contact', { email: str(fd, 'contactEmail'), phone: str(fd, 'contactPhone'), address: str(fd, 'contactAddress') });
  }, { ...rv, message: 'Settings saved.' });
}
