# UniHub — Product Requirements

Status: implemented (see IMPLEMENTATION_STATUS.md). The Phases 0–12 brief (MASTER_SPECIFICATION.md) added Airbnb research, the core message “Discover. Support. Connect.”, a Campus Communities page, hackathon story fields, notification preferences and request-based services — all reflected in the build. Defaults in §17 are applied and editable in Admin → Settings / Business Studio. Source of truth for scope is the UniHub Master Prompt; this document turns it into testable requirements. IDs (e.g. `ORD-04`) are referenced by tests and the roadmap.

## 1. Product

- **Name:** UniHub. **Tagline:** Big ideas. Right on campus.
- **What it is:** a campus marketplace connecting student entrepreneurs with students who want their products and services.
- **Mission:** make campus commerce more accessible, organised, trustworthy and convenient.
- **Vision:** a leading student-powered marketplace across Malaysian universities.
- **Locale:** Malaysia Time (`Asia/Kuala_Lumpur`, UTC+8, no daylight saving), Malaysian Ringgit (MYR). English UI at launch; Bahasa Malaysia is a later decision (D-09).

### Problem
Student businesses run on WhatsApp groups, Instagram stories and informal payments: lost contacts, inconsistent prices, double-booked appointments, payment disputes and no order records. UniHub centralises discovery, messaging, ordering, appointments, payment records and business management.

### Non-goals (Phase 0 → MVP)
- Holding buyer funds (escrow) or automatic payouts — UniHub does not receive money for cash or direct DuitNow QR sales.
- Third-party courier integration. Delivery is seller-managed.
- Native mobile apps. The web app is mobile-first and responsive.
- Official university partnerships. Universities appear in a directory only.

## 2. Users and roles

One account per person. Capabilities are additive.

| Role | How it's obtained | Can |
|---|---|---|
| Guest | Not signed in | Browse public campus pages, listings, storefronts, About/legal pages. Cannot message, order, book, review or favourite. |
| Registered (email-verified) | Sign up + verify email | Edit profile, save favourites, submit university affiliation verification. Cannot transact on campus-restricted listings. |
| Verified student (buyer) | Affiliation approved for a university | Order, book, message sellers, review completed transactions — within that university. |
| Seller | Verified student + approved seller business | Everything above, plus Business Studio for their business(es). |
| Campus moderator | Granted by platform admin, scoped to one or more universities | Review affiliation and seller applications, moderate listings/reviews/reports, view orders/bookings/disputes **for their universities only**. |
| Platform administrator | Granted by another admin | Everything, platform-wide; commission configuration; settlements; audit logs. |

Rules: `ROLE-01` all authorisation enforced on the server and in database policies; UI hiding is cosmetic only. `ROLE-02` a moderator acting outside their universities is denied and the attempt is logged. `ROLE-03` sensitive admin actions (role grants, suspensions, commission changes, settlement confirmation, verification decisions) need an explicit permission and write an audit record.

## 3. Universities and isolation

- `UNI-01` Multiple universities, each with one or more campuses. Nothing is hard-coded to a single university.
- `UNI-02` Configurable directory (name, short name, state, campuses, institutional email domains, active flag). AIU, UM, UTM, UKM, USM, UPM, IIUM, UUM and UMPSA are seed examples; the directory carries a visible note that listing does not imply partnership or endorsement.
- `UNI-03` A user picks a "browsing campus"; marketplace pages default to that university.
- `UNI-04` **Isolation boundary is the university.** Transactions (order, booking, message, review) require the buyer to hold an *approved* affiliation with the listing's university. Campus is a filter and a pickup location, not a security boundary.
- `UNI-05` A user may hold affiliations with more than one university (e.g. transfer, joint programme); each needs its own approval.
- `UNI-06` Guest visibility per university is configurable (D-05): default = listing summaries are public, seller contact details never are.

## 4. Authentication and verification

- `AUTH-01` Email + password sign-up, sign-in, sign-out, email verification, forgot/reset password, session management with "sign out of other devices".
- `AUTH-02` Email verification and university-affiliation verification are separate states.
- `AUTH-03` Affiliation paths: (a) **institutional email** — code sent to an address on a configured domain for that university, approve automatically on success; (b) **manual** — upload a student ID or offer letter to private storage, reviewed by a campus moderator or admin.
- `AUTH-04` Affiliation states: `pending`, `approved`, `rejected` (with reason), `expired`, `revoked`. Users see their state and the reason.
- `AUTH-05` Verification documents are readable only by the owner and authorised reviewers via short-lived signed URLs; retention period is a legal decision (L-03).
- `AUTH-06` Account suspension (blocks sign-in and all transactions), recovery via email, profile editing, session revocation.

## 5. Marketplace

### Listing types (`LST-01`)
| Type | Purchase flow | Examples |
|---|---|---|
| `product` | Cart → checkout → order | Baked goods, accessories, clothing, groceries |
| `service_appointment` | Choose slot → booking | Nails, haircut, tutoring session, photography session |
| `service_request` | Request → seller quote → accept → order | Custom design work, laundry batch, delivery run, custom cake |

