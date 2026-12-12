# Next Actions

## Next executable task (for the next session)
1. Check whether `RIM1927/unihub` exists (`list_repos` / `add_repo` with push access). If yes: `git remote add origin https://github.com/RIM1927/unihub.git`, push `main`, `phase/0-discovery` and `develop` (no force), confirm with `git ls-remote`, then set branch protection on `main` and confirm the CI run passes.
2. If licensed media files are supplied, add them per KNOWN_LIMITATIONS.md §2 and update MEDIA_MANIFEST.md.

## Founder actions before a public preview
- [ ] Create the empty private GitHub repository `RIM1927/unihub` (no README/licence/.gitignore).
- [ ] Provide hosting: a Vercel project (or other host) and a managed PostgreSQL 16 database (e.g. Supabase, Singapore region) with `btree_gist` and `citext`.
- [ ] Provide an S3-compatible bucket (or Supabase Storage) — then the storage adapter needs its three functions implemented.
- [ ] Provide an email provider key and verified sending domain (Resend adapter exists).
- [ ] Confirm founder names, positions, biographies, LinkedIn URLs, which portrait is whose, and written publication consent; then publish each profile in Admin → Content.
- [ ] Supply hackathon name, date, team story and any award with a verification link.
- [ ] Approve or supply licensed photos/videos (or allow the media hosts in Claude's network settings so they can be downloaded and recorded).

## Before commercial launch
- [ ] Decide the commission rate (D-01) and create a non-synthetic policy in Admin → Commission; set up UniHub's settlement account (D-03).
- [ ] Legal review: Privacy Policy, Terms, Community Guidelines, PDPA notice/consent, retention periods, DPO and breach procedure, under-18 policy, university naming.
- [ ] Official contact details in Admin → Settings.
- [ ] Configure institutional email domains per university (only after confirming them).
- [ ] Manual accessibility audit and cross-browser testing (Safari/iOS, Firefox).
- [ ] Load test checkout and booking on the hosted database.
- [ ] Remove synthetic seed data from any production database (never run `npm run db:seed` there).
