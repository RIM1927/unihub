# Implementation Plan (Phases 0–12) and how it was executed

| # | Phase | Work done | Verified by |
|---|---|---|---|
| 0 | Research & strategy | 8 competitor sites + creative sources; PRD, journeys, business rules | Docs with source list and access log |
| 1 | Brand & UI/UX | Wordmark, favicon, tokens, editorial layouts, typographic media slots, listing tiles | Screenshot review, axe |
| 2 | Foundation & DB | Next.js 16 app, Postgres migrations (constraints, exclusion, triggers, RLS), seed, CI | 49 Vitest tests, build |
| 3 | Auth & verification | In-app auth, sessions, email tokens, institutional email codes, document review, retention | trust.test.ts, E2E |
| 4 | Marketplace | Campus marketplaces, filters, product/service/request pages, storefronts, favourites, recently viewed, reports, buyer dashboard | E2E buyer journey |
| 5 | Business Studio | Onboarding, storefront editor, listings/variants/stock/media, availability, orders/bookings/requests, customers, reviews, analytics, finance, CSV | E2E seller journey |
| 6 | Orders & bookings | Idempotent checkout, stock reservation, state machine, slot engine, reschedule, no-show | Concurrency tests |
| 7 | Payments & finance | Manual ledger, evidence, refunds, disputes, commission, settlements, reconciliation | finance.test.ts |
| 8 | Messaging & trust | Conversations, attachments, blocking, notifications & preferences, reviews, moderation | trust.test.ts, E2E |
| 9 | Administration | Scoped admin/moderator dashboard, audit log, exports | E2E admin journey |
| 10 | Founders & marketing | About, Founders, Become a Seller, How It Works, Campuses, FAQ, Contact, legal drafts | axe, screenshots |
| 11 | Security & QA | CSP nonce, headers, rate limits, upload sniffing, a11y fixes, Lighthouse | quality.spec.ts, Lighthouse |
| 12 | GitHub & deployment | CI workflow, deployment guide, runbooks | **Blocked** on repository and hosting |

Parallel workstreams: the Business Studio and Administration UIs were built concurrently by separate agents with strict file ownership; shared-service bugs they reported were fixed centrally and covered by tests.
