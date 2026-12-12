# Open Decisions, Credentials and Legal Items

Owner: founders unless noted. "Blocks" = the earliest phase that can't finish without it.

## Business decisions
| ID | Decision | Proposed default | Blocks |
|---|---|---|---|
| D-01 | Platform commission rate (and whether it varies by category/university, and any launch waiver) | None set; system records no commission until approved | P5 |
| D-02 | Overdue commission handling | Reminder at 14 days, listings paused at 30 days | P5 |
| D-03 | UniHub's own account for receiving commission settlements (business entity, bank, DuitNow ID) | — | P5 |
| D-04 | Launch universities and order | One pilot university first (AIU suggested — confirm), then one more | P1 seed |
| D-05 | Can guests see listings, or only members? Per university? | Summaries public, contact/purchase member-only | P1 |
| D-06 | Order acceptance window | 12 h | P3 |
| D-07 | Review and dispute window | 7 days | P3/P6 |
| D-08 | Booking cancellation cut-off and no-show policy | 3 h; 15 min grace; 3 no-shows/60 days → approval required | P4 |
| D-09 | Bahasa Malaysia UI at launch? | English first, i18n-ready strings | P1 |
| D-10 | Delivery fee cap | RM 10 | P3 |
| D-11 | Captcha on sign-up/reports | Turnstile if spam appears; off at launch | P1 |
| D-12 | Prohibited items/services list | Draft in Community Guidelines for review | P2 |
| D-13 | Seller approval: manual for every seller, or auto for verified students in low-risk categories? | Manual at launch | P2 |

## Credentials and external services
| ID | Item | Notes | Blocks |
|---|---|---|---|
| C-01 | Supabase project (region — Singapore preferred), URL, anon key, service-role key | Free tier fine for development | P1 |
| C-02 | Supabase plan for production (backups/PITR) | Decide before launch | P8 |
| C-03 | Vercel project and domain (e.g. unihub.my — availability not checked) | | P1 (preview), P8 (prod) |
| C-04 | Transactional email provider + verified sending domain | Needed for production auth emails and notifications | P1 (prod) |
| C-05 | GitHub remote repository | None configured in this session; repo is local only | P1 |
| C-06 | Error tracking (e.g. Sentry) | Optional | P8 |
| C-07 | Licensed payment provider (future) | Only if UniHub decides to collect payments itself | Post-launch |

## Content and legal
| ID | Item | Blocks |
|---|---|---|
| F-01 | Founder full names, positions, biographies, LinkedIn URLs, contributions (per portrait 01–03) | About page publish |
| F-02 | Which portrait belongs to which founder slot | About page publish |
| F-03 | Wider-framed original for founder-03 (optional, for consistent proportions) | — |
| F-04 | Hackathon journey: events, dates, results, and a verification source for each award | Journey section publish |
| L-01 | Privacy Policy, Terms of Service, Community Guidelines reviewed by a Malaysian lawyer | Launch |
| L-02 | PDPA notice (bilingual) and consent wording | Launch |
| L-03 | Retention periods for verification documents, payment evidence, messages, audit logs | P1 (docs), launch |
| L-04 | Users under 18: allowed to buy? to sell? guardian consent? | P1 |
| L-05 | Written consent from each founder to publish their photo and bio | About page publish |
| L-06 | Whether the commission/settlement model needs any registration; tax treatment | P5 |
| L-07 | Wording for university directory (no endorsement) and any trademark concerns about using university names/abbreviations | P1 |
