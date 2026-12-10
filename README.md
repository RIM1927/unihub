# UniHub

**Big ideas. Right on campus.**

UniHub is a campus marketplace for Malaysian universities. It connects student entrepreneurs — bakers, nail artists, barbers, tutors, photographers, makers — with students on their campus, and gives them one place for discovery, messaging, orders, appointments, payment records and business management.

## Status
Phase 0 (discovery and architecture) is complete and awaiting review. There is no application code yet. See [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md).

## Documentation
| Document | Contents |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Working rules and context for contributors and Claude Code sessions |
| [docs/MASTER_PROMPT.md](docs/MASTER_PROMPT.md) | Original specification |
| [docs/PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md) | Roles, journeys, workflows, business rules |
| [docs/COMPETITOR_RESEARCH.md](docs/COMPETITOR_RESEARCH.md) | Seven platforms reviewed, with access limits |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Visual identity, tokens, components, accessibility |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design, engines, decisions |
| [docs/DATABASE.md](docs/DATABASE.md) | Schema, integrity rules, isolation |
| [docs/MEDIA_MANIFEST.md](docs/MEDIA_MANIFEST.md) | Every media asset with source and licence |
| [docs/SECURITY.md](docs/SECURITY.md) | Threat model, controls, PDPA questions |
| [docs/TESTING.md](docs/TESTING.md) | Test strategy and results |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Environments and release flow |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Phases, dependencies, acceptance criteria |
| [docs/OPEN_DECISIONS.md](docs/OPEN_DECISIONS.md) | Decisions, credentials and legal items outstanding |
| [docs/PHASE_0_HANDOVER.md](docs/PHASE_0_HANDOVER.md) | Phase 0 handover report |

## Planned stack
Next.js · TypeScript · Tailwind CSS · Supabase (Postgres, Auth, Storage, Realtime) · Zod · Vitest · Playwright · Vercel.

## Getting started (Phase 0)
```bash
cp .env.example .env.local          # values not needed yet
npm i -D @electric-sql/pglite
node tests/db/schema-draft.check.mjs supabase/schema-draft.sql
```

## Notes
- University names appear as directory examples only and do not imply partnership or endorsement.
- UniHub does not hold buyer funds. Cash and DuitNow QR payments go directly to sellers.