### Discovery (`MKT-*`)
- `MKT-01` Campus-scoped browse, keyword search (title, description, seller name, tags), category filter, price range, availability (in stock / has slots in next 7 days / accepting requests), minimum seller rating.
- `MKT-02` Sort: relevance, newest, price ascending/descending, rating.
- `MKT-03` Favourites (listings) and saved businesses; recently viewed (per user, server-stored when signed in, session-only for guests).
- `MKT-04` Product detail, service detail and seller storefront pages; related listings (same category and university).
- `MKT-05` Report a listing or seller (reason + note); goes to the moderation queue.

### Initial categories (`MKT-06`)
Food & Snacks · Groceries · Beauty & Nails · Hair & Barber · Campus Delivery · Fashion & Accessories · Tutoring · Digital Services · Photography · Laundry · Handmade Products · Other Campus Services. Categories are data, editable by admins; each declares which listing types it allows.

## 6. Orders (products and accepted quotes)

- `ORD-01` Cart is per user and per seller business at checkout (one order per seller). Cart line quantities are validated against live stock at checkout.
- `ORD-02` All totals computed on the server in integer sen. Client-sent prices are ignored.
- `ORD-03` Checkout is idempotent: the client sends an idempotency key; a retry returns the same order.
- `ORD-04` Stock is reserved atomically at checkout (conditional decrement in one transaction). If any line cannot be reserved, the whole checkout fails with a clear message and nothing is reserved.
- `ORD-05` Fulfilment: `campus_pickup` (seller-defined pickup points) or `seller_delivery` (seller-set fee, campus addresses only).
- `ORD-06` Order states and transitions:

```
pending_acceptance ──seller accepts──▶ accepted ──▶ preparing ──▶ ready_for_pickup ──buyer collects──▶ completed
        │                                 │              └──────▶ out_for_delivery ──delivered──▶ completed
        ├─seller rejects─▶ rejected       └─seller/buyer cancels (before preparing)─▶ cancelled
        ├─buyer cancels──▶ cancelled
        └─acceptance window lapses─▶ expired
```
  Only the listed actor may perform each transition; every transition is recorded in `order_events` with actor and timestamp. Rejected, cancelled and expired orders release reserved stock.
- `ORD-07` Completion is confirmed by the seller; the buyer can confirm too, and can raise a dispute within a window (D-07).
- `ORD-08` Buyers see a timeline with every status change and payment event.

## 7. Bookings (appointment services)

- `BKG-01` Service has duration, optional buffer after, price, location (campus location or "online"), and `requires_approval` (instant vs seller-approved).
- `BKG-02` Seller availability: weekly working hours per weekday, breaks, blocked dates/ranges, minimum notice, maximum days ahead.
- `BKG-03` Slots are computed on the server in Asia/Kuala_Lumpur and returned as UTC instants.
- `BKG-04` A seller cannot hold two overlapping active bookings. Enforced by a database exclusion constraint, not just UI.
- `BKG-05` States: `pending_approval` → `confirmed` → `completed` | `no_show`; and `declined`, `cancelled_by_buyer`, `cancelled_by_seller`, `expired`.
- `BKG-06` Reschedule is one transaction that moves the time range; the overlap constraint still applies; history is kept.
- `BKG-07` Cancellation cut-off and no-show policy are configurable per business (defaults: D-08).

## 8. Payments and commission

- `PAY-01` Methods at launch: **Cash** and **DuitNow QR (direct to seller)**. UniHub does not receive these funds.
- `PAY-02` Sellers upload their own DuitNow QR image; it is shown to buyers at checkout for that seller only. Sellers attest it is their own account.
- `PAY-03` Buyers may submit a payment reference and/or proof image. **A screenshot is evidence, not settlement.** The payment becomes `confirmed` only when the seller confirms receipt, or an authorised admin confirms after review.
- `PAY-04` Payment status is separate from order/booking status: `pending`, `confirmed`, `failed`, `disputed`, `refunded` (full or partial amount recorded).
- `PAY-05` No claim of DuitNow or bank integration appears anywhere in the product or marketing until a licensed provider integration exists. A `PaymentProvider` adapter interface is defined for that future, with no simulated settlement.
- `COM-01` Platform commission is configurable (basis points, effective-dated, optionally per category or university). **The rate is pending founder approval (D-01).**
- `COM-02` A commission record is created when an order or booking is `completed` **and** its payment is `confirmed`. The rate is the policy in force when the order/booking was placed (snapshot stored).
- `COM-03` Each record stores gross, discount, refunded, net eligible amount, rate, commission and seller net. Refunds after commission create a reversing adjustment; records are never edited in place.
- `COM-04` Because UniHub never holds these funds, commission is **owed by the seller**. Business Studio shows outstanding commission; sellers settle by paying UniHub and submitting a reference; an admin confirms; the settlement is allocated to specific commission records.
- `COM-05` Overdue policy (reminders, listing suspension threshold) is a business decision (D-02).

