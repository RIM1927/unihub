# Deployment

Status: **not deployed** (no hosting credentials). Everything below is prepared and was exercised locally with a production build.

## Environments
| | App | Database | Data |
|---|---|---|---|
| Local | `npm run dev` / `next start` | local PostgreSQL 16 | `npm run db:reset` (synthetic seed) |
| Preview | Vercel preview (per PR) | separate managed Postgres (e.g. Supabase project "unihub-preview") | synthetic seed allowed; founder portraits hidden unless published |
| Production | Vercel production | separate managed Postgres (Singapore region) | **never seed**; real data only |

## Environment variables
See `.env.example`.
| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | **App role** `unihub_app` connection (RLS enforced). Use the pooled/transaction-mode URL on serverless. |
| `DATABASE_ADMIN_URL` | migrations only | Owner role. Used by `npm run db:migrate`; never set on the running app. |
| `APP_DB_PASSWORD` | migrations only | Password `migrate.mjs` gives the `unihub_app` role if it creates it. |
| `APP_HASH_SECRET` | yes | ≥ 32 random bytes; hashes verification codes and IPs. |
| `NEXT_PUBLIC_SITE_URL` | yes | Absolute URL used in emails. |
| `CRON_SECRET` | yes | Bearer token for `/api/cron`. |
| `EMAIL_PROVIDER=resend`, `EMAIL_API_KEY`, `EMAIL_FROM_ADDRESS` | for email | Without them email stays queued. |
| `STORAGE_DIR` | local only | Production needs the bucket adapter (see KNOWN_LIMITATIONS). |
| `ALLOW_SYNTHETIC_COMMISSION` | never in production | Lets synthetic policies apply in a production build (testing only). |
| `FOUNDERS_PREVIEW=local-preview` | never on a public deployment | Shows unpublished founder portraits. |

## First deployment (once credentials exist)
1. Create the database; ensure extensions `btree_gist`, `citext`, `pgcrypto` are available.
2. `DATABASE_ADMIN_URL=… APP_DB_PASSWORD=… npm run db:migrate` (creates role `unihub_app`, applies migrations, grants).
3. On Supabase, give `unihub_app` LOGIN through the dashboard SQL editor if role creation by migration is restricted; verify `select rolbypassrls from pg_roles where rolname='unihub_app'` is false.
4. Create the first platform admin: register normally, then as owner: `insert into app.user_roles (user_id, role_code) select id, 'platform_admin' from app.users where email='…';`
5. Vercel: import the repo, set env vars per environment, build command `npm run build`.
6. Add a cron job (Vercel Cron) for `GET /api/cron` every 15 minutes with header `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends this automatically when `CRON_SECRET` is set).
7. Smoke test: sign up, verify email (needs email provider), browse, place a test order with a test seller account, check `/admin`.

## Release flow
Feature branch → PR to `develop` → CI green (typecheck, lint, audit, unit/integration, build, E2E) → preview deploy → merge `develop` → `main` **only with founder approval** → production migration (`db:migrate` with the owner URL) → Vercel production deploy.

Migrations are forward-only. For a bad release: redeploy the previous Vercel build (instant rollback); write a new corrective migration rather than editing an applied one.

## Monitoring & error reporting (recommendations)
- Vercel logs + an error tracker (e.g. Sentry; `SENTRY_DSN` placeholder) — not integrated yet.
- Uptime check on `/` and `/campuses` checking page content, not just status codes.
- Daily: Admin → Reconciliation (any row with issues), open disputes and verification queue age.

## Backups & recovery
- Enable daily backups and point-in-time recovery on the managed database (plan-dependent).
- Quarterly restore drill into a scratch database; run `npm test` against it.
- Object storage: enable versioning on the bucket; private-docs bucket must not be public.

## Runbooks
- **Rotate secrets:** generate new `APP_HASH_SECRET` (invalidates pending verification codes only), new `CRON_SECRET`, new DB password for `unihub_app` (`alter role … password`), redeploy.
- **Suspend a seller:** Admin → Businesses → Suspend (pauses listings, audited).
- **Suspected account takeover:** Admin → Users → Revoke sessions / Suspend.
- **Personal-data breach:** contain → assess scope → notify the PDP Commissioner and affected users where required (see SECURITY.md) → record in the audit log and an incident report.
