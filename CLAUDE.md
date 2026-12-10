# CLAUDE.md — UniHub working context

Read this first in every session. It is the short version; the full specification is `docs/MASTER_PROMPT.md`.

## What UniHub is
A campus marketplace for Malaysian universities connecting student entrepreneurs with students who need their products and services. Tagline: **Big ideas. Right on campus.** Supports physical products, appointment services and request-based services. Multi-university; Asia/Kuala_Lumpur time; MYR.

## Current phase
**Phase 0 complete, awaiting founder review. Do not start Phase 1 until the review is recorded in `docs/IMPLEMENTATION_STATUS.md`.**
Next phase plan and acceptance criteria: `docs/ROADMAP.md`. Open questions: `docs/OPEN_DECISIONS.md`.

## Non-negotiable rules
1. **Never invent** founder names/bios/awards, competitor findings, media licences, statistics, testimonials, reviews or payment integrations. Unknown = `null` + a row in OPEN_DECISIONS.
2. **Money:** integer sen (`bigint`), commission in basis points, computed on the server/DB. Never floats.
3. **Authorisation is server-side** (policy check + Postgres RLS). UI hiding is cosmetic.
4. **University is the isolation boundary.** Every tenant row has `university_id`; transactions require an approved membership in that university.
5. **Payments:** Cash and seller-owned DuitNow QR only. UniHub never holds these funds. Evidence ≠ settlement; only the seller or an admin confirms. No "escrow", "protection" or "guarantee" wording. No simulated provider outside tests.
6. **Commission** is owed by sellers and settled through an auditable workflow; the rate is **pending (D-01)** — no default rate in code or seed.
7. **Bookings** rely on the gist exclusion constraint; **stock** on the non-negative check + conditional decrement. Don't replace these with app-level checks.
8. **Founder photos:** use supplied originals and their 4:5 crops only. No retouching, background replacement or generated faces.
9. **Media:** every production asset needs a `docs/MEDIA_MANIFEST.md` row and a local copy. Pinterest is inspiration only. No AI-generated imagery or people.
10. **Universities:** directory examples only; never imply partnership or endorsement.
11. **Tests:** never report a test as passing unless it ran; never mark a feature done without a test reference.
12. **Git:** work on `phase/N-name` branches; don't merge unverified work; don't overwrite unrelated work; don't claim a push unless Git confirms it.

## Design direction (summary)
"Campus broadsheet": Space Grotesk headlines, Manrope body, navy #101D42 / steel #DCE5F0 / ivory #F8F7F4 / white / ink #171717. Rules not cards, 2–4px radius max, photography supplies the colour. No gradients, glass, pills, bento grids, cobalt/purple, emoji, counters or testimonials. Dashboards prioritise usability. Tokens: `design/tokens.css`. Details: `docs/DESIGN_SYSTEM.md`.

## Stack (to pin in Phase 1)
Next.js (App Router) + TypeScript strict + Tailwind v4 + Supabase (Postgres/Auth/Storage/Realtime) + Zod + React Hook Form + Recharts + Vitest + Playwright (+axe) + GitHub Actions + Vercel. Plain SQL migrations, generated types, no ORM. Versions seen on npm 11 Dec 2026 are in `docs/ARCHITECTURE.md` §9 — re-check, and verify TypeScript 7 compatibility before adopting it.

## Repository map
```
CLAUDE.md, README.md, .env.example
docs/   MASTER_PROMPT · PRODUCT_REQUIREMENTS · COMPETITOR_RESEARCH · DESIGN_SYSTEM · ARCHITECTURE
        DATABASE · MEDIA_MANIFEST · SECURITY · TESTING · DEPLOYMENT · ROADMAP · OPEN_DECISIONS
        IMPLEMENTATION_STATUS · PHASE_0_HANDOVER
design/tokens.css
config/universities.json, config/founders.json   (seed sources; founder text pending)
supabase/schema-draft.sql                         (becomes migrations in Phase 1)
tests/db/schema-draft.check.mjs                   (PGlite constraint checks)
public/brand/, public/favicon.*, public/images/founders/{original,portrait}/
```

## Commands
- Schema check (Phase 0): `npm i -D @electric-sql/pglite && node tests/db/schema-draft.check.mjs supabase/schema-draft.sql`
- Phase 1 will add: `npm run dev | typecheck | lint | test | test:e2e`.

## At the end of every phase
Run tests → review security and functionality → update `IMPLEMENTATION_STATUS.md`, `ROADMAP.md`, this file → commit with a clear message → list remaining limitations.
