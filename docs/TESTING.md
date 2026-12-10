# Testing Strategy

Rule: nothing is reported as passing unless it was run and the output recorded. Nothing is marked implemented without a test reference in `IMPLEMENTATION_STATUS.md`.

## Layers
| Layer | Tool | What it covers | Where |
|---|---|---|---|
| Unit | Vitest | Pure logic: money formatting/arithmetic, slot generation, state-transition tables, permission policies, Zod schemas | `tests/unit` |
| Database | Vitest + Supabase local stack (Phase 1+); PGlite for fast schema checks | Constraints, RLS matrix, transactional functions, concurrency | `tests/db`, `tests/integration` |
| Integration | Vitest against local Supabase | Server actions end-to-end without a browser: checkout, booking, payment confirmation, commission | `tests/integration` |
| End-to-end | Playwright (Chromium, WebKit; mobile 390×844 and desktop 1440×900) | User journeys in the PRD §16 | `tests/e2e` |
| Accessibility | @axe-core/playwright + manual checklist | WCAG 2.2 AA | `tests/e2e/a11y` |
| Performance | Lighthouse CI | Budgets per roadmap | CI |

## Required suites (from the Master Prompt)
Registration & auth · Student verification · Role enforcement · Cross-campus isolation · Seller onboarding · Listing creation · Search & filtering · Checkout · Inventory concurrency · Booking concurrency · Payment confirmation · Commission calculations · Refunds · Messaging authorisation · Reviews · Admin actions · Mobile responsiveness · Accessibility.

## Concurrency testing approach
Open N real database connections, start all transactions behind a barrier, release together, then assert invariants (stock ≥ 0, sold = initial − remaining, exactly one booking per slot). Run each test 20× in CI nightly to catch flakiness.

## Data
- Synthetic seed only (`is_synthetic` where visible). Names are obviously fictional ("Demo Bakery 01"). No real student data in tests, fixtures or screenshots.
- Founder portraits are not used in test fixtures.

## Phase 0 results (executed 11 Dec 2026)
| Check | Command | Result |
|---|---|---|
| Schema draft constraints | `node tests/db/schema-draft.check.mjs supabase/schema-draft.sql` (with `@electric-sql/pglite@0.6.3`) | **20 passed, 0 failed** |
| Palette contrast | Python WCAG luminance calculation (values in DESIGN_SYSTEM.md §2) | Computed; all text pairs ≥ 4.5:1, control borders ≥ 3:1 |

No application tests exist yet because no application code exists yet.
