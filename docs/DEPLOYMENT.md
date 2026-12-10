# Deployment

Status: plan only. Nothing is deployed.

## Environments
| Env | App | Database | Purpose |
|---|---|---|---|
| Local | `next dev` | Supabase CLI local stack (Docker) | Development, tests |
| Preview | Vercel preview per PR | Supabase staging project | Review |
| Production | Vercel production | Supabase production project (Singapore region preferred, C-01) | Live |

## Environment variables
See `.env.example`. Public (`NEXT_PUBLIC_*`) values are safe to expose; everything else is server-only. Set in Vercel per environment; never commit real values.

## Release flow
1. Branch `phase/N-…` → PR → CI (typecheck, lint, unit, db, e2e, axe, secret scan, `npm audit`).
2. Migrations applied to staging with `supabase db push`; preview verified.
3. Merge to `main` → production migration (manual approval) → Vercel production deploy.
4. Migrations are forward-only; every migration is tested against a copy of staging data before production.

## Scheduled jobs
Order acceptance expiry, booking expiry/reminders, notification outbox, verification-document retention cleanup, rate-limit table pruning — via Supabase `pg_cron` or Vercel Cron calling authenticated route handlers.

## Runbooks (to complete in Phase 8)
- Secret rotation (Supabase keys, email provider key).
- Restore from backup.
- Personal-data breach response (see SECURITY.md §3).
- Suspending a seller and freezing their listings.

## Blockers
No GitHub remote, Supabase project or Vercel project was available in Phase 0 (C-01, C-03, C-05).
