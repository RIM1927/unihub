# Phase 0 Handover — Product Discovery & Architecture

Date: 11 December 2026 (Asia/Kuala_Lumpur) · Branch: `phase/0-discovery` · Status: **complete, awaiting review. Phase 1 not started.**

## 1. Deliverables

| Brief item | Deliverable | Status |
|---|---|---|
| Research the seven platforms | `docs/COMPETITOR_RESEARCH.md` | Done. Five read directly; AIU Market returned metadata only; Carousell blocked (covered via its own help listings, Singapore MHA and Malaysian press). |
| Competitor analysis & differentiation | Same file, "Opportunity summary" | Done |
| Requirements, journeys, roles, workflows, business rules | `docs/PRODUCT_REQUIREMENTS.md` | Done (IDs for traceability) |
| Visual identity & design direction | `docs/DESIGN_SYSTEM.md`, `design/tokens.css`, `public/brand/*` | Done; mark and favicon drafted; contrast measured |
| Pinterest inspiration; licensed photos/videos with URLs and rights | `docs/MEDIA_MANIFEST.md` | Partial: licence terms of Unsplash, Pexels, Coverr, Mixkit and Pinterest recorded; 13 photo candidates and 1 weak video candidate with real URLs; Pinterest boards not collected (sign-in needed) |
| Founder photographs | `public/images/founders/original/` (unchanged, hashed) + `portrait/` (4:5 crops) + `config/founders.json` | Done; text fields left empty pending confirmation |
| Architecture, DB relationships, auth, isolation, booking, order, payment, commission | `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `supabase/schema-draft.sql` | Done; schema checked (20/20) |
| Git repository & documentation | Local repo, all required docs + `CLAUDE.md` | Done; no remote |
| Roadmap with dependencies and measurable criteria | `docs/ROADMAP.md` | Done |
| Production requirements, credentials, risks, legal, open decisions | `docs/OPEN_DECISIONS.md`, `docs/SECURITY.md`, `docs/DEPLOYMENT.md` | Done |
| Persist requirements for future sessions | `CLAUDE.md`, `docs/MASTER_PROMPT.md` | Done |

## 2. Key architectural decisions (proposed)
1. One Next.js + Supabase application; no microservices.
2. Plain SQL migrations and generated types instead of an ORM, because the guarantees live in SQL (RLS, exclusion constraints, transactional functions).
3. Money in integer sen; commission in basis points, rounded half-up once per transaction; rate snapshotted at order time; corrections by adjustment rows only.
4. The university is the security boundary; campus is a filter.
5. Stock and booking safety enforced by database constraints, not just app code.
6. Payments are a manual confirmation ledger. Evidence never confirms a payment by itself. A provider adapter interface exists for the future with no simulated settlement.
7. Commission is a seller-owed balance settled through a recorded workflow, because UniHub never receives cash or direct QR funds.

## 3. Verification run in this phase
- **Schema draft:** `node tests/db/schema-draft.check.mjs supabase/schema-draft.sql` on PGlite 0.6.3 → **20 passed, 0 failed** (cross-university listing blocked, negative stock blocked, overlapping booking blocked, reschedule conflict blocked, back-to-back booking allowed, cancelled booking frees slot, 5 commission rounding cases, order total consistency, orphan payment blocked, unpublishable founder/award blocked).
- **Contrast:** all text pairs ≥ 4.5:1; control borders ≥ 3:1; steel on light surfaces flagged as decoration-only (1.19:1).
- **Founder originals:** SHA-256 recorded in `docs/MEDIA_MANIFEST.md`; crops visually checked.
- **Not verified:** RLS behaviour, concurrency under parallel sessions, any application behaviour (no app code exists yet).

## 4. Research sources
Competitors: aiumarket.com (metadata only) · campuscollective.site · unixgo.my · fresha.com · depop.com · shopify.com · carousell.sg welcome listings · mha.gov.sg Carousell safety rating page · lowyat.net (Carousell Buy button, Oct 2023).
Licences: unsplash.com/license · pexels.com/license · coverr.co/license · mixkit.co/license · policy.pinterest.com terms of service.
Payments: PayNet developer docs and knowledge base, duitnow.my (DuitNow QR is the national QR standard; merchants get a QR via their bank/PSP and funds go to the merchant's account).
Privacy law: Baker McKenzie, Sidley, HSF Kramer, Chambers, DLA Piper summaries of the PDPA (Amendment) Act 2024.
Packages: npm registry (`npm view`) on 11 Dec 2026.

## 5. Unresolved requirements (most important first)
1. **D-01 commission rate** — blocks Phase 5.
2. **C-01 Supabase project/region, C-05 GitHub remote, C-03 Vercel** — block Phase 1 CI and previews.
3. **F-01/F-02/L-05 founder details, slot matching and publishing consent** — block the About page.
4. **F-04 hackathon journey facts and proof.** (An AIU news post mentions a project called "Unimarket Hub" in a competition write-up; if that is this team's earlier entry, confirm the details and source before anything is published.)
5. **D-05 guest visibility**, **L-04 under-18 users**, **L-07 university naming wording** — needed early in Phase 1.
6. **L-01/L-02 legal review** — before launch.
7. Media: approve photo candidates, shortlist videos, decide whether founder-03 can supply a wider shot.

## 6. Repository status
- Local Git repository at `unihub/`. `main` holds only a bootstrap commit (`.gitignore`, `.editorconfig`); Phase 0 work is on `phase/0-discovery` and **is not merged** — merge after review.
- **No remote configured**, so nothing has been pushed. To publish: create an empty GitHub repo, then `git remote add origin <url>` and `git push -u origin main phase/0-discovery`, and turn on branch protection for `main`.
- Commit hashes: see `git log --all --oneline`.

## 7. Recommended review checklist for the founders
- [ ] Differentiation in COMPETITOR_RESEARCH matches your view of AIU Market and UnixGo
- [ ] Roles, journeys and default business rules in PRODUCT_REQUIREMENTS §2, §16, §17
- [ ] Mark, wordmark and "campus broadsheet" direction
- [ ] Payment wording: no escrow/protection claims; seller-owed commission
- [ ] Answer the decisions marked as blocking Phase 1 in OPEN_DECISIONS
