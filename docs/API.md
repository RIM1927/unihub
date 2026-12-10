# Server Interface

UniHub has no public REST API. Mutations are **Next.js server actions** (POSTed by forms, protected by Next's origin checks) and a few **route handlers**. Every mutation re-checks the session and permissions on the server.

## Route handlers
| Method & path | Auth | Purpose |
|---|---|---|
| `GET /media/[id]` | Public media: anyone. Private media: owner or authorised party (re-checked per request) | Serves stored files. Private responses: `Cache-Control: private, no-store`, sandbox CSP, PDFs as attachment |
| `GET /search?q=` | none | Redirects to the visitor's campus marketplace with the query |
| `GET /messages/new?order=|booking=|request=` | signed in, party to the transaction | Finds or creates the linked conversation, redirects to it |
| `GET /studio/export?b=&kind=&from=&to=` | business member | CSV of transactions or commission records |
| `GET /admin/export/[kind]` | staff, scoped | CSV of payments, commission, reconciliation, audit |
| `GET /api/cron` | `Authorization: Bearer CRON_SECRET` | Scheduled jobs (see ARCHITECTURE.md) |

## Server actions (by file)
- `actions/session.ts` — `chooseCampus`, `signUp`, `signIn`, `signOut`, `verifyEmailAction` (POST-only), `resendVerification`, `forgotPassword`, `resetPasswordAction`, `changePasswordAction`, `signOutOthers`.
- `actions/buyer.ts` — cart (`addToCartAction`, `setQuantityAction`), `checkoutAction` (idempotency key), `buyerOrderAction` (cancel/confirm received), `bookAction`, `buyerBookingAction`, `rescheduleAction`, `requestAction`, `acceptQuoteAction`, `withdrawRequestAction`, `evidenceAction`, `refundRequestAction`, `disputeAction`, `reviewAction`, `reportAction`, `favouriteAction`, `saveBusinessAction`, verification (`startEmailVerificationAction`, `confirmCodeAction`, `documentVerificationAction`), messaging (`sendMessageAction`, `startConversation`, `blockAction`), notifications and settings.
- `actions/studio.ts` — business create/update, media uploads, pickup points, listings/variants/stock/media, availability, order/booking transitions, payment confirmation/refunds, quotes, review replies, settlements.
- `actions/admin.ts` — verification and business review, listing/review moderation, reports, disputes, reviewer payment confirmation, commission policies, settlements, users/roles, universities/domains/campuses, categories, founders/hackathon content, settings, retention purge.
- `actions/public.ts` — `contactAction` (honeypot + rate limit).

## Conventions
- Return type `ActionResult = { ok: true, data?, message? } | { ok: false, error }`; errors are user-safe.
- Rate limits: sign-in (per IP and per email), sign-up, password reset, verification codes/uploads, checkout, bookings, requests, messages, reports, contact.
- All IDs are validated as UUIDs before use; all SQL is parameterised.
