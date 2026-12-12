# CLAUDE.md — UniHub working context

Read first in every session, then `docs/NEXT_ACTIONS.md` and `docs/IMPLEMENTATION_STATUS.md`. Full brief: `docs/MASTER_SPECIFICATION.md`.

## State (11 Dec 2026)
Phases 0–11 implemented and verified locally; Phase 12 blocked (no GitHub repository, no hosting credentials). Branch `develop` holds all work; `main` is bootstrap-only and must not be merged into without founder approval. Nothing has been pushed.

## Run it
- Postgres 16 with btree_gist/citext. `.env.local`: `DATABASE_URL` (role unihub_app), `DATABASE_ADMIN_URL` (owner), `APP_DB_PASSWORD`, `APP_HASH_SECRET`.
- `npm run db:migrate && npm run db:seed && npm run dev`
- Tests: `npm test` (resets `unihub_test`), `npm run build && npx playwright test` (resets `unihub_e2e`, uses system Chrome; CI uses `PW_CHANNEL=chromium`).

## Code map
- `db/migrations/*.sql` — schema, RLS, reference data. Never edit an applied migration; add a new one.
- `src/server/*` — domain services (all business rules, permission checks, transactions). Take `(db, actor, …)`.
- `src/actions/*` — server actions; always go through `authed()` from `src/lib/action.ts`.
- `src/lib/db.ts` — `tx({ userId | system }, fn)` sets RLS context; `q()` only for public catalogue tables.
- `src/app/**` — pages. `studio/` and `admin/` have their own components and query files.
- `src/lib/media-slots.ts` — where licensed media plugs in.

## Non-negotiable rules
1. Never invent founder details, awards, media licences, statistics, testimonials, reviews, contact details or integrations. Unknown → leave null and record in docs.
2. Money: integer sen; commission in basis points; `commissionSen()`; no floats.
3. Authorization on the server (`assertCan`, `assertCanTransact`, business membership) and RLS; UI hiding is cosmetic.
4. University is the isolation boundary; moderators are scoped with `scopeFor()`.
5. Payments are manual: evidence ≠ settlement; only seller or reviewer confirms; no "escrow/protection" wording; no fake provider.
6. Commercial commission rate is pending; synthetic policies only (`is_synthetic`).
7. Stock and booking guarantees live in the database (non-negative check, conditional decrement, exclusion constraint). Keep them.
8. Founder portraits: supplied originals/crops only; publish only with confirmed details + consent.
9. Media: no file without a MEDIA_MANIFEST row and licence; Pinterest is inspiration only; no AI imagery.
10. Never report tests as passing unless run; never claim a push unless `git` confirms it; never force-push.

## Design
"Campus broadsheet": Space Grotesk + Manrope, navy #101D42 / steel #DCE5F0 / ivory #F8F7F4 / white / ink #171717, rules not cards, 2–4 px radius, typographic tiles that state real facts when no photo exists. Tokens in `src/app/globals.css`. Dashboards prioritise density and clarity.