## 9. Messaging and notifications

- `MSG-01` Conversations between a buyer and a seller business, optionally linked to an order, booking or listing. Only members can read or post (server-enforced).
- `MSG-02` Unread counts, attachments (images/PDF, size-limited, scanned for type), report and block. Blocking prevents new messages and new orders between the pair.
- `NTF-01` In-app notifications for order and booking changes, payment confirmations, messages, verification and moderation decisions.
- `NTF-02` Email copies when an email provider is configured; each type can be switched off by the user except security emails.

## 10. Reviews and trust

- `REV-01` One review per completed order or booking, by its buyer, within a window (D-07). Rating 1–5 plus optional text.
- `REV-02` Sellers can reply once. Reviews can be reported and moderated (hidden with reason, never silently edited).
- `REV-03` Badges: **Verified student** (approved affiliation) and **Verified business** (seller business approved by a moderator) are visually distinct.
- `REV-04` Seed/demo reviews are flagged `is_synthetic` and labelled "Demo data" wherever shown; they are excluded from production builds.
- `TRS-01` Reports for listings, sellers, reviews and messages; disputes for orders/bookings/payments with a resolution log.

## 11. Buyer dashboard
Profile · Orders · Appointments · Messages · Saved businesses · Favourites · Payment history · Reviews · Notifications · Support requests · Account settings.

## 12. Seller Business Studio
Onboarding checklist (business profile → payout QR → first listing → availability if offering services → submit for approval) · Store profile · Listings (products with variants/stock, services with duration, request-based services) · Image and video uploads · Availability calendar · Appointments · Orders · Messages · Sales history · Analytics (revenue, order volume, average order value, top listings, booking utilisation) computed from transactions · Commission records and outstanding balance · Settlements · CSV export · Business settings.

## 13. Administration
Users · Universities & campuses · Verification queue · Seller applications · Listing moderation · Order and booking oversight · Payment disputes · Commission policies · Settlements · Reports · Audit log · Platform analytics · Content (founders, hackathon journey, FAQ, legal pages). Moderators see only their universities.

## 14. Public pages
Home · Marketplace · Category pages · Product details · Service details · Seller storefront · About UniHub · Meet the Founders · Become a Seller · How It Works · FAQ · Contact · Privacy Policy · Terms of Service · Community Guidelines. Legal pages show a "Draft — pending professional legal review" banner until approved (L-01).

## 15. Founders and story content
- `FND-01` Founder profiles (name, position, biography, LinkedIn URL, portrait, contribution) are stored as editable content. All text fields are **pending** and render as hidden until filled — no placeholder names.
- `FND-02` Portraits use the supplied originals, cropped to 4:5 with no retouching.
- `FND-03` Hackathon journey entries are editable; an award line is published only when marked `verified` by an admin.

## 16. Key user journeys

1. **First purchase (product).** Land on home → pick campus → browse Food & Snacks → open listing → sign up → verify email → verify affiliation (institutional email code) → add to cart → choose pickup point and Cash → place order → seller accepts → "ready for pickup" notification → collect → seller marks completed and confirms cash → buyer leaves review.
2. **Appointment.** Open a nails service → pick a date → see available slots → book → (if approval required) seller approves → reminder → attend → seller completes → pays by DuitNow QR → submits reference → seller confirms payment → review.
3. **Custom request.** Request a custom birthday cake with notes and date → seller quotes RM85 with pickup date → buyer accepts → becomes an order → normal order flow.
4. **Becoming a seller.** Verified student → Become a Seller → business details, category, pickup points → upload DuitNow QR → first listing → submit → moderator approves → storefront live.
5. **Commission settlement.** Seller sees RM12.40 outstanding → pays UniHub's account → submits reference → admin confirms → records marked settled → receipt available.
6. **Moderator review.** Opens queue scoped to their university → views ID via signed URL → approves/rejects with reason → audit record written → student notified.

## 17. Business rules summary (defaults pending confirmation)

| Rule | Proposed default | Decision ID |
|---|---|---|
| Commission rate | Not set — blocks commission go-live | D-01 |
| Commission overdue threshold | Reminder at 14 days; listings paused at 30 days | D-02 |
| Order acceptance window | 12 hours, then `expired` | D-06 |
| Review / dispute window | 7 days after completion | D-07 |
| Booking cancellation cut-off | 3 hours before start; later = late cancel | D-08 |
| No-show | Seller may mark no-show 15 min after start; 3 no-shows in 60 days → buyer must be approved for instant booking | D-08 |
| Max delivery fee | Seller-set, capped at RM10 | D-10 |
| Minimum seller age | 18, or a parental-consent path | L-04 |

## 18. Acceptance standard
A requirement is **implemented** only when its code is merged, its automated tests pass in CI, and it is listed in `docs/IMPLEMENTATION_STATUS.md` with the test file that covers it.
