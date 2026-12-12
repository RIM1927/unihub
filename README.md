<p>
  <img src="public/brand/unihub-wordmark.svg" alt="UniHub" height="40">
</p>

# UniHub

**Big ideas. Right on campus.** — *Discover. Support. Connect.*

UniHub is a marketplace for student businesses at Malaysian universities. Students order homemade food, book nail, barber, tutoring and photography appointments, and request custom work from other students on their campus, with one clear record of every order, booking, message and payment.

![UniHub homepage](docs/screenshots/home-desktop.png)

## What works today
- **Multi-university marketplace**: campus directory, campus-scoped browsing, search, category/price/availability/rating filters, sorting, pagination, storefronts, favourites, recently viewed, reports.
- **Three ways to buy**: products through a cart and idempotent checkout; appointments from real open slots; request-based services with written quotes.
- **Accounts and verification**: email + password, email confirmation, password reset, session revocation; student affiliation by institutional email code or document review by a campus moderator; private documents deleted after 30 days.
- **Business Studio** for sellers: onboarding checklist, storefront editor, listings with options and stock, availability (hours, breaks, blocked dates), orders, bookings, quotes, customers, reviews, analytics from real transactions, commission and settlements, CSV export.
- **Payments that don't pretend**: cash or the seller's own DuitNow QR, paid directly to the seller; evidence never confirms a payment; the seller confirms; refunds and disputes are recorded. UniHub doesn't hold money.
- **Commission engine**: configurable, snapshotted per transaction, immutable ledger, refund adjustments, seller settlement workflow, reconciliation. *The commercial rate is pending founder approval; only a clearly labelled development policy exists.*
- **Trust**: buyer–seller messaging (order/booking-linked, attachments, blocking), notifications with preferences, reviews only from completed transactions, moderation, disputes, audit log.
- **Administration**: platform admins and campus moderators with separate, university-scoped permissions.

| Marketplace | Business Studio | Administration |
|---|---|---|
| ![Marketplace](docs/screenshots/marketplace-desktop.png) | ![Seller dashboard](docs/screenshots/seller-dashboard.png) | ![Admin](docs/screenshots/admin-dashboard.png) |

Demo businesses, listings and reviews in development builds are **synthetic and labelled "Demo data"**.

## Stack
Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · PostgreSQL 16 (row-level security, exclusion constraints) · Zod · Recharts · sharp · Vitest · Playwright + axe · GitHub Actions. Fonts: Space Grotesk and Manrope (SIL OFL, self-hosted).

## Getting started
Requirements: Node 20.9+ (22 recommended), PostgreSQL 16 with `btree_gist` and `citext`.

```bash
npm ci
createdb unihub_dev            # and unihub_test, unihub_e2e for tests
cp .env.example .env.local     # fill DATABASE_URL, DATABASE_ADMIN_URL, APP_DB_PASSWORD, APP_HASH_SECRET
npm run db:migrate             # creates the unihub_app role, applies migrations
npm run db:seed                # synthetic demo data (development only)
npm run dev                    # http://localhost:3000
```
Demo accounts (development seed only, password `demo-password-2026`): `buyer@demo.unihub.test`, `seller.bakery@demo.unihub.test`, `seller.nails@demo.unihub.test`, `moderator.aiu@demo.unihub.test`, `admin@demo.unihub.test`. Without an email provider, emails appear at `/dev/mail`.

## Tests
```bash
npm test                 # 49 unit + PostgreSQL integration tests (incl. concurrency and financial integrity)
npm run build && npx playwright test   # 28 E2E, accessibility, responsive and screenshot tests
```
Results and Lighthouse measurements: [docs/TESTING.md](docs/TESTING.md).

## Documentation
[Master specification](docs/MASTER_SPECIFICATION.md) · [Requirements](docs/PRODUCT_REQUIREMENTS.md) · [Competitor research](docs/COMPETITOR_RESEARCH.md) · [Design system](docs/DESIGN_SYSTEM.md) · [Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [Server interface](docs/API.md) · [Financial system](docs/FINANCIAL_SYSTEM.md) · [Security](docs/SECURITY.md) · [Media manifest](docs/MEDIA_MANIFEST.md) · [Testing](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md) · [Status](docs/IMPLEMENTATION_STATUS.md) · [Decisions](docs/DECISIONS.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md) · [Next actions](docs/NEXT_ACTIONS.md)

## Status
Not deployed. Legal pages are drafts pending professional review. University names appear as a directory only; no partnership or endorsement is implied.
